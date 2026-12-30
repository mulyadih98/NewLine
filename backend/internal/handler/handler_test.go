package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/mulyadih98/NewLine/backend/internal/auth"
	"github.com/mulyadih98/NewLine/backend/internal/domain"
	"github.com/mulyadih98/NewLine/backend/internal/repository"
)

type memoryStore struct {
	users      map[string]domain.User
	projects   map[string]domain.Project
	members    map[string][]domain.ProjectMember
	columns    map[string][]domain.KanbanColumn
	tasks      map[string]domain.Task
	subtasks   map[string]domain.SubTask
	comments   map[string][]domain.TaskComment
	activities map[string][]domain.ProjectActivity
	holidays   map[string]domain.Holiday
	notes      map[string]domain.ProjectNote
	flowcharts map[string]domain.Flowchart
	seq        int
}

func newMemoryStore() *memoryStore {
	return &memoryStore{
		users:      make(map[string]domain.User),
		projects:   make(map[string]domain.Project),
		members:    make(map[string][]domain.ProjectMember),
		columns:    make(map[string][]domain.KanbanColumn),
		tasks:      make(map[string]domain.Task),
		subtasks:   make(map[string]domain.SubTask),
		comments:   make(map[string][]domain.TaskComment),
		activities: make(map[string][]domain.ProjectActivity),
		holidays:   make(map[string]domain.Holiday),
		notes:      make(map[string]domain.ProjectNote),
		flowcharts: make(map[string]domain.Flowchart),
	}
}

func (m *memoryStore) nextID(prefix string) string {
	m.seq++
	return fmt.Sprintf("%s-%d", prefix, m.seq)
}

