package handler

import (
	"bytes"
	"context"
	"encoding/json"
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
	users    map[string]domain.User
	projects map[string]domain.Project
	tasks    map[string]domain.Task
	subtasks map[string]domain.SubTask
	holidays map[string]domain.Holiday
	notes    map[string]domain.ProjectNote
	seq      int
}

func newMemoryStore() *memoryStore {
	return &memoryStore{
		users:    make(map[string]domain.User),
		projects: make(map[string]domain.Project),
		tasks:    make(map[string]domain.Task),
		subtasks: make(map[string]domain.SubTask),
		holidays: make(map[string]domain.Holiday),
		notes:    make(map[string]domain.ProjectNote),
	}
}

func (m *memoryStore) nextID(prefix string) string {
	m.seq++
	return prefix + "-" + string(rune('0'+m.seq))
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

func (m *memoryStore) ListProjects(_ context.Context) ([]domain.Project, error) {
	out := make([]domain.Project, 0, len(m.projects))
	for _, p := range m.projects {
		out = append(out, p)
	}
	return out, nil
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
		ID: m.nextID("t"), ProjectID: projectID, Title: in.Title, Description: in.Description,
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
		ID: m.nextID("st"), TaskID: taskID, Title: in.Title, IsDone: in.IsDone, SortOrder: in.SortOrder,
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
	n := domain.ProjectNote{
		ID: m.nextID("n"), ProjectID: projectID, Tag: tag, Title: in.Title, Body: in.Body,
		IsResolved: in.IsResolved, CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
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

func TestEndToEndFlow(t *testing.T) {
	store := newMemoryStore()
	authMgr := auth.NewManager("unit-test-secret", time.Hour)
	srv := NewServer(store, authMgr, "http://localhost:3000").Router()

	// 1. Unauthorized access rejected
	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}

	// 2. Register user
	regBody := `{"name":"Mulyadi","email":"mulyadi@newline.local","password":"password123"}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", bytes.NewBufferString(regBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on register, got %d: %s", rec.Code, rec.Body.String())
	}
	var authResp struct {
		Token string `json:"token"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&authResp)
	if authResp.Token == "" {
		t.Fatal("expected non-empty token")
	}

	// 3. Create project
	projBody := `{"name":"Q1 Launch","description":"Timeline rollout"}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects", bytes.NewBufferString(projBody))
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on create project, got %d: %s", rec.Code, rec.Body.String())
	}
	var projResp struct {
		Project domain.Project `json:"project"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&projResp)

	// 4. Reject invalid date range task
	badTask := `{"title":"Bad Dates","estimate_value":2,"estimate_unit":"days","start_date":"2026-02-10","end_date":"2026-02-05"}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projResp.Project.ID+"/tasks", bytes.NewBufferString(badTask))
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on invalid date range, got %d", rec.Code)
	}

	// 5. Create valid task
	goodTask := `{"title":"Build Timeline","description":"Classic Slate grid","estimate_value":3,"estimate_unit":"days","start_date":"2026-02-01","end_date":"2026-02-03","status":"in_progress"}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projResp.Project.ID+"/tasks", bytes.NewBufferString(goodTask))
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on create task, got %d: %s", rec.Code, rec.Body.String())
	}

	// 6. Get project with timeline summary
	req = httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projResp.Project.ID, nil)
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on get project, got %d", rec.Code)
	}
	var detailResp struct {
		Tasks    []domain.Task          `json:"tasks"`
		Timeline domain.TimelineSummary `json:"timeline"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&detailResp)
	if len(detailResp.Tasks) != 1 || detailResp.Timeline.TotalSpanDays != 3 || detailResp.Timeline.TotalEstHours != 24 {
		t.Fatalf("unexpected detail response: %+v", detailResp)
	}
	taskID := detailResp.Tasks[0].ID

	// 7. Create & toggle subtask, then verify parent task counts
	subBody := `{"title":"Add sticky task column","is_done":false,"sort_order":1}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projResp.Project.ID+"/tasks/"+taskID+"/subtasks", bytes.NewBufferString(subBody))
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on create subtask, got %d: %s", rec.Code, rec.Body.String())
	}
	var subResp struct {
		SubTask domain.SubTask `json:"subtask"`
	}
	_ = json.NewDecoder(rec.Body).Decode(&subResp)

	toggleBody := `{"title":"Add sticky task column","is_done":true,"sort_order":1}`
	req = httptest.NewRequest(http.MethodPut, "/api/v1/projects/"+projResp.Project.ID+"/tasks/"+taskID+"/subtasks/"+subResp.SubTask.ID, bytes.NewBufferString(toggleBody))
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on toggle subtask, got %d: %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projResp.Project.ID, nil)
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	_ = json.NewDecoder(rec.Body).Decode(&detailResp)
	if detailResp.Tasks[0].SubTaskTotal != 1 || detailResp.Tasks[0].SubTaskDone != 1 {
		t.Fatalf("expected subtask counts 1/1, got %d/%d", detailResp.Tasks[0].SubTaskDone, detailResp.Tasks[0].SubTaskTotal)
	}

	// 8. Create & resolve ad-hoc note
	noteBody := `{"tag":"fix","title":"fix - login","body":"handle token refresh"}`
	req = httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projResp.Project.ID+"/notes", bytes.NewBufferString(noteBody))
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on create note, got %d: %s", rec.Code, rec.Body.String())
	}

	// 9. Fetch daily report (project + global)
	req = httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projResp.Project.ID+"/report?date=2026-02-02", nil)
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on project daily report, got %d: %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "/api/v1/report/daily?date=2026-02-02", nil)
	req.Header.Set("Authorization", "Bearer "+authResp.Token)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on global daily report, got %d: %s", rec.Code, rec.Body.String())
	}
}
