package repository

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/mulyadih98/NewLine/backend/internal/domain"
	"github.com/mulyadih98/NewLine/backend/migrations"
)

var (
	ErrNotFound          = errors.New("record not found")
	ErrEmailConflict     = errors.New("email already registered")
	ErrForbidden         = errors.New("forbidden")
	ErrCannotRemoveOwner = errors.New("cannot remove project owner")
	ErrLastKanbanColumn  = errors.New("project must keep at least one column")
)

type Store interface {
	CreateUser(ctx context.Context, name, email, passwordHash string) (domain.User, error)
	GetUserByEmail(ctx context.Context, email string) (domain.User, error)
	GetUserByID(ctx context.Context, id string) (domain.User, error)

	ListProjectsForUser(ctx context.Context, userID string) ([]domain.Project, error)
	IsProjectMember(ctx context.Context, projectID, userID string) (bool, domain.MemberRole, error)
	GetProject(ctx context.Context, id string) (domain.Project, error)
	CreateProject(ctx context.Context, ownerID string, in domain.ProjectInput) (domain.Project, error)
	UpdateProject(ctx context.Context, id string, in domain.ProjectInput) (domain.Project, error)
	DeleteProject(ctx context.Context, id string) error

	ListProjectMembers(ctx context.Context, projectID string) ([]domain.ProjectMember, error)
	AddProjectMemberByEmail(ctx context.Context, projectID, email string) (domain.ProjectMember, error)
	RemoveProjectMember(ctx context.Context, projectID, userID string) error

	ListKanbanColumns(ctx context.Context, projectID string) ([]domain.KanbanColumn, error)
	CreateKanbanColumn(ctx context.Context, projectID string, in domain.KanbanColumnInput) (domain.KanbanColumn, error)
	UpdateKanbanColumn(ctx context.Context, projectID, columnID string, in domain.KanbanColumnInput) (domain.KanbanColumn, error)
	DeleteKanbanColumn(ctx context.Context, projectID, columnID string) error

	ListTasksByProject(ctx context.Context, projectID string) ([]domain.Task, error)
	CreateTask(ctx context.Context, projectID string, in domain.TaskInput) (domain.Task, error)
	UpdateTask(ctx context.Context, projectID, taskID string, in domain.TaskInput) (domain.Task, error)
	DeleteTask(ctx context.Context, projectID, taskID string) error

	ListSubTasks(ctx context.Context, projectID, taskID string) ([]domain.SubTask, error)
	CreateSubTask(ctx context.Context, projectID, taskID string, in domain.SubTaskInput) (domain.SubTask, error)
	UpdateSubTask(ctx context.Context, projectID, taskID, subtaskID string, in domain.SubTaskInput) (domain.SubTask, error)
	DeleteSubTask(ctx context.Context, projectID, taskID, subtaskID string) error

	ListTaskComments(ctx context.Context, projectID, taskID string) ([]domain.TaskComment, error)
	CreateTaskComment(ctx context.Context, projectID, taskID, userID, body string) (domain.TaskComment, error)

	ListProjectActivities(ctx context.Context, projectID string, limit int) ([]domain.ProjectActivity, error)
	AddProjectActivity(ctx context.Context, projectID, userID, action, targetTitle, detail string) error

	ListHolidays(ctx context.Context, projectID string) ([]domain.Holiday, error)
	CreateHoliday(ctx context.Context, projectID string, in domain.HolidayInput) (domain.Holiday, error)
	DeleteHoliday(ctx context.Context, projectID, holidayID string) error

	ListProjectNotes(ctx context.Context, projectID string) ([]domain.ProjectNote, error)
	CreateProjectNote(ctx context.Context, projectID string, in domain.ProjectNoteInput) (domain.ProjectNote, error)
	UpdateProjectNote(ctx context.Context, projectID, noteID string, in domain.ProjectNoteInput) (domain.ProjectNote, error)
	DeleteProjectNote(ctx context.Context, projectID, noteID string) error

	GetFlowchart(ctx context.Context, projectID string) (domain.Flowchart, error)
	SaveFlowchart(ctx context.Context, projectID string, fc domain.Flowchart) error
}

type PostgresStore struct {
	pool *pgxpool.Pool
}

func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore {
	return &PostgresStore{pool: pool}
}