func (m *memoryStore) CreateUser(_ context.Context, name, email, hash string) (domain.User, error) {
	norm := strings.ToLower(strings.TrimSpace(email))
	for _, u := range m.users {
		if u.Email == norm {
			return domain.User{}, repository.ErrEmailConflict
		}
	}
	u := domain.User{ID: m.nextID("u"), Name: name, Email: norm, PasswordHash: hash, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	m.users[u.ID] = u
	return u, nil
}

func (m *memoryStore) GetUserByEmail(_ context.Context, email string) (domain.User, error) {
	norm := strings.ToLower(strings.TrimSpace(email))
	for _, u := range m.users {
		if u.Email == norm {
			return u, nil
		}
	}
	return domain.User{}, repository.ErrNotFound
}

func (m *memoryStore) GetUserByID(_ context.Context, id string) (domain.User, error) {
	u, ok := m.users[id]
	if !ok {
		return domain.User{}, repository.ErrNotFound
	}
	return u, nil
}

func (m *memoryStore) ListProjectsForUser(_ context.Context, userID string) ([]domain.Project, error) {
	out := make([]domain.Project, 0)
	for pid, list := range m.members {
		for _, mem := range list {
			if mem.UserID == userID {
				if p, ok := m.projects[pid]; ok {
					out = append(out, p)
				}
				break
			}
		}
	}
	return out, nil
}

func (m *memoryStore) IsProjectMember(_ context.Context, projectID, userID string) (bool, domain.MemberRole, error) {
	for _, mem := range m.members[projectID] {
		if mem.UserID == userID {
			return true, mem.Role, nil
		}
	}
	return false, "", nil
}

func (m *memoryStore) GetProject(_ context.Context, id string) (domain.Project, error) {
	p, ok := m.projects[id]
	if !ok {
		return domain.Project{}, repository.ErrNotFound
	}
	return p, nil
}

func (m *memoryStore) CreateProject(_ context.Context, ownerID string, in domain.ProjectInput) (domain.Project, error) {
	p := domain.Project{ID: m.nextID("p"), Name: in.Name, Description: in.Description, OwnerID: ownerID, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	m.projects[p.ID] = p
	owner := m.users[ownerID]
	m.members[p.ID] = []domain.ProjectMember{
		{ProjectID: p.ID, UserID: ownerID, Name: owner.Name, Email: owner.Email, Role: domain.RoleOwner, CreatedAt: time.Now()},
	}
	m.columns[p.ID] = []domain.KanbanColumn{
		{ID: m.nextID("c"), ProjectID: p.ID, ColumnKey: "todo", Name: "Todo", SortOrder: 0, IsDone: false},
		{ID: m.nextID("c"), ProjectID: p.ID, ColumnKey: "in_progress", Name: "In Progress", SortOrder: 1, IsDone: false},
		{ID: m.nextID("c"), ProjectID: p.ID, ColumnKey: "done", Name: "Done", SortOrder: 2, IsDone: true},
	}
	return p, nil
}

func (m *memoryStore) UpdateProject(_ context.Context, id string, in domain.ProjectInput) (domain.Project, error) {
	p, ok := m.projects[id]
	if !ok {
		return domain.Project{}, repository.ErrNotFound
	}
	p.Name = in.Name
	p.Description = in.Description
	m.projects[id] = p
	return p, nil
}

func (m *memoryStore) DeleteProject(_ context.Context, id string) error {
	if _, ok := m.projects[id]; !ok {
		return repository.ErrNotFound
	}
	delete(m.projects, id)
	return nil
}

func (m *memoryStore) ListProjectMembers(_ context.Context, projectID string) ([]domain.ProjectMember, error) {
	return m.members[projectID], nil
}

func (m *memoryStore) AddProjectMemberByEmail(ctx context.Context, projectID, email string) (domain.ProjectMember, error) {
	u, err := m.GetUserByEmail(ctx, email)
	if err != nil {
		return domain.ProjectMember{}, err
	}
	for _, mem := range m.members[projectID] {
		if mem.UserID == u.ID {
			return mem, nil
		}
	}
	mem := domain.ProjectMember{ProjectID: projectID, UserID: u.ID, Name: u.Name, Email: u.Email, Role: domain.RoleMember, CreatedAt: time.Now()}
	m.members[projectID] = append(m.members[projectID], mem)
	return mem, nil
}

func (m *memoryStore) RemoveProjectMember(_ context.Context, projectID, userID string) error {
	list := m.members[projectID]
	for i, mem := range list {
		if mem.UserID == userID {
			if mem.Role == domain.RoleOwner {
				return repository.ErrCannotRemoveOwner
			}
			m.members[projectID] = append(list[:i], list[i+1:]...)
			return nil
		}
	}
	return repository.ErrNotFound
}

func (m *memoryStore) ListKanbanColumns(_ context.Context, projectID string) ([]domain.KanbanColumn, error) {
	return m.columns[projectID], nil
}

func (m *memoryStore) CreateKanbanColumn(_ context.Context, projectID string, in domain.KanbanColumnInput) (domain.KanbanColumn, error) {
	col := domain.KanbanColumn{
		ID: m.nextID("c"), ProjectID: projectID, ColumnKey: domain.SlugifyColumnKey(in.Name),
		Name: in.Name, SortOrder: len(m.columns[projectID]), IsDone: in.IsDone, CreatedAt: time.Now(),
	}
	m.columns[projectID] = append(m.columns[projectID], col)
	return col, nil
}

func (m *memoryStore) UpdateKanbanColumn(_ context.Context, projectID, columnID string, in domain.KanbanColumnInput) (domain.KanbanColumn, error) {
	for i, c := range m.columns[projectID] {
		if c.ID == columnID {
			c.Name = in.Name
			c.IsDone = in.IsDone
			m.columns[projectID][i] = c
			return c, nil
		}
	}
	return domain.KanbanColumn{}, repository.ErrNotFound
}

func (m *memoryStore) DeleteKanbanColumn(_ context.Context, projectID, columnID string) error {
	cols := m.columns[projectID]
	if len(cols) <= 1 {
		return repository.ErrLastKanbanColumn
	}
	idx := -1
	fallbackKey := ""
	for i, c := range cols {
		if c.ID == columnID {
			idx = i
		} else if fallbackKey == "" {
			fallbackKey = c.ColumnKey
		}
	}
	if idx == -1 {
		return repository.ErrNotFound
	}
	removedKey := cols[idx].ColumnKey
	for id, t := range m.tasks {
		if t.ProjectID == projectID && string(t.Status) == removedKey {
			t.Status = domain.TaskStatus(fallbackKey)
			m.tasks[id] = t
		}
	}
	m.columns[projectID] = append(cols[:idx], cols[idx+1:]...)
	return nil
}

func (m *memoryStore) ListTasksByProject(_ context.Context, projectID string) ([]domain.Task, error) {
	out := make([]domain.Task, 0)
	for _, t := range m.tasks {
		if t.ProjectID == projectID {
			subs := make([]domain.SubTask, 0)
			for _, st := range m.subtasks {
				if st.TaskID == t.ID {
					subs = append(subs, st)
				}
			}
			t.SubTasks = subs
			out = append(out, t)
		}
	}
	return domain.ApplyWBSRollup(out), nil
}

func (m *memoryStore) CreateTask(_ context.Context, projectID string, in domain.TaskInput) (domain.Task, error) {
	status := in.Status
	if status == "" {
		status = domain.StatusTodo
	}
	t := domain.Task{
		ID: m.nextID("t"), ProjectID: projectID, AssigneeID: in.AssigneeID, Title: in.Title, Description: in.Description,
		EstimateValue: in.EstimateValue, EstimateUnit: in.EstimateUnit,
		StartDate: in.StartDate, EndDate: in.EndDate, Status: status,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	m.tasks[t.ID] = t
	return t, nil
}

func (m *memoryStore) UpdateTask(_ context.Context, projectID, taskID string, in domain.TaskInput) (domain.Task, error) {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return domain.Task{}, repository.ErrNotFound
	}
	t.AssigneeID = in.AssigneeID
	t.Title = in.Title
	t.Description = in.Description
	t.EstimateValue = in.EstimateValue
	t.EstimateUnit = in.EstimateUnit
	t.StartDate = in.StartDate
	t.EndDate = in.EndDate
	if in.Status != "" {
		t.Status = in.Status
	}
	m.tasks[taskID] = t
	return t, nil
}

func (m *memoryStore) DeleteTask(_ context.Context, projectID, taskID string) error {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return repository.ErrNotFound
	}
	delete(m.tasks, taskID)
	return nil
}

func (m *memoryStore) ListSubTasks(_ context.Context, projectID, taskID string) ([]domain.SubTask, error) {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return nil, repository.ErrNotFound
	}
	out := make([]domain.SubTask, 0)
	for _, st := range m.subtasks {
		if st.TaskID == taskID {
			out = append(out, st)
		}
	}
	return out, nil
}

