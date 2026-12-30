package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/mulyadih98/NewLine/backend/internal/auth"
	"github.com/mulyadih98/NewLine/backend/internal/domain"
	"github.com/mulyadih98/NewLine/backend/internal/repository"
)

type ctxKey string

const claimsContextKey ctxKey = "auth_claims"

type Server struct {
	store         repository.Store
	auth          *auth.Manager
	allowedOrigin string
}

func NewServer(store repository.Store, authMgr *auth.Manager, allowedOrigin string) *Server {
	if allowedOrigin == "" {
		allowedOrigin = "http://localhost:3000"
	}
	return &Server{
		store:         store,
		auth:          authMgr,
		allowedOrigin: allowedOrigin,
	}
}

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(s.corsMiddleware)

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{
			"status":  "ok",
			"service": "newline-api",
		})
	})

	r.Route("/api/v1", func(r chi.Router) {
		r.Post("/auth/register", s.handleRegister)
		r.Post("/auth/login", s.handleLogin)

		r.Group(func(r chi.Router) {
			r.Use(s.authMiddleware)

			r.Get("/auth/me", s.handleMe)

			r.Get("/projects", s.handleListProjects)
			r.Post("/projects", s.handleCreateProject)
			r.Get("/projects/{projectID}", s.handleGetProject)
			r.Put("/projects/{projectID}", s.handleUpdateProject)
			r.Delete("/projects/{projectID}", s.handleDeleteProject)

			r.Get("/projects/{projectID}/tasks", s.handleListTasks)
			r.Post("/projects/{projectID}/tasks", s.handleCreateTask)
			r.Put("/projects/{projectID}/tasks/{taskID}", s.handleUpdateTask)
			r.Delete("/projects/{projectID}/tasks/{taskID}", s.handleDeleteTask)

			r.Get("/projects/{projectID}/tasks/{taskID}/subtasks", s.handleListSubTasks)
			r.Post("/projects/{projectID}/tasks/{taskID}/subtasks", s.handleCreateSubTask)
			r.Put("/projects/{projectID}/tasks/{taskID}/subtasks/{subtaskID}", s.handleUpdateSubTask)
			r.Delete("/projects/{projectID}/tasks/{taskID}/subtasks/{subtaskID}", s.handleDeleteSubTask)

			r.Get("/projects/{projectID}/holidays", s.handleListHolidays)
			r.Post("/projects/{projectID}/holidays", s.handleCreateHoliday)
			r.Delete("/projects/{projectID}/holidays/{holidayID}", s.handleDeleteHoliday)

			r.Get("/projects/{projectID}/notes", s.handleListProjectNotes)
			r.Post("/projects/{projectID}/notes", s.handleCreateProjectNote)
			r.Put("/projects/{projectID}/notes/{noteID}", s.handleUpdateProjectNote)
			r.Delete("/projects/{projectID}/notes/{noteID}", s.handleDeleteProjectNote)

			r.Get("/projects/{projectID}/report", s.handleProjectDailyReport)
			r.Get("/report/daily", s.handleGlobalDailyReport)
		})
	})

	return r
}

func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", s.allowedOrigin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := r.Header.Get("Authorization")
		if !strings.HasPrefix(header, "Bearer ") {
			writeError(w, http.StatusUnauthorized, "missing authorization token")
			return
		}
		tokenStr := strings.TrimSpace(strings.TrimPrefix(header, "Bearer "))
		claims, err := s.auth.ParseToken(tokenStr)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "invalid or expired token")
			return
		}
		ctx := context.WithValue(r.Context(), claimsContextKey, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func getClaims(ctx context.Context) *auth.Claims {
	claims, _ := ctx.Value(claimsContextKey).(*auth.Claims)
	return claims
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		writeError(w, http.StatusBadRequest, domain.ErrEmptyName.Error())
		return
	}
	if err := domain.ValidateLoginInput(body.Email, body.Password); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	hash, err := auth.HashPassword(body.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to process password")
		return
	}

	user, err := s.store.CreateUser(r.Context(), body.Name, body.Email, hash)
	if errors.Is(err, repository.ErrEmailConflict) {
		writeError(w, http.StatusConflict, "email already registered")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create user")
		return
	}

	token, err := s.auth.GenerateToken(user.ID, user.Email)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to issue token")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"token": token,
		"user":  user,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateLoginInput(body.Email, body.Password); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	user, err := s.store.GetUserByEmail(r.Context(), body.Email)
	if errors.Is(err, repository.ErrNotFound) || !auth.CheckPassword(user.PasswordHash, body.Password) {
		writeError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch user")
		return
	}

	token, err := s.auth.GenerateToken(user.ID, user.Email)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to issue token")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	user, err := s.store.GetUserByID(r.Context(), claims.UserID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusUnauthorized, "user not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch user")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (s *Server) handleListProjects(w http.ResponseWriter, r *http.Request) {
	projects, err := s.store.ListProjects(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list projects")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"projects": projects})
}

func (s *Server) handleCreateProject(w http.ResponseWriter, r *http.Request) {
	var in domain.ProjectInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateProjectInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	claims := getClaims(r.Context())
	project, err := s.store.CreateProject(r.Context(), claims.UserID, in)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create project")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"project": project})
}

func (s *Server) handleGetProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	project, err := s.store.GetProject(r.Context(), projectID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	tasks, err := s.store.ListTasksByProject(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch tasks")
		return
	}

	holidays, err := s.store.ListHolidays(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch holidays")
		return
	}

	notes, err := s.store.ListProjectNotes(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch notes")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"project":  project,
		"tasks":    tasks,
		"holidays": holidays,
		"notes":    notes,
		"timeline": domain.BuildTimelineSummary(tasks),
	})
}

