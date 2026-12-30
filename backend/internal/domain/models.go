package domain

import "time"

type EstimateUnit string

const (
	EstimateHours EstimateUnit = "hours"
	EstimateDays  EstimateUnit = "days"
)

type TaskStatus string

const (
	StatusTodo       TaskStatus = "todo"
	StatusInProgress TaskStatus = "in_progress"
	StatusDone       TaskStatus = "done"
)

type User struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type Project struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	OwnerID     string    `json:"owner_id"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type Task struct {
	ID            string       `json:"id"`
	ProjectID     string       `json:"project_id"`
	AssigneeID    *string      `json:"assignee_id,omitempty"`
	Title         string       `json:"title"`
	Description   string       `json:"description"`
	EstimateValue float64      `json:"estimate_value"`
	EstimateUnit  EstimateUnit `json:"estimate_unit"`
	StartDate     string       `json:"start_date"` // YYYY-MM-DD
	EndDate       string       `json:"end_date"`   // YYYY-MM-DD
	Status        TaskStatus   `json:"status"`
	SubTaskTotal  int          `json:"subtask_total"`
	SubTaskDone   int          `json:"subtask_done"`
	CreatedAt     time.Time    `json:"created_at"`
	UpdatedAt     time.Time    `json:"updated_at"`
}

type SubTask struct {
	ID        string    `json:"id"`
	TaskID    string    `json:"task_id"`
	Title     string    `json:"title"`
	IsDone    bool      `json:"is_done"`
	SortOrder int       `json:"sort_order"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type SubTaskInput struct {
	Title     string `json:"title"`
	IsDone    bool   `json:"is_done"`
	SortOrder int    `json:"sort_order"`
}

type SubTaskProgress struct {
	Total   int `json:"total"`
	Done    int `json:"done"`
	Percent int `json:"percent"`
}

type ProjectInput struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

type TaskInput struct {
	Title         string       `json:"title"`
	Description   string       `json:"description"`
	EstimateValue float64      `json:"estimate_value"`
	EstimateUnit  EstimateUnit `json:"estimate_unit"`
	StartDate     string       `json:"start_date"` // YYYY-MM-DD
	EndDate       string       `json:"end_date"`   // YYYY-MM-DD
	Status        TaskStatus   `json:"status"`
	AssigneeID    *string      `json:"assignee_id,omitempty"`
}

type TimelineSummary struct {
	StartDate      string  `json:"start_date"`
	EndDate        string  `json:"end_date"`
	TotalSpanDays  int     `json:"total_span_days"`
	TotalTasks     int     `json:"total_tasks"`
	DoneTasks      int     `json:"done_tasks"`
	TotalEstHours  float64 `json:"total_estimate_hours"`
}