func (m *memoryStore) CreateSubTask(_ context.Context, projectID, taskID string, in domain.SubTaskInput) (domain.SubTask, error) {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return domain.SubTask{}, repository.ErrNotFound
	}
	st := domain.SubTask{
		ID: m.nextID("st"), TaskID: taskID, AssigneeID: in.AssigneeID, Title: in.Title, IsDone: in.IsDone, SortOrder: in.SortOrder,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	m.subtasks[st.ID] = st
	return st, nil
}

func (m *memoryStore) UpdateSubTask(_ context.Context, projectID, taskID, subtaskID string, in domain.SubTaskInput) (domain.SubTask, error) {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return domain.SubTask{}, repository.ErrNotFound
	}
	st, ok := m.subtasks[subtaskID]
	if !ok || st.TaskID != taskID {
		return domain.SubTask{}, repository.ErrNotFound
	}
	st.Title = in.Title
	st.IsDone = in.IsDone
	st.SortOrder = in.SortOrder
	st.AssigneeID = in.AssigneeID
	m.subtasks[subtaskID] = st
	return st, nil
}

func (m *memoryStore) DeleteSubTask(_ context.Context, projectID, taskID, subtaskID string) error {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return repository.ErrNotFound
	}
	st, ok := m.subtasks[subtaskID]
	if !ok || st.TaskID != taskID {
		return repository.ErrNotFound
	}
	delete(m.subtasks, subtaskID)
	return nil
}