func ApplyMigrations(ctx context.Context, pool *pgxpool.Pool) error {
	_, err := pool.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)
	`)
	if err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}

	entries, err := fs.ReadDir(migrations.UpFiles, ".")
	if err != nil {
		return fmt.Errorf("read migrations: %w", err)
	}

	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".up.sql") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)

	for _, name := range files {
		var exists bool
		err := pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = $1)`, name).Scan(&exists)
		if err != nil {
			return fmt.Errorf("check migration %s: %w", name, err)
		}
		if exists {
			continue
		}

		sqlBytes, err := migrations.UpFiles.ReadFile(name)
		if err != nil {
			return fmt.Errorf("read migration %s: %w", name, err)
		}

		tx, err := pool.Begin(ctx)
		if err != nil {
			return fmt.Errorf("begin tx %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, string(sqlBytes)); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("exec migration %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO schema_migrations (version) VALUES ($1)`, name); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("record migration %s: %w", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit migration %s: %w", name, err)
		}
	}
	return nil
}

func (s *PostgresStore) CreateUser(ctx context.Context, name, email, passwordHash string) (domain.User, error) {
	id := uuid.NewString()
	var u domain.User
	err := s.pool.QueryRow(ctx, `
		INSERT INTO users (id, name, email, password_hash)
		VALUES ($1, $2, LOWER(TRIM($3)), $4)
		RETURNING id, name, email, password_hash, created_at, updated_at
	`, id, strings.TrimSpace(name), email, passwordHash).Scan(
		&u.ID, &u.Name, &u.Email, &u.PasswordHash, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.User{}, ErrEmailConflict
		}
		return domain.User{}, err
	}
	return u, nil
}

func (s *PostgresStore) GetUserByEmail(ctx context.Context, email string) (domain.User, error) {
	var u domain.User
	err := s.pool.QueryRow(ctx, `
		SELECT id, name, email, password_hash, created_at, updated_at
		FROM users
		WHERE email = LOWER(TRIM($1))
	`, email).Scan(&u.ID, &u.Name, &u.Email, &u.PasswordHash, &u.CreatedAt, &u.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, ErrNotFound
	}
	return u, err
}

func (s *PostgresStore) GetUserByID(ctx context.Context, id string) (domain.User, error) {
	var u domain.User
	err := s.pool.QueryRow(ctx, `
		SELECT id, name, email, password_hash, created_at, updated_at
		FROM users
		WHERE id = $1
	`, id).Scan(&u.ID, &u.Name, &u.Email, &u.PasswordHash, &u.CreatedAt, &u.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, ErrNotFound
	}
	return u, err
}

func (s *PostgresStore) ListProjectsForUser(ctx context.Context, userID string) ([]domain.Project, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT p.id, p.name, p.description, p.owner_id, p.created_at, p.updated_at
		FROM projects p
		JOIN project_members pm ON pm.project_id = p.id
		WHERE pm.user_id = $1
		ORDER BY p.created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	projects := make([]domain.Project, 0)
	for rows.Next() {
		var p domain.Project
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.OwnerID, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		projects = append(projects, p)
	}
	return projects, rows.Err()
}

func (s *PostgresStore) IsProjectMember(ctx context.Context, projectID, userID string) (bool, domain.MemberRole, error) {
	var role string
	err := s.pool.QueryRow(ctx, `
		SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2
	`, projectID, userID).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, "", nil
	}
	if err != nil {
		return false, "", err
	}
	return true, domain.MemberRole(role), nil
}

func (s *PostgresStore) GetProject(ctx context.Context, id string) (domain.Project, error) {
	var p domain.Project
	err := s.pool.QueryRow(ctx, `
		SELECT id, name, description, owner_id, created_at, updated_at
		FROM projects
		WHERE id = $1
	`, id).Scan(&p.ID, &p.Name, &p.Description, &p.OwnerID, &p.CreatedAt, &p.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Project{}, ErrNotFound
	}
	return p, err
}

func (s *PostgresStore) CreateProject(ctx context.Context, ownerID string, in domain.ProjectInput) (domain.Project, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return domain.Project{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	id := uuid.NewString()
	var p domain.Project
	err = tx.QueryRow(ctx, `
		INSERT INTO projects (id, name, description, owner_id)
		VALUES ($1, $2, $3, $4)
		RETURNING id, name, description, owner_id, created_at, updated_at
	`, id, strings.TrimSpace(in.Name), strings.TrimSpace(in.Description), ownerID).Scan(
		&p.ID, &p.Name, &p.Description, &p.OwnerID, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return domain.Project{}, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner')
	`, p.ID, ownerID); err != nil {
		return domain.Project{}, err
	}

	defaults := []struct {
		key    string
		name   string
		order  int
		isDone bool
	}{
		{"todo", "Todo", 0, false},
		{"in_progress", "In Progress", 1, false},
		{"done", "Done", 2, true},
	}
	for _, col := range defaults {
		if _, err := tx.Exec(ctx, `
			INSERT INTO kanban_columns (id, project_id, column_key, name, sort_order, is_done)
			VALUES ($1, $2, $3, $4, $5, $6)
		`, uuid.NewString(), p.ID, col.key, col.name, col.order, col.isDone); err != nil {
			return domain.Project{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.Project{}, err
	}
	return p, nil
}

func (s *PostgresStore) UpdateProject(ctx context.Context, id string, in domain.ProjectInput) (domain.Project, error) {
	var p domain.Project
	err := s.pool.QueryRow(ctx, `
		UPDATE projects
		SET name = $2, description = $3, updated_at = NOW()
		WHERE id = $1
		RETURNING id, name, description, owner_id, created_at, updated_at
	`, id, strings.TrimSpace(in.Name), strings.TrimSpace(in.Description)).Scan(
		&p.ID, &p.Name, &p.Description, &p.OwnerID, &p.CreatedAt, &p.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Project{}, ErrNotFound
	}
	return p, err
}

func (s *PostgresStore) DeleteProject(ctx context.Context, id string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM projects WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresStore) ListProjectMembers(ctx context.Context, projectID string) ([]domain.ProjectMember, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT pm.project_id, pm.user_id, u.name, u.email, pm.role, pm.created_at
		FROM project_members pm
		JOIN users u ON u.id = pm.user_id
		WHERE pm.project_id = $1
		ORDER BY CASE WHEN pm.role = 'owner' THEN 0 ELSE 1 END, pm.created_at ASC
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.ProjectMember, 0)
	for rows.Next() {
		var m domain.ProjectMember
		if err := rows.Scan(&m.ProjectID, &m.UserID, &m.Name, &m.Email, &m.Role, &m.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *PostgresStore) AddProjectMemberByEmail(ctx context.Context, projectID, email string) (domain.ProjectMember, error) {
	u, err := s.GetUserByEmail(ctx, email)
	if err != nil {
		return domain.ProjectMember{}, err
	}

	var m domain.ProjectMember
	err = s.pool.QueryRow(ctx, `
		INSERT INTO project_members (project_id, user_id, role)
		VALUES ($1, $2, 'member')
		ON CONFLICT (project_id, user_id) DO UPDATE SET role = project_members.role
		RETURNING project_id, user_id, role, created_at
	`, projectID, u.ID).Scan(&m.ProjectID, &m.UserID, &m.Role, &m.CreatedAt)
	if err != nil {
		return domain.ProjectMember{}, err
	}
	m.Name = u.Name
	m.Email = u.Email
	return m, nil
}

func (s *PostgresStore) RemoveProjectMember(ctx context.Context, projectID, userID string) error {
	var role string
	err := s.pool.QueryRow(ctx, `
		SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2
	`, projectID, userID).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if role == string(domain.RoleOwner) {
		return ErrCannotRemoveOwner
	}
	_, err = s.pool.Exec(ctx, `DELETE FROM project_members WHERE project_id = $1 AND user_id = $2`, projectID, userID)
	return err
}

func (s *PostgresStore) ListKanbanColumns(ctx context.Context, projectID string) ([]domain.KanbanColumn, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, project_id, column_key, name, sort_order, is_done, created_at
		FROM kanban_columns
		WHERE project_id = $1
		ORDER BY sort_order ASC, created_at ASC
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	cols := make([]domain.KanbanColumn, 0)
	for rows.Next() {
		var c domain.KanbanColumn
		if err := rows.Scan(&c.ID, &c.ProjectID, &c.ColumnKey, &c.Name, &c.SortOrder, &c.IsDone, &c.CreatedAt); err != nil {
			return nil, err
		}
		cols = append(cols, c)
	}
	return cols, rows.Err()
}

func (s *PostgresStore) CreateKanbanColumn(ctx context.Context, projectID string, in domain.KanbanColumnInput) (domain.KanbanColumn, error) {
	baseKey := domain.SlugifyColumnKey(in.Name)
	key := baseKey

	// Ensure unique key within project
	var exists bool
	if err := s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM kanban_columns WHERE project_id = $1 AND column_key = $2)`, projectID, key).Scan(&exists); err != nil {
		return domain.KanbanColumn{}, err
	}
	if exists {
		key = fmt.Sprintf("%s_%s", baseKey, uuid.NewString()[:4])
	}

	sortOrder := 0
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	} else {
		_ = s.pool.QueryRow(ctx, `SELECT COALESCE(MAX(sort_order), -1) + 1 FROM kanban_columns WHERE project_id = $1`, projectID).Scan(&sortOrder)
	}

	id := uuid.NewString()
	var c domain.KanbanColumn
	err := s.pool.QueryRow(ctx, `
		INSERT INTO kanban_columns (id, project_id, column_key, name, sort_order, is_done)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, project_id, column_key, name, sort_order, is_done, created_at
	`, id, projectID, key, strings.TrimSpace(in.Name), sortOrder, in.IsDone).Scan(
		&c.ID, &c.ProjectID, &c.ColumnKey, &c.Name, &c.SortOrder, &c.IsDone, &c.CreatedAt,
	)
	return c, err
}

func (s *PostgresStore) UpdateKanbanColumn(ctx context.Context, projectID, columnID string, in domain.KanbanColumnInput) (domain.KanbanColumn, error) {
	var c domain.KanbanColumn
	err := s.pool.QueryRow(ctx, `
		UPDATE kanban_columns
		SET name = $3, is_done = $4, sort_order = COALESCE($5, sort_order)
		WHERE id = $1 AND project_id = $2
		RETURNING id, project_id, column_key, name, sort_order, is_done, created_at
	`, columnID, projectID, strings.TrimSpace(in.Name), in.IsDone, in.SortOrder).Scan(
		&c.ID, &c.ProjectID, &c.ColumnKey, &c.Name, &c.SortOrder, &c.IsDone, &c.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.KanbanColumn{}, ErrNotFound
	}
	return c, err
}

func (s *PostgresStore) DeleteKanbanColumn(ctx context.Context, projectID, columnID string) error {
	cols, err := s.ListKanbanColumns(ctx, projectID)
	if err != nil {
		return err
	}
	if len(cols) <= 1 {
		return ErrLastKanbanColumn
	}

	var targetKey, fallbackKey string
	for _, c := range cols {
		if c.ID == columnID {
			targetKey = c.ColumnKey
		} else if fallbackKey == "" {
			fallbackKey = c.ColumnKey
		}
	}
	if targetKey == "" {
		return ErrNotFound
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `UPDATE tasks SET status = $3, updated_at = NOW() WHERE project_id = $1 AND status = $2`, projectID, targetKey, fallbackKey); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM kanban_columns WHERE id = $1 AND project_id = $2`, columnID, projectID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PostgresStore) ListTasksByProject(ctx context.Context, projectID string) ([]domain.Task, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT t.id, t.project_id, t.assignee_id, COALESCE(u.name, ''), t.title, t.description,
		       t.estimate_value, t.estimate_unit, t.start_date, t.end_date,
		       t.status, t.progress, t.created_at, t.updated_at
		FROM tasks t
		LEFT JOIN users u ON u.id = t.assignee_id
		WHERE t.project_id = $1
		ORDER BY t.start_date ASC, t.end_date ASC, t.created_at ASC
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tasks := make([]domain.Task, 0)
	taskIdx := make(map[string]int)
	for rows.Next() {
		var t domain.Task
		var startDate, endDate time.Time
		if err := rows.Scan(
			&t.ID, &t.ProjectID, &t.AssigneeID, &t.AssigneeName, &t.Title, &t.Description,
			&t.EstimateValue, &t.EstimateUnit, &startDate, &endDate,
			&t.Status, &t.Progress, &t.CreatedAt, &t.UpdatedAt,
		); err != nil {
			return nil, err
		}
		t.StartDate = startDate.Format(domain.DateLayout)
		t.EndDate = endDate.Format(domain.DateLayout)
		t.SubTasks = make([]domain.SubTask, 0)
		taskIdx[t.ID] = len(tasks)
		tasks = append(tasks, t)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(tasks) == 0 {
		return tasks, nil
	}

	stRows, err := s.pool.Query(ctx, `
		SELECT st.id, st.task_id, st.assignee_id, COALESCE(u.name, ''), st.title, st.is_done, st.progress,
		       st.estimate_value, st.estimate_unit, st.start_date, st.end_date,
		       st.sort_order, st.created_at, st.updated_at
		FROM subtasks st
		JOIN tasks t ON t.id = st.task_id
		LEFT JOIN users u ON u.id = st.assignee_id
		WHERE t.project_id = $1
		ORDER BY st.sort_order ASC, st.created_at ASC
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer stRows.Close()

	for stRows.Next() {
		var st domain.SubTask
		var startDate, endDate *time.Time
		if err := stRows.Scan(
			&st.ID, &st.TaskID, &st.AssigneeID, &st.AssigneeName, &st.Title, &st.IsDone, &st.Progress,
			&st.EstimateValue, &st.EstimateUnit, &startDate, &endDate,
			&st.SortOrder, &st.CreatedAt, &st.UpdatedAt,
		); err != nil {
			return nil, err
		}
		if startDate != nil {
			st.StartDate = startDate.Format(domain.DateLayout)
		}
		if endDate != nil {
			st.EndDate = endDate.Format(domain.DateLayout)
		}
		if idx, ok := taskIdx[st.TaskID]; ok {
			tasks[idx].SubTasks = append(tasks[idx].SubTasks, st)
		}
	}
	if err := stRows.Err(); err != nil {
		return nil, err
	}

	return domain.ApplyWBSRollup(tasks), nil
}

func resolveTaskProgress(status domain.TaskStatus, inProgress *int) int {
	if inProgress != nil {
		return *inProgress
	}
	if status == domain.StatusDone {
		return 100
	}
	return 0
}

func cleanNullableUUID(id *string) *string {
	if id == nil || strings.TrimSpace(*id) == "" {
		return nil
	}
	v := strings.TrimSpace(*id)
	return &v
}

func (s *PostgresStore) CreateTask(ctx context.Context, projectID string, in domain.TaskInput) (domain.Task, error) {
	id := uuid.NewString()
	status := in.Status
	if status == "" {
		status = domain.StatusTodo
	}
	progress := resolveTaskProgress(status, in.Progress)
	assigneeID := cleanNullableUUID(in.AssigneeID)

	var t domain.Task
	var startDate, endDate time.Time
	err := s.pool.QueryRow(ctx, `
		INSERT INTO tasks (id, project_id, assignee_id, title, description, estimate_value, estimate_unit, start_date, end_date, status, progress)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10, $11)
		RETURNING id, project_id, assignee_id, title, description, estimate_value, estimate_unit,
		          start_date, end_date, status, progress, created_at, updated_at
	`, id, projectID, assigneeID, strings.TrimSpace(in.Title), strings.TrimSpace(in.Description),
		in.EstimateValue, string(in.EstimateUnit), in.StartDate, in.EndDate, string(status), progress,
	).Scan(
		&t.ID, &t.ProjectID, &t.AssigneeID, &t.Title, &t.Description,
		&t.EstimateValue, &t.EstimateUnit, &startDate, &endDate,
		&t.Status, &t.Progress, &t.CreatedAt, &t.UpdatedAt,
	)
	if err != nil {
		return domain.Task{}, err
	}
	t.StartDate = startDate.Format(domain.DateLayout)
	t.EndDate = endDate.Format(domain.DateLayout)
	return t, nil
}

func (s *PostgresStore) UpdateTask(ctx context.Context, projectID, taskID string, in domain.TaskInput) (domain.Task, error) {
	status := in.Status
	if status == "" {
		status = domain.StatusTodo
	}
	progress := resolveTaskProgress(status, in.Progress)
	assigneeID := cleanNullableUUID(in.AssigneeID)

	var t domain.Task
	var startDate, endDate time.Time
	err := s.pool.QueryRow(ctx, `
		UPDATE tasks
		SET assignee_id = $3, title = $4, description = $5,
		    estimate_value = $6, estimate_unit = $7,
		    start_date = $8::date, end_date = $9::date,
		    status = $10, progress = $11, updated_at = NOW()
		WHERE id = $1 AND project_id = $2
		RETURNING id, project_id, assignee_id, title, description, estimate_value, estimate_unit,
		          start_date, end_date, status, progress, created_at, updated_at
	`, taskID, projectID, assigneeID, strings.TrimSpace(in.Title), strings.TrimSpace(in.Description),
		in.EstimateValue, string(in.EstimateUnit), in.StartDate, in.EndDate, string(status), progress,
	).Scan(
		&t.ID, &t.ProjectID, &t.AssigneeID, &t.Title, &t.Description,
		&t.EstimateValue, &t.EstimateUnit, &startDate, &endDate,
		&t.Status, &t.Progress, &t.CreatedAt, &t.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Task{}, ErrNotFound
	}
	if err != nil {
		return domain.Task{}, err
	}
	t.StartDate = startDate.Format(domain.DateLayout)
	t.EndDate = endDate.Format(domain.DateLayout)
	return t, nil
}

func (s *PostgresStore) DeleteTask(ctx context.Context, projectID, taskID string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM tasks WHERE id = $1 AND project_id = $2`, taskID, projectID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresStore) taskBelongsToProject(ctx context.Context, projectID, taskID string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM tasks WHERE id = $1 AND project_id = $2)`, taskID, projectID).Scan(&exists)
	return exists, err
}

func normalizeSubTaskFields(in domain.SubTaskInput) (estVal float64, estUnit domain.EstimateUnit, startPtr, endPtr *string, progress int, isDone bool) {
	estVal = in.EstimateValue
	if estVal <= 0 {
		estVal = 1
	}
	estUnit = in.EstimateUnit
	if estUnit == "" {
		estUnit = domain.EstimateDays
	}
	if strings.TrimSpace(in.StartDate) != "" {
		s := strings.TrimSpace(in.StartDate)
		startPtr = &s
	}
	if strings.TrimSpace(in.EndDate) != "" {
		e := strings.TrimSpace(in.EndDate)
		endPtr = &e
	}
	if in.Progress != nil {
		progress = *in.Progress
		isDone = progress >= 100
	} else if in.IsDone {
		progress = 100
		isDone = true
	} else {
		progress = 0
		isDone = false
	}
	return
}

func (s *PostgresStore) ListSubTasks(ctx context.Context, projectID, taskID string) ([]domain.SubTask, error) {
	ok, err := s.taskBelongsToProject(ctx, projectID, taskID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, ErrNotFound
	}

	rows, err := s.pool.Query(ctx, `
		SELECT st.id, st.task_id, st.assignee_id, COALESCE(u.name, ''), st.title, st.is_done, st.progress,
		       st.estimate_value, st.estimate_unit, st.start_date, st.end_date, st.sort_order, st.created_at, st.updated_at
		FROM subtasks st
		LEFT JOIN users u ON u.id = st.assignee_id
		WHERE st.task_id = $1
		ORDER BY st.sort_order ASC, st.created_at ASC
	`, taskID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]domain.SubTask, 0)
	for rows.Next() {
		var st domain.SubTask
		var startDate, endDate *time.Time
		if err := rows.Scan(
			&st.ID, &st.TaskID, &st.AssigneeID, &st.AssigneeName, &st.Title, &st.IsDone, &st.Progress,
			&st.EstimateValue, &st.EstimateUnit, &startDate, &endDate,
			&st.SortOrder, &st.CreatedAt, &st.UpdatedAt,
		); err != nil {
			return nil, err
		}
		if startDate != nil {
			st.StartDate = startDate.Format(domain.DateLayout)
		}
		if endDate != nil {
			st.EndDate = endDate.Format(domain.DateLayout)
		}
		items = append(items, st)
	}
	return items, rows.Err()
}

func (s *PostgresStore) CreateSubTask(ctx context.Context, projectID, taskID string, in domain.SubTaskInput) (domain.SubTask, error) {
	ok, err := s.taskBelongsToProject(ctx, projectID, taskID)
	if err != nil {
		return domain.SubTask{}, err
	}
	if !ok {
		return domain.SubTask{}, ErrNotFound
	}

	estVal, estUnit, startPtr, endPtr, progress, isDone := normalizeSubTaskFields(in)
	assigneeID := cleanNullableUUID(in.AssigneeID)
	id := uuid.NewString()
	var st domain.SubTask
	var startDate, endDate *time.Time
	err = s.pool.QueryRow(ctx, `
		INSERT INTO subtasks (id, task_id, assignee_id, title, is_done, progress, estimate_value, estimate_unit, start_date, end_date, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::date, $11)
		RETURNING id, task_id, assignee_id, title, is_done, progress, estimate_value, estimate_unit, start_date, end_date, sort_order, created_at, updated_at
	`, id, taskID, assigneeID, strings.TrimSpace(in.Title), isDone, progress, estVal, string(estUnit), startPtr, endPtr, in.SortOrder).Scan(
		&st.ID, &st.TaskID, &st.AssigneeID, &st.Title, &st.IsDone, &st.Progress,
		&st.EstimateValue, &st.EstimateUnit, &startDate, &endDate,
		&st.SortOrder, &st.CreatedAt, &st.UpdatedAt,
	)
	if err != nil {
		return domain.SubTask{}, err
	}
	if startDate != nil {
		st.StartDate = startDate.Format(domain.DateLayout)
	}
	if endDate != nil {
		st.EndDate = endDate.Format(domain.DateLayout)
	}
	return st, nil
}

func (s *PostgresStore) UpdateSubTask(ctx context.Context, projectID, taskID, subtaskID string, in domain.SubTaskInput) (domain.SubTask, error) {
	ok, err := s.taskBelongsToProject(ctx, projectID, taskID)
	if err != nil {
		return domain.SubTask{}, err
	}
	if !ok {
		return domain.SubTask{}, ErrNotFound
	}

	estVal, estUnit, startPtr, endPtr, progress, isDone := normalizeSubTaskFields(in)
	assigneeID := cleanNullableUUID(in.AssigneeID)
	var st domain.SubTask
	var startDate, endDate *time.Time
	err = s.pool.QueryRow(ctx, `
		UPDATE subtasks
		SET assignee_id = $3, title = $4, is_done = $5, progress = $6,
		    estimate_value = $7, estimate_unit = $8,
		    start_date = $9::date, end_date = $10::date,
		    sort_order = $11, updated_at = NOW()
		WHERE id = $1 AND task_id = $2
		RETURNING id, task_id, assignee_id, title, is_done, progress, estimate_value, estimate_unit, start_date, end_date, sort_order, created_at, updated_at
	`, subtaskID, taskID, assigneeID, strings.TrimSpace(in.Title), isDone, progress, estVal, string(estUnit), startPtr, endPtr, in.SortOrder).Scan(
		&st.ID, &st.TaskID, &st.AssigneeID, &st.Title, &st.IsDone, &st.Progress,
		&st.EstimateValue, &st.EstimateUnit, &startDate, &endDate,
		&st.SortOrder, &st.CreatedAt, &st.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.SubTask{}, ErrNotFound
	}
	if err != nil {
		return domain.SubTask{}, err
	}
	if startDate != nil {
		st.StartDate = startDate.Format(domain.DateLayout)
	}
	if endDate != nil {
		st.EndDate = endDate.Format(domain.DateLayout)
	}
	return st, nil
}

func (s *PostgresStore) DeleteSubTask(ctx context.Context, projectID, taskID, subtaskID string) error {
	ok, err := s.taskBelongsToProject(ctx, projectID, taskID)
	if err != nil {
		return err
	}
	if !ok {
		return ErrNotFound
	}

	tag, err := s.pool.Exec(ctx, `DELETE FROM subtasks WHERE id = $1 AND task_id = $2`, subtaskID, taskID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresStore) ListTaskComments(ctx context.Context, projectID, taskID string) ([]domain.TaskComment, error) {
	ok, err := s.taskBelongsToProject(ctx, projectID, taskID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, ErrNotFound
	}

	rows, err := s.pool.Query(ctx, `
		SELECT c.id, c.task_id, c.user_id, u.name, c.body, c.created_at
		FROM task_comments c
		JOIN users u ON u.id = c.user_id
		WHERE c.task_id = $1
		ORDER BY c.created_at ASC
	`, taskID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.TaskComment, 0)
	for rows.Next() {
		var c domain.TaskComment
		if err := rows.Scan(&c.ID, &c.TaskID, &c.UserID, &c.UserName, &c.Body, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *PostgresStore) CreateTaskComment(ctx context.Context, projectID, taskID, userID, body string) (domain.TaskComment, error) {
	ok, err := s.taskBelongsToProject(ctx, projectID, taskID)
	if err != nil {
		return domain.TaskComment{}, err
	}
	if !ok {
		return domain.TaskComment{}, ErrNotFound
	}

	id := uuid.NewString()
	var c domain.TaskComment
	err = s.pool.QueryRow(ctx, `
		INSERT INTO task_comments (id, task_id, user_id, body)
		VALUES ($1, $2, $3, $4)
		RETURNING id, task_id, user_id, body, created_at
	`, id, taskID, userID, strings.TrimSpace(body)).Scan(
		&c.ID, &c.TaskID, &c.UserID, &c.Body, &c.CreatedAt,
	)
	if err != nil {
		return domain.TaskComment{}, err
	}
	if u, err := s.GetUserByID(ctx, userID); err == nil {
		c.UserName = u.Name
	}
	return c, nil
}

func (s *PostgresStore) ListProjectActivities(ctx context.Context, projectID string, limit int) ([]domain.ProjectActivity, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	rows, err := s.pool.Query(ctx, `
		SELECT a.id, a.project_id, a.user_id, COALESCE(u.name, 'System'), a.action, a.target_title, a.detail, a.created_at
		FROM project_activities a
		LEFT JOIN users u ON u.id = a.user_id
		WHERE a.project_id = $1
		ORDER BY a.created_at DESC
		LIMIT $2
	`, projectID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.ProjectActivity, 0)
	for rows.Next() {
		var a domain.ProjectActivity
		if err := rows.Scan(&a.ID, &a.ProjectID, &a.UserID, &a.UserName, &a.Action, &a.TargetTitle, &a.Detail, &a.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (s *PostgresStore) AddProjectActivity(ctx context.Context, projectID, userID, action, targetTitle, detail string) error {
	var uid *string
	if strings.TrimSpace(userID) != "" {
		uid = &userID
	}
	_, err := s.pool.Exec(ctx, `
		INSERT INTO project_activities (id, project_id, user_id, action, target_title, detail)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, uuid.NewString(), projectID, uid, action, targetTitle, detail)
	return err
}

func (s *PostgresStore) ListHolidays(ctx context.Context, projectID string) ([]domain.Holiday, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, project_id, holiday_date, name, created_at
		FROM project_holidays
		WHERE project_id = $1
		ORDER BY holiday_date ASC
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.Holiday, 0)
	for rows.Next() {
		var h domain.Holiday
		var d time.Time
		if err := rows.Scan(&h.ID, &h.ProjectID, &d, &h.Name, &h.CreatedAt); err != nil {
			return nil, err
		}
		h.Date = d.Format(domain.DateLayout)
		out = append(out, h)
	}
	return out, rows.Err()
}

