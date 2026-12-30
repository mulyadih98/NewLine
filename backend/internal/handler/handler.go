package handler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/mulyadih98/NewLine/backend/internal/auth"
	"github.com/mulyadih98/NewLine/backend/internal/domain"
	"github.com/mulyadih98/NewLine/backend/internal/export"
	"github.com/mulyadih98/NewLine/backend/internal/repository"
)

type ctxKey string

const (
	claimsContextKey     ctxKey = "auth_claims"
	memberRoleContextKey ctxKey = "member_role"
)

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
			r.Get("/report/daily", s.handleGlobalDailyReport)
			r.Get("/timesheet.xlsx", s.handleGlobalTimesheetXLSX)

			r.Get("/projects", s.handleListProjects)
			r.Post("/projects", s.handleCreateProject)

			r.Route("/projects/{projectID}", func(r chi.Router) {
				r.Use(s.projectMemberMiddleware)

				r.Get("/", s.handleGetProject)
				r.Put("/", s.handleUpdateProject)
				r.Delete("/", s.handleDeleteProject)

				r.Get("/members", s.handleListProjectMembers)
				r.Post("/members", s.handleAddProjectMember)
				r.Delete("/members/{userID}", s.handleRemoveProjectMember)

				r.Get("/columns", s.handleListKanbanColumns)
				r.Post("/columns", s.handleCreateKanbanColumn)
				r.Put("/columns/{columnID}", s.handleUpdateKanbanColumn)
				r.Delete("/columns/{columnID}", s.handleDeleteKanbanColumn)

				r.Get("/tasks", s.handleListTasks)
				r.Post("/tasks", s.handleCreateTask)
				r.Put("/tasks/{taskID}", s.handleUpdateTask)
				r.Delete("/tasks/{taskID}", s.handleDeleteTask)

				r.Get("/tasks/{taskID}/subtasks", s.handleListSubTasks)
				r.Post("/tasks/{taskID}/subtasks", s.handleCreateSubTask)
				r.Put("/tasks/{taskID}/subtasks/{subtaskID}", s.handleUpdateSubTask)
				r.Delete("/tasks/{taskID}/subtasks/{subtaskID}", s.handleDeleteSubTask)

				r.Get("/tasks/{taskID}/comments", s.handleListTaskComments)
				r.Post("/tasks/{taskID}/comments", s.handleCreateTaskComment)

				r.Get("/activities", s.handleListProjectActivities)

				r.Get("/holidays", s.handleListHolidays)
				r.Post("/holidays", s.handleCreateHoliday)
				r.Delete("/holidays/{holidayID}", s.handleDeleteHoliday)

				r.Get("/notes", s.handleListProjectNotes)
				r.Post("/notes", s.handleCreateProjectNote)
				r.Put("/notes/{noteID}", s.handleUpdateProjectNote)
				r.Delete("/notes/{noteID}", s.handleDeleteProjectNote)

				r.Get("/report", s.handleProjectDailyReport)
				r.Get("/timesheet.xlsx", s.handleProjectTimesheetXLSX)

				r.Get("/flowchart", s.handleGetFlowchart)
				r.Put("/flowchart", s.handleSaveFlowchart)
			})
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

func (s *Server) projectMemberMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims := getClaims(r.Context())
		projectID := chi.URLParam(r, "projectID")
		isMember, role, err := s.store.IsProjectMember(r.Context(), projectID, claims.UserID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to verify project membership")
			return
		}
		if !isMember {
			writeError(w, http.StatusForbidden, "you do not have access to this project")
			return
		}
		ctx := context.WithValue(r.Context(), memberRoleContextKey, role)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func getClaims(ctx context.Context) *auth.Claims {
	claims, _ := ctx.Value(claimsContextKey).(*auth.Claims)
	return claims
}

func getMemberRole(ctx context.Context) domain.MemberRole {
	role, _ := ctx.Value(memberRoleContextKey).(domain.MemberRole)
	return role
}