func (s *Server) handleUpdateProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	var in domain.ProjectInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateProjectInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	project, err := s.store.UpdateProject(r.Context(), projectID, in)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update project")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"project": project})
}

func (s *Server) handleDeleteProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	err := s.store.DeleteProject(r.Context(), projectID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete project")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListTasks(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	if _, err := s.store.GetProject(r.Context(), projectID); errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	tasks, err := s.store.ListTasksByProject(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list tasks")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"tasks":    tasks,
		"timeline": domain.BuildTimelineSummary(tasks),
	})
}

func (s *Server) handleCreateTask(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	if _, err := s.store.GetProject(r.Context(), projectID); errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	var in domain.TaskInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateTaskInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	task, err := s.store.CreateTask(r.Context(), projectID, in)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create task")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"task": task})
}

func (s *Server) handleUpdateTask(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")

	var in domain.TaskInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateTaskInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	task, err := s.store.UpdateTask(r.Context(), projectID, taskID, in)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update task")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"task": task})
}

func (s *Server) handleDeleteTask(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")

	err := s.store.DeleteTask(r.Context(), projectID, taskID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete task")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListSubTasks(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")

	subtasks, err := s.store.ListSubTasks(r.Context(), projectID, taskID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list subtasks")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"subtasks": subtasks,
		"progress": domain.CalculateSubTaskProgress(subtasks),
	})
}

func (s *Server) handleCreateSubTask(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")

	var in domain.SubTaskInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateSubTaskInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	subtask, err := s.store.CreateSubTask(r.Context(), projectID, taskID, in)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create subtask")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"subtask": subtask})
}

func (s *Server) handleUpdateSubTask(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")
	subtaskID := chi.URLParam(r, "subtaskID")

	var in domain.SubTaskInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateSubTaskInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	subtask, err := s.store.UpdateSubTask(r.Context(), projectID, taskID, subtaskID, in)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "subtask not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update subtask")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"subtask": subtask})
}

func (s *Server) handleDeleteSubTask(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")
	subtaskID := chi.URLParam(r, "subtaskID")

	err := s.store.DeleteSubTask(r.Context(), projectID, taskID, subtaskID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "subtask not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete subtask")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListHolidays(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	if _, err := s.store.GetProject(r.Context(), projectID); errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	holidays, err := s.store.ListHolidays(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list holidays")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"holidays": holidays})
}

func (s *Server) handleCreateHoliday(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	if _, err := s.store.GetProject(r.Context(), projectID); errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	var in domain.HolidayInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateHolidayInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	holiday, err := s.store.CreateHoliday(r.Context(), projectID, in)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save holiday")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"holiday": holiday})
}

func (s *Server) handleDeleteHoliday(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	holidayID := chi.URLParam(r, "holidayID")

	err := s.store.DeleteHoliday(r.Context(), projectID, holidayID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "holiday not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete holiday")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListProjectNotes(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	if _, err := s.store.GetProject(r.Context(), projectID); errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	notes, err := s.store.ListProjectNotes(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list notes")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"notes": notes})
}

func (s *Server) handleCreateProjectNote(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	if _, err := s.store.GetProject(r.Context(), projectID); errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	var in domain.ProjectNoteInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateProjectNoteInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	note, err := s.store.CreateProjectNote(r.Context(), projectID, in)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create note")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"note": note})
}

func (s *Server) handleUpdateProjectNote(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	noteID := chi.URLParam(r, "noteID")

	var in domain.ProjectNoteInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateProjectNoteInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	note, err := s.store.UpdateProjectNote(r.Context(), projectID, noteID, in)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "note not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update note")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"note": note})
}

func (s *Server) handleDeleteProjectNote(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	noteID := chi.URLParam(r, "noteID")

	err := s.store.DeleteProjectNote(r.Context(), projectID, noteID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "note not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete note")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleProjectDailyReport(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	if dateStr == "" {
		dateStr = time.Now().Format(domain.DateLayout)
	}

	project, err := s.store.GetProject(r.Context(), projectID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch project")
		return
	}

	tasks, err := s.store.ListTasksByProject(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch tasks")
		return
	}
	notes, err := s.store.ListProjectNotes(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch notes")
		return
	}

	report, err := domain.BuildDailyReport(dateStr, project.Name, []domain.ProjectReportInput{
		{Project: project, Tasks: tasks, Notes: notes},
	})
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"report": report})
}

func (s *Server) handleGlobalDailyReport(w http.ResponseWriter, r *http.Request) {
	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	if dateStr == "" {
		dateStr = time.Now().Format(domain.DateLayout)
	}

	projects, err := s.store.ListProjects(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list projects")
		return
	}

	inputs := make([]domain.ProjectReportInput, 0, len(projects))
	for _, p := range projects {
		tasks, err := s.store.ListTasksByProject(r.Context(), p.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to fetch tasks")
			return
		}
		notes, err := s.store.ListProjectNotes(r.Context(), p.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to fetch notes")
			return
		}
		inputs = append(inputs, domain.ProjectReportInput{
			Project: p,
			Tasks:   tasks,
			Notes:   notes,
		})
	}

	report, err := domain.BuildDailyReport(dateStr, "All Projects", inputs)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"report": report})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