func (s *PostgresStore) CreateHoliday(ctx context.Context, projectID string, in domain.HolidayInput) (domain.Holiday, error) {
	id := uuid.NewString()
	var h domain.Holiday
	var d time.Time
	err := s.pool.QueryRow(ctx, `
		INSERT INTO project_holidays (id, project_id, holiday_date, name)
		VALUES ($1, $2, $3::date, $4)
		ON CONFLICT (project_id, holiday_date) DO UPDATE SET name = EXCLUDED.name
		RETURNING id, project_id, holiday_date, name, created_at
	`, id, projectID, in.Date, strings.TrimSpace(in.Name)).Scan(
		&h.ID, &h.ProjectID, &d, &h.Name, &h.CreatedAt,
	)
	if err != nil {
		return domain.Holiday{}, err
	}
	h.Date = d.Format(domain.DateLayout)
	return h, nil
}

func (s *PostgresStore) DeleteHoliday(ctx context.Context, projectID, holidayID string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM project_holidays WHERE id = $1 AND project_id = $2`, holidayID, projectID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresStore) ListProjectNotes(ctx context.Context, projectID string) ([]domain.ProjectNote, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, project_id, tag, title, body, is_resolved, created_at, updated_at
		FROM project_notes
		WHERE project_id = $1
		ORDER BY is_resolved ASC, created_at DESC
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.ProjectNote, 0)
	for rows.Next() {
		var n domain.ProjectNote
		if err := rows.Scan(&n.ID, &n.ProjectID, &n.Tag, &n.Title, &n.Body, &n.IsResolved, &n.CreatedAt, &n.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

func (s *PostgresStore) CreateProjectNote(ctx context.Context, projectID string, in domain.ProjectNoteInput) (domain.ProjectNote, error) {
	tag := in.Tag
	if tag == "" {
		tag = domain.NoteTagAdhoc
	}
	id := uuid.NewString()
	var n domain.ProjectNote
	err := s.pool.QueryRow(ctx, `
		INSERT INTO project_notes (id, project_id, tag, title, body, is_resolved)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, project_id, tag, title, body, is_resolved, created_at, updated_at
	`, id, projectID, string(tag), strings.TrimSpace(in.Title), strings.TrimSpace(in.Body), in.IsResolved).Scan(
		&n.ID, &n.ProjectID, &n.Tag, &n.Title, &n.Body, &n.IsResolved, &n.CreatedAt, &n.UpdatedAt,
	)
	return n, err
}

func (s *PostgresStore) UpdateProjectNote(ctx context.Context, projectID, noteID string, in domain.ProjectNoteInput) (domain.ProjectNote, error) {
	tag := in.Tag
	if tag == "" {
		tag = domain.NoteTagAdhoc
	}
	var n domain.ProjectNote
	err := s.pool.QueryRow(ctx, `
		UPDATE project_notes
		SET tag = $3, title = $4, body = $5, is_resolved = $6, updated_at = NOW()
		WHERE id = $1 AND project_id = $2
		RETURNING id, project_id, tag, title, body, is_resolved, created_at, updated_at
	`, noteID, projectID, string(tag), strings.TrimSpace(in.Title), strings.TrimSpace(in.Body), in.IsResolved).Scan(
		&n.ID, &n.ProjectID, &n.Tag, &n.Title, &n.Body, &n.IsResolved, &n.CreatedAt, &n.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ProjectNote{}, ErrNotFound
	}
	return n, err
}

func (s *PostgresStore) DeleteProjectNote(ctx context.Context, projectID, noteID string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM project_notes WHERE id = $1 AND project_id = $2`, noteID, projectID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresStore) GetFlowchart(ctx context.Context, projectID string) (domain.Flowchart, error) {
	fc := domain.Flowchart{
		Nodes: make([]domain.FlowchartNode, 0),
		Edges: make([]domain.FlowchartEdge, 0),
	}

	nRows, err := s.pool.Query(ctx, `
		SELECT id, task_id, node_type, label, info, color, pos_x, pos_y, width, height, z_index
		FROM flowchart_nodes
		WHERE project_id = $1
		ORDER BY z_index ASC, created_at ASC
	`, projectID)
	if err != nil {
		return fc, err
	}
	defer nRows.Close()

	for nRows.Next() {
		var n domain.FlowchartNode
		if err := nRows.Scan(&n.ID, &n.TaskID, &n.NodeType, &n.Label, &n.Info, &n.Color, &n.PosX, &n.PosY, &n.Width, &n.Height, &n.ZIndex); err != nil {
			return fc, err
		}
		fc.Nodes = append(fc.Nodes, n)
	}
	if err := nRows.Err(); err != nil {
		return fc, err
	}

	eRows, err := s.pool.Query(ctx, `
		SELECT id, source_node_id, target_node_id, label, edge_type, line_style, arrow_type, color, animated
		FROM flowchart_edges
		WHERE project_id = $1
		ORDER BY created_at ASC
	`, projectID)
	if err != nil {
		return fc, err
	}
	defer eRows.Close()

	for eRows.Next() {
		var e domain.FlowchartEdge
		if err := eRows.Scan(&e.ID, &e.SourceNodeID, &e.TargetNodeID, &e.Label, &e.EdgeType, &e.LineStyle, &e.ArrowType, &e.Color, &e.Animated); err != nil {
			return fc, err
		}
		fc.Edges = append(fc.Edges, e)
	}
	return fc, eRows.Err()
}