func (s *Server) logActivity(ctx context.Context, projectID, action, targetTitle, detail string) {
	claims := getClaims(ctx)
	userID := ""
	if claims != nil {
		userID = claims.UserID
	}
	_ = s.store.AddProjectActivity(ctx, projectID, userID, action, targetTitle, detail)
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
	claims := getClaims(r.Context())
	projects, err := s.store.ListProjectsForUser(r.Context(), claims.UserID)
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
	s.logActivity(r.Context(), project.ID, "project_created", project.Name, "")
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
	members, err := s.store.ListProjectMembers(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch members")
		return
	}
	columns, err := s.store.ListKanbanColumns(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch kanban columns")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"project":  project,
		"role":     getMemberRole(r.Context()),
		"tasks":    tasks,
		"holidays": holidays,
		"notes":    notes,
		"members":  members,
		"columns":  columns,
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
	if getMemberRole(r.Context()) != domain.RoleOwner {
		writeError(w, http.StatusForbidden, "only project owner can delete this project")
		return
	}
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

func (s *Server) handleListProjectMembers(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	members, err := s.store.ListProjectMembers(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list members")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"members": members})
}

func (s *Server) handleAddProjectMember(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if strings.TrimSpace(body.Email) == "" {
		writeError(w, http.StatusBadRequest, "email is required")
		return
	}

	member, err := s.store.AddProjectMemberByEmail(r.Context(), projectID, body.Email)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "no registered user found with that email")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to add member")
		return
	}
	s.logActivity(r.Context(), projectID, "member_added", member.Name, member.Email)
	writeJSON(w, http.StatusCreated, map[string]any{"member": member})
}

func (s *Server) handleRemoveProjectMember(w http.ResponseWriter, r *http.Request) {
	if getMemberRole(r.Context()) != domain.RoleOwner {
		writeError(w, http.StatusForbidden, "only project owner can remove members")
		return
	}
	projectID := chi.URLParam(r, "projectID")
	userID := chi.URLParam(r, "userID")

	err := s.store.RemoveProjectMember(r.Context(), projectID, userID)
	if errors.Is(err, repository.ErrCannotRemoveOwner) {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "member not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to remove member")
		return
	}
	s.logActivity(r.Context(), projectID, "member_removed", userID, "")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListKanbanColumns(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	columns, err := s.store.ListKanbanColumns(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list kanban columns")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"columns": columns})
}

func (s *Server) handleCreateKanbanColumn(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	var in domain.KanbanColumnInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateKanbanColumnInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	col, err := s.store.CreateKanbanColumn(r.Context(), projectID, in)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create column")
		return
	}
	s.logActivity(r.Context(), projectID, "column_created", col.Name, col.ColumnKey)
	writeJSON(w, http.StatusCreated, map[string]any{"column": col})
}

func (s *Server) handleUpdateKanbanColumn(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	columnID := chi.URLParam(r, "columnID")
	var in domain.KanbanColumnInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateKanbanColumnInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	col, err := s.store.UpdateKanbanColumn(r.Context(), projectID, columnID, in)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "column not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update column")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"column": col})
}

func (s *Server) handleDeleteKanbanColumn(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	columnID := chi.URLParam(r, "columnID")

	err := s.store.DeleteKanbanColumn(r.Context(), projectID, columnID)
	if errors.Is(err, repository.ErrLastKanbanColumn) {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "column not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete column")
		return
	}
	s.logActivity(r.Context(), projectID, "column_deleted", columnID, "")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListTasks(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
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
	s.logActivity(r.Context(), projectID, "task_created", task.Title, fmt.Sprintf("status=%s", task.Status))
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
	s.logActivity(r.Context(), projectID, "task_updated", task.Title, fmt.Sprintf("status=%s, progress=%d%%", task.Status, task.Progress))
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
	s.logActivity(r.Context(), projectID, "task_deleted", taskID, "")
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
	s.logActivity(r.Context(), projectID, "subtask_created", subtask.Title, "")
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
	s.logActivity(r.Context(), projectID, "subtask_updated", subtask.Title, fmt.Sprintf("progress=%d%%", subtask.Progress))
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

func (s *Server) handleListTaskComments(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")

	comments, err := s.store.ListTaskComments(r.Context(), projectID, taskID)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list comments")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"comments": comments})
}

func (s *Server) handleCreateTaskComment(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	taskID := chi.URLParam(r, "taskID")

	var in domain.TaskCommentInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateCommentInput(in); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	claims := getClaims(r.Context())
	comment, err := s.store.CreateTaskComment(r.Context(), projectID, taskID, claims.UserID, in.Body)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create comment")
		return
	}
	s.logActivity(r.Context(), projectID, "comment_added", "Task comment", comment.Body)
	writeJSON(w, http.StatusCreated, map[string]any{"comment": comment})
}