func (m *memoryStore) ListTaskComments(_ context.Context, projectID, taskID string) ([]domain.TaskComment, error) {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return nil, repository.ErrNotFound
	}
	return m.comments[taskID], nil
}

func (m *memoryStore) CreateTaskComment(_ context.Context, projectID, taskID, userID, body string) (domain.TaskComment, error) {
	t, ok := m.tasks[taskID]
	if !ok || t.ProjectID != projectID {
		return domain.TaskComment{}, repository.ErrNotFound
	}
	c := domain.TaskComment{ID: m.nextID("cm"), TaskID: taskID, UserID: userID, UserName: m.users[userID].Name, Body: body, CreatedAt: time.Now()}
	m.comments[taskID] = append(m.comments[taskID], c)
	return c, nil
}

func (m *memoryStore) ListProjectActivities(_ context.Context, projectID string, _ int) ([]domain.ProjectActivity, error) {
	return m.activities[projectID], nil
}

func (m *memoryStore) AddProjectActivity(_ context.Context, projectID, userID, action, targetTitle, detail string) error {
	a := domain.ProjectActivity{ID: m.nextID("act"), ProjectID: projectID, UserName: m.users[userID].Name, Action: action, TargetTitle: targetTitle, Detail: detail, CreatedAt: time.Now()}
	m.activities[projectID] = append([]domain.ProjectActivity{a}, m.activities[projectID]...)
	return nil
}

func (m *memoryStore) ListHolidays(_ context.Context, projectID string) ([]domain.Holiday, error) {
	out := make([]domain.Holiday, 0)
	for _, h := range m.holidays {
		if h.ProjectID == projectID {
			out = append(out, h)
		}
	}
	return out, nil
}

func (m *memoryStore) CreateHoliday(_ context.Context, projectID string, in domain.HolidayInput) (domain.Holiday, error) {
	h := domain.Holiday{ID: m.nextID("h"), ProjectID: projectID, Date: in.Date, Name: in.Name, CreatedAt: time.Now()}
	m.holidays[h.ID] = h
	return h, nil
}

func (m *memoryStore) DeleteHoliday(_ context.Context, projectID, holidayID string) error {
	h, ok := m.holidays[holidayID]
	if !ok || h.ProjectID != projectID {
		return repository.ErrNotFound
	}
	delete(m.holidays, holidayID)
	return nil
}

func (m *memoryStore) ListProjectNotes(_ context.Context, projectID string) ([]domain.ProjectNote, error) {
	out := make([]domain.ProjectNote, 0)
	for _, n := range m.notes {
		if n.ProjectID == projectID {
			out = append(out, n)
		}
	}
	return out, nil
}