func (s *PostgresStore) SaveFlowchart(ctx context.Context, projectID string, fc domain.Flowchart) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM flowchart_edges WHERE project_id = $1`, projectID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM flowchart_nodes WHERE project_id = $1`, projectID); err != nil {
		return err
	}

	for _, n := range fc.Nodes {
		color := strings.TrimSpace(n.Color)
		if color == "" {
			color = "slate"
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO flowchart_nodes (id, project_id, task_id, node_type, label, info, color, pos_x, pos_y, width, height, z_index)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		`, n.ID, projectID, cleanNullableUUID(n.TaskID), string(n.NodeType), strings.TrimSpace(n.Label), strings.TrimSpace(n.Info), color, n.PosX, n.PosY, n.Width, n.Height, n.ZIndex); err != nil {
			return err
		}
	}

	for _, e := range fc.Edges {
		et := strings.TrimSpace(e.EdgeType)
		if et == "" {
			et = "smoothstep"
		}
		ls := strings.TrimSpace(e.LineStyle)
		if ls == "" {
			ls = "solid"
		}
		at := strings.TrimSpace(e.ArrowType)
		if at == "" {
			at = "end"
		}
		ec := strings.TrimSpace(e.Color)
		if ec == "" {
			ec = "slate"
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO flowchart_edges (id, project_id, source_node_id, target_node_id, label, edge_type, line_style, arrow_type, color, animated)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		`, e.ID, projectID, e.SourceNodeID, e.TargetNodeID, strings.TrimSpace(e.Label), et, ls, at, ec, e.Animated); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}