func (s *Server) handleListProjectActivities(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	activities, err := s.store.ListProjectActivities(r.Context(), projectID, 50)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list activities")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"activities": activities})
}

func (s *Server) handleListHolidays(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	holidays, err := s.store.ListHolidays(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list holidays")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"holidays": holidays})
}

func (s *Server) handleCreateHoliday(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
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
	notes, err := s.store.ListProjectNotes(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list notes")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"notes": notes})
}

func (s *Server) handleCreateProjectNote(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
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
	s.logActivity(r.Context(), projectID, "note_created", note.Title, string(note.Tag))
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
	if note.IsResolved {
		s.logActivity(r.Context(), projectID, "note_resolved", note.Title, string(note.Tag))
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
	assigneeID := strings.TrimSpace(r.URL.Query().Get("assignee_id"))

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
	members, err := s.store.ListProjectMembers(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch members")
		return
	}

	scopeName := project.Name
	if assigneeID != "" {
		for _, m := range members {
			if m.UserID == assigneeID {
				scopeName = fmt.Sprintf("%s (%s)", project.Name, m.Name)
				break
			}
		}
	}

	report, err := domain.BuildDailyReport(dateStr, scopeName, []domain.ProjectReportInput{
		{Project: project, Tasks: tasks, Notes: notes},
	}, assigneeID)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"report":  report,
		"members": members,
	})
}

func (s *Server) handleGlobalDailyReport(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	if dateStr == "" {
		dateStr = time.Now().Format(domain.DateLayout)
	}
	assigneeID := strings.TrimSpace(r.URL.Query().Get("assignee_id"))

	projects, err := s.store.ListProjectsForUser(r.Context(), claims.UserID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list projects")
		return
	}

	inputs := make([]domain.ProjectReportInput, 0, len(projects))
	memberMap := make(map[string]domain.ProjectMember)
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
		members, err := s.store.ListProjectMembers(r.Context(), p.ID)
		if err == nil {
			for _, m := range members {
				memberMap[m.UserID] = m
			}
		}
		inputs = append(inputs, domain.ProjectReportInput{
			Project: p,
			Tasks:   tasks,
			Notes:   notes,
		})
	}

	allMembers := make([]domain.ProjectMember, 0, len(memberMap))
	scopeName := "All Projects"
	for _, m := range memberMap {
		allMembers = append(allMembers, m)
		if assigneeID != "" && m.UserID == assigneeID {
			scopeName = fmt.Sprintf("All Projects (%s)", m.Name)
		}
	}

	report, err := domain.BuildDailyReport(dateStr, scopeName, inputs, assigneeID)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"report":  report,
		"members": allMembers,
	})
}

func defaultMonthRange(fromStr, toStr string) (string, string) {
	now := time.Now()
	if strings.TrimSpace(fromStr) == "" {
		first := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		fromStr = first.Format(domain.DateLayout)
	}
	if strings.TrimSpace(toStr) == "" {
		last := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, time.UTC)
		toStr = last.Format(domain.DateLayout)
	}
	return strings.TrimSpace(fromStr), strings.TrimSpace(toStr)
}