func (m *memoryStore) CreateProjectNote(_ context.Context, projectID string, in domain.ProjectNoteInput) (domain.ProjectNote, error) {
	tag := in.Tag
	if tag == "" {
		tag = domain.NoteTagAdhoc
	}
	n := domain.ProjectNote{ID: m.nextID("n"), ProjectID: projectID, Tag: tag, Title: in.Title, Body: in.Body, IsResolved: in.IsResolved, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	m.notes[n.ID] = n
	return n, nil
}

func (m *memoryStore) UpdateProjectNote(_ context.Context, projectID, noteID string, in domain.ProjectNoteInput) (domain.ProjectNote, error) {
	n, ok := m.notes[noteID]
	if !ok || n.ProjectID != projectID {
		return domain.ProjectNote{}, repository.ErrNotFound
	}
	n.Tag = in.Tag
	n.Title = in.Title
	n.Body = in.Body
	n.IsResolved = in.IsResolved
	m.notes[noteID] = n
	return n, nil
}

func (m *memoryStore) DeleteProjectNote(_ context.Context, projectID, noteID string) error {
	n, ok := m.notes[noteID]
	if !ok || n.ProjectID != projectID {
		return repository.ErrNotFound
	}
	delete(m.notes, noteID)
	return nil
}

func (m *memoryStore) GetFlowchart(_ context.Context, projectID string) (domain.Flowchart, error) {
	if fc, ok := m.flowcharts[projectID]; ok {
		return fc, nil
	}
	return domain.Flowchart{Nodes: []domain.FlowchartNode{}, Edges: []domain.FlowchartEdge{}}, nil
}

func (m *memoryStore) SaveFlowchart(_ context.Context, projectID string, fc domain.Flowchart) error {
	m.flowcharts[projectID] = fc
	return nil
}

func TestCollaborationAndKanbanFlow(t *testing.T) {
	store := newMemoryStore()
	authMgr := auth.NewManager("unit-test-secret", time.Hour)
	srv := NewServer(store, authMgr, "http://localhost:3000").Router()

	register := func(name, email string) string {
		body := fmt.Sprintf(`{"name":"%s","email":"%s","password":"password123"}`, name, email)
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", bytes.NewBufferString(body))
		rec := httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		if rec.Code != http.StatusCreated {
			t.Fatalf("register failed (%d): %s", rec.Code, rec.Body.String())
		}
		var resp struct {
			Token string `json:"token"`
		}
		_ = json.NewDecoder(rec.Body).Decode(&resp)
		return resp.Token
	}

	ownerTok := register("Alice", "alice@newline.local")
	bobTok := register("Bob", "bob@newline.local")

	// 1. Alice creates project
	req := httptest.NewRequest(http.MethodPost, "/api/v1/projects", bytes.NewBufferString(`{"name":"Collab App"}`))
	req.Header.Set("Authorization", "Bearer "+ownerTok)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create project failed: %d", rec.Code)
	}
	var projResp struct {
		Project domain.Project `json:"project"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&projResp)
	pid := projResp.Project.ID

	// 2. Bob is denied access before invite (403)
	req = httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+pid, nil)
	req.Header.Set("Authorization", "Bearer "+bobTok)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-member Bob, got %d", rec.Code)
	}

	// 3. Alice invites Bob
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+pid+"/members", bytes.NewBufferString(`{"email":"bob@newline.local"}`))
	req.Header.Set("Authorization", "Bearer "+ownerTok)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("invite Bob failed (%d): %s", rec.Code, rec.Body.String())
	}

	// 4. Bob can now access project & add a custom Kanban column "QA Review"
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+pid+"/columns", bytes.NewBufferString(`{"name":"QA Review","is_done":false}`))
	req.Header.Set("Authorization", "Bearer "+bobTok)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create custom column failed (%d): %s", rec.Code, rec.Body.String())
	}

	// 5. Create task in custom column "qa_review" + comment + check activity log
	taskJSON := `{"title":"Verify OAuth","estimate_value":1,"estimate_unit":"days","start_date":"2026-02-01","end_date":"2026-02-01","status":"qa_review"}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+pid+"/tasks", bytes.NewBufferString(taskJSON))
	req.Header.Set("Authorization", "Bearer "+bobTok)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create task in custom column failed (%d): %s", rec.Code, rec.Body.String())
	}
	var taskResp struct {
		Task domain.Task `json:"task"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&taskResp)

	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+pid+"/tasks/"+taskResp.Task.ID+"/comments", bytes.NewBufferString(`{"body":"Ready for QA"}`))
	req.Header.Set("Authorization", "Bearer "+bobTok)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create comment failed (%d): %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+pid+"/activities", nil)
	req.Header.Set("Authorization", "Bearer "+ownerTok)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("list activities failed: %d", rec.Code)
	}
	var actResp struct {
		Activities []domain.ProjectActivity `json:"activities"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&actResp)
	if len(actResp.Activities) < 4 {
		t.Fatalf("expected >=4 activities logged, got %d", len(actResp.Activities))
	}
}
