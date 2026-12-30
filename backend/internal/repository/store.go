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
	ErrNotFound      = errors.New("record not found")
	ErrEmailConflict = errors.New("email already registered")
)

type Store interface {
	CreateUser(ctx context.Context, name, email, passwordHash string) (domain.User, error)
	GetUserByEmail(ctx context.Context, email string) (domain.User, error)
	GetUserByID(ctx context.Context, id string) (domain.User, error)

	ListProjects(ctx context.Context) ([]domain.Project, error)
	GetProject(ctx context.Context, id string) (domain.Project, error)
	CreateProject(ctx context.Context, ownerID string, in domain.ProjectInput) (domain.Project, error)
	UpdateProject(ctx context.Context, id string, in domain.ProjectInput) (domain.Project, error)
	DeleteProject(ctx context.Context, id string) error

	ListTasksByProject(ctx context.Context, projectID string) ([]domain.Task, error)
	CreateTask(ctx context.Context, projectID string, in domain.TaskInput) (domain.Task, error)
	UpdateTask(ctx context.Context, projectID, taskID string, in domain.TaskInput) (domain.Task, error)
	DeleteTask(ctx context.Context, projectID, taskID string) error

	ListSubTasks(ctx context.Context, projectID, taskID string) ([]domain.SubTask, error)
	CreateSubTask(ctx context.Context, projectID, taskID string, in domain.SubTaskInput) (domain.SubTask, error)
	UpdateSubTask(ctx context.Context, projectID, taskID, subtaskID string, in domain.SubTaskInput) (domain.SubTask, error)
	DeleteSubTask(ctx context.Context, projectID, taskID, subtaskID string) error

	ListHolidays(ctx context.Context, projectID string) ([]domain.Holiday, error)
	CreateHoliday(ctx context.Context, projectID string, in domain.HolidayInput) (domain.Holiday, error)
	DeleteHoliday(ctx context.Context, projectID, holidayID string) error

	ListProjectNotes(ctx context.Context, projectID string) ([]domain.ProjectNote, error)
	CreateProjectNote(ctx context.Context, projectID string, in domain.ProjectNoteInput) (domain.ProjectNote, error)
	UpdateProjectNote(ctx context.Context, projectID, noteID string, in domain.ProjectNoteInput) (domain.ProjectNote, error)
	DeleteProjectNote(ctx context.Context, projectID, noteID string) error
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

func (s *PostgresStore) ListProjects(ctx context.Context) ([]domain.Project, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, name, description, owner_id, created_at, updated_at
		FROM projects
		ORDER BY created_at DESC
	`)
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
	id := uuid.NewString()
	var p domain.Project
	err := s.pool.QueryRow(ctx, `
		INSERT INTO projects (id, name, description, owner_id)
		VALUES ($1, $2, $3, $4)
		RETURNING id, name, description, owner_id, created_at, updated_at
	`, id, strings.TrimSpace(in.Name), strings.TrimSpace(in.Description), ownerID).Scan(
		&p.ID, &p.Name, &p.Description, &p.OwnerID, &p.CreatedAt, &p.UpdatedAt,
	)
	return p, err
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

func (s *PostgresStore) ListTasksByProject(ctx context.Context, projectID string) ([]domain.Task, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, project_id, assignee_id, title, description, estimate_value, estimate_unit,
		       start_date, end_date, status, progress, created_at, updated_at
		FROM tasks
		WHERE project_id = $1
		ORDER BY start_date ASC, end_date ASC, created_at ASC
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
			&t.ID, &t.ProjectID, &t.AssigneeID, &t.Title, &t.Description,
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
		SELECT st.id, st.task_id, st.title, st.is_done, st.progress,
		       st.estimate_value, st.estimate_unit, st.start_date, st.end_date,
		       st.sort_order, st.created_at, st.updated_at
		FROM subtasks st
		JOIN tasks t ON t.id = st.task_id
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
			&st.ID, &st.TaskID, &st.Title, &st.IsDone, &st.Progress,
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

func (s *PostgresStore) CreateTask(ctx context.Context, projectID string, in domain.TaskInput) (domain.Task, error) {
	id := uuid.NewString()
	status := in.Status
	if status == "" {
		status = domain.StatusTodo
	}
	progress := resolveTaskProgress(status, in.Progress)

	var t domain.Task
	var startDate, endDate time.Time
	err := s.pool.QueryRow(ctx, `
		INSERT INTO tasks (id, project_id, assignee_id, title, description, estimate_value, estimate_unit, start_date, end_date, status, progress)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10, $11)
		RETURNING id, project_id, assignee_id, title, description, estimate_value, estimate_unit,
		          start_date, end_date, status, progress, created_at, updated_at
	`, id, projectID, in.AssigneeID, strings.TrimSpace(in.Title), strings.TrimSpace(in.Description),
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
	`, taskID, projectID, in.AssigneeID, strings.TrimSpace(in.Title), strings.TrimSpace(in.Description),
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
		SELECT id, task_id, title, is_done, progress, estimate_value, estimate_unit,
		       start_date, end_date, sort_order, created_at, updated_at
		FROM subtasks
		WHERE task_id = $1
		ORDER BY sort_order ASC, created_at ASC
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
			&st.ID, &st.TaskID, &st.Title, &st.IsDone, &st.Progress,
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
	id := uuid.NewString()
	var st domain.SubTask
	var startDate, endDate *time.Time
	err = s.pool.QueryRow(ctx, `
		INSERT INTO subtasks (id, task_id, title, is_done, progress, estimate_value, estimate_unit, start_date, end_date, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10)
		RETURNING id, task_id, title, is_done, progress, estimate_value, estimate_unit, start_date, end_date, sort_order, created_at, updated_at
	`, id, taskID, strings.TrimSpace(in.Title), isDone, progress, estVal, string(estUnit), startPtr, endPtr, in.SortOrder).Scan(
		&st.ID, &st.TaskID, &st.Title, &st.IsDone, &st.Progress,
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
	var st domain.SubTask
	var startDate, endDate *time.Time
	err = s.pool.QueryRow(ctx, `
		UPDATE subtasks
		SET title = $3, is_done = $4, progress = $5,
		    estimate_value = $6, estimate_unit = $7,
		    start_date = $8::date, end_date = $9::date,
		    sort_order = $10, updated_at = NOW()
		WHERE id = $1 AND task_id = $2
		RETURNING id, task_id, title, is_done, progress, estimate_value, estimate_unit, start_date, end_date, sort_order, created_at, updated_at
	`, subtaskID, taskID, strings.TrimSpace(in.Title), isDone, progress, estVal, string(estUnit), startPtr, endPtr, in.SortOrder).Scan(
		&st.ID, &st.TaskID, &st.Title, &st.IsDone, &st.Progress,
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