func (s *Server) handleProjectTimesheetXLSX(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	fromStr, toStr := defaultMonthRange(r.URL.Query().Get("from"), r.URL.Query().Get("to"))
	assigneeID := strings.TrimSpace(r.URL.Query().Get("assignee_id"))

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

	scopeName := project.Name
	if assigneeID != "" {
		if members, err := s.store.ListProjectMembers(r.Context(), projectID); err == nil {
			for _, m := range members {
				if m.UserID == assigneeID {
					scopeName = fmt.Sprintf("%s (%s)", project.Name, m.Name)
					break
				}
			}
		}
	}

	ts, err := domain.BuildDailyTimesheet(fromStr, toStr, scopeName, []domain.ProjectTimesheetInput{
		{Project: project, Tasks: tasks, Holidays: holidays},
	}, assigneeID)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	data, err := export.RenderTimesheetXLSX(ts)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate xlsx")
		return
	}

	filename := fmt.Sprintf("timesheet-%s-%s-to-%s.xlsx", domain.SlugifyColumnKey(project.Name), fromStr, toStr)
	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleGlobalTimesheetXLSX(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	fromStr, toStr := defaultMonthRange(r.URL.Query().Get("from"), r.URL.Query().Get("to"))
	assigneeID := strings.TrimSpace(r.URL.Query().Get("assignee_id"))

	projects, err := s.store.ListProjectsForUser(r.Context(), claims.UserID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list projects")
		return
	}

	inputs := make([]domain.ProjectTimesheetInput, 0, len(projects))
	scopeName := "All Projects"
	for _, p := range projects {
		tasks, err := s.store.ListTasksByProject(r.Context(), p.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to fetch tasks")
			return
		}
		holidays, err := s.store.ListHolidays(r.Context(), p.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to fetch holidays")
			return
		}
		if assigneeID != "" && scopeName == "All Projects" {
			if members, err := s.store.ListProjectMembers(r.Context(), p.ID); err == nil {
				for _, m := range members {
					if m.UserID == assigneeID {
						scopeName = fmt.Sprintf("All Projects (%s)", m.Name)
						break
					}
				}
			}
		}
		inputs = append(inputs, domain.ProjectTimesheetInput{
			Project:  p,
			Tasks:    tasks,
			Holidays: holidays,
		})
	}

	ts, err := domain.BuildDailyTimesheet(fromStr, toStr, scopeName, inputs, assigneeID)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	data, err := export.RenderTimesheetXLSX(ts)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate xlsx")
		return
	}

	filename := fmt.Sprintf("timesheet-all-projects-%s-to-%s.xlsx", fromStr, toStr)
	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func enrichFlowchartWithTasks(fc domain.Flowchart, tasks []domain.Task) domain.Flowchart {
	taskMap := make(map[string]domain.Task, len(tasks))
	for _, t := range tasks {
		taskMap[t.ID] = t
	}
	for i := range fc.Nodes {
		n := &fc.Nodes[i]
		if n.TaskID == nil || *n.TaskID == "" {
			continue
		}
		if t, ok := taskMap[*n.TaskID]; ok {
			prog := t.Progress
			n.TaskStatus = string(t.Status)
			n.TaskProgress = &prog
			n.TaskAssigneeName = t.AssigneeName
			unit := "d"
			if t.EstimateUnit == domain.EstimateHours {
				unit = "h"
			}
			if t.EstimateValue == float64(int64(t.EstimateValue)) {
				n.TaskDuration = fmt.Sprintf("%d%s", int64(t.EstimateValue), unit)
			} else {
				n.TaskDuration = fmt.Sprintf("%.1f%s", t.EstimateValue, unit)
			}
		}
	}
	return fc
}

func (s *Server) handleGetFlowchart(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	fc, err := s.store.GetFlowchart(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load flowchart")
		return
	}
	tasks, err := s.store.ListTasksByProject(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch tasks")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"flowchart": enrichFlowchartWithTasks(fc, tasks),
	})
}

func (s *Server) handleSaveFlowchart(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectID")
	var fc domain.Flowchart
	if err := json.NewDecoder(r.Body).Decode(&fc); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	if err := domain.ValidateFlowchart(fc); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := s.store.SaveFlowchart(r.Context(), projectID, fc); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save flowchart")
		return
	}
	s.logActivity(r.Context(), projectID, "flowchart_saved", "Project Flowchart", fmt.Sprintf("%d nodes, %d edges", len(fc.Nodes), len(fc.Edges)))

	tasks, _ := s.store.ListTasksByProject(r.Context(), projectID)
	writeJSON(w, http.StatusOK, map[string]any{
		"flowchart": enrichFlowchartWithTasks(fc, tasks),
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
