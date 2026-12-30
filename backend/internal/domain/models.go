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
	AssigneeName  string       `json:"assignee_name,omitempty"`
	Title         string       `json:"title"`
	Description   string       `json:"description"`
	EstimateValue float64      `json:"estimate_value"`
	EstimateUnit  EstimateUnit `json:"estimate_unit"`
	StartDate     string       `json:"start_date"` // YYYY-MM-DD
	EndDate       string       `json:"end_date"`   // YYYY-MM-DD
	Status        TaskStatus   `json:"status"`
	Progress      int          `json:"progress"`
	SubTaskTotal  int          `json:"subtask_total"`
	SubTaskDone   int          `json:"subtask_done"`
	SubTasks      []SubTask    `json:"subtasks,omitempty"`
	CreatedAt     time.Time    `json:"created_at"`
	UpdatedAt     time.Time    `json:"updated_at"`
}

type SubTask struct {
	ID            string       `json:"id"`
	TaskID        string       `json:"task_id"`
	AssigneeID    *string      `json:"assignee_id,omitempty"`
	AssigneeName  string       `json:"assignee_name,omitempty"`
	Title         string       `json:"title"`
	IsDone        bool         `json:"is_done"`
	Progress      int          `json:"progress"`
	EstimateValue float64      `json:"estimate_value"`
	EstimateUnit  EstimateUnit `json:"estimate_unit"`
	StartDate     string       `json:"start_date,omitempty"`
	EndDate       string       `json:"end_date,omitempty"`
	SortOrder     int          `json:"sort_order"`
	CreatedAt     time.Time    `json:"created_at"`
	UpdatedAt     time.Time    `json:"updated_at"`
}

type SubTaskInput struct {
	Title         string       `json:"title"`
	IsDone        bool         `json:"is_done"`
	Progress      *int         `json:"progress,omitempty"`
	EstimateValue float64      `json:"estimate_value"`
	EstimateUnit  EstimateUnit `json:"estimate_unit"`
	StartDate     string       `json:"start_date"`
	EndDate       string       `json:"end_date"`
	SortOrder     int          `json:"sort_order"`
	AssigneeID    *string      `json:"assignee_id,omitempty"`
}

type Holiday struct {
	ID        string    `json:"id"`
	ProjectID string    `json:"project_id"`
	Date      string    `json:"date"` // YYYY-MM-DD
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

type HolidayInput struct {
	Date string `json:"date"` // YYYY-MM-DD
	Name string `json:"name"`
}

type NoteTag string

const (
	NoteTagAdhoc   NoteTag = "adhoc"
	NoteTagFix     NoteTag = "fix"
	NoteTagNote    NoteTag = "note"
	NoteTagBlocker NoteTag = "blocker"
)

type ProjectNote struct {
	ID         string    `json:"id"`
	ProjectID  string    `json:"project_id"`
	Tag        NoteTag   `json:"tag"`
	Title      string    `json:"title"`
	Body       string    `json:"body"`
	IsResolved bool      `json:"is_resolved"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

type ProjectNoteInput struct {
	Tag        NoteTag `json:"tag"`
	Title      string  `json:"title"`
	Body       string  `json:"body"`
	IsResolved bool    `json:"is_resolved"`
}

type MemberRole string

const (
	RoleOwner  MemberRole = "owner"
	RoleMember MemberRole = "member"
)

type ProjectMember struct {
	ProjectID string     `json:"project_id"`
	UserID    string     `json:"user_id"`
	Name      string     `json:"name"`
	Email     string     `json:"email"`
	Role      MemberRole `json:"role"`
	CreatedAt time.Time  `json:"created_at"`
}

type KanbanColumn struct {
	ID        string    `json:"id"`
	ProjectID string    `json:"project_id"`
	ColumnKey string    `json:"column_key"`
	Name      string    `json:"name"`
	SortOrder int       `json:"sort_order"`
	IsDone    bool      `json:"is_done"`
	CreatedAt time.Time `json:"created_at"`
}

type KanbanColumnInput struct {
	Name      string `json:"name"`
	SortOrder *int   `json:"sort_order,omitempty"`
	IsDone    bool   `json:"is_done"`
}

type TaskComment struct {
	ID        string    `json:"id"`
	TaskID    string    `json:"task_id"`
	UserID    string    `json:"user_id"`
	UserName  string    `json:"user_name"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"created_at"`
}

type TaskCommentInput struct {
	Body string `json:"body"`
}

type ProjectActivity struct {
	ID          string    `json:"id"`
	ProjectID   string    `json:"project_id"`
	UserID      *string   `json:"user_id,omitempty"`
	UserName    string    `json:"user_name"`
	Action      string    `json:"action"`
	TargetTitle string    `json:"target_title"`
	Detail      string    `json:"detail"`
	CreatedAt   time.Time `json:"created_at"`
}

type FlowNodeType string

const (
	FlowNodeStart       FlowNodeType = "start"
	FlowNodeEnd         FlowNodeType = "end"
	FlowNodeProcess     FlowNodeType = "process"
	FlowNodeDecision    FlowNodeType = "decision"
	FlowNodeIO          FlowNodeType = "io"
	FlowNodeDocument    FlowNodeType = "document"
	FlowNodeData        FlowNodeType = "data"
	FlowNodeSubprocess  FlowNodeType = "subprocess"
	FlowNodePreparation FlowNodeType = "preparation"
	FlowNodeDelay       FlowNodeType = "delay"
	FlowNodeActor       FlowNodeType = "actor"
	FlowNodeCloud       FlowNodeType = "cloud"
	FlowNodeTrigger     FlowNodeType = "trigger"
	FlowNodeNote        FlowNodeType = "note"
	FlowNodeTask        FlowNodeType = "task"
	FlowNodeGroup       FlowNodeType = "group"
)

type FlowchartNode struct {
	ID       string       `json:"id"`
	TaskID   *string      `json:"task_id,omitempty"`
	NodeType FlowNodeType `json:"node_type"`
	Label    string       `json:"label"`
	Info     string       `json:"info"`
	Color    string       `json:"color"`
	PosX     float64      `json:"pos_x"`
	PosY     float64      `json:"pos_y"`
	Width    float64      `json:"width"`
	Height   float64      `json:"height"`
	ZIndex   int          `json:"z_index"`
	// Enriched live task info (read-only)
	TaskStatus       string `json:"task_status,omitempty"`
	TaskProgress     *int   `json:"task_progress,omitempty"`
	TaskDuration     string `json:"task_duration,omitempty"`
	TaskAssigneeName string `json:"task_assignee_name,omitempty"`
}

type FlowchartEdge struct {
	ID           string `json:"id"`
	SourceNodeID string `json:"source_node_id"`
	TargetNodeID string `json:"target_node_id"`
	Label        string `json:"label"`
	EdgeType     string `json:"edge_type"`
	LineStyle    string `json:"line_style"`
	ArrowType    string `json:"arrow_type"`
	Color        string `json:"color"`
	Animated     bool   `json:"animated"`
}

type Flowchart struct {
	Nodes []FlowchartNode `json:"nodes"`
	Edges []FlowchartEdge `json:"edges"`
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
	Progress      *int         `json:"progress,omitempty"`
	AssigneeID    *string      `json:"assignee_id,omitempty"`
}

type TimelineSummary struct {
	StartDate      string  `json:"start_date"`
	EndDate        string  `json:"end_date"`
	TotalSpanDays  int     `json:"total_span_days"`
	TotalTasks     int     `json:"total_tasks"`
	DoneTasks      int     `json:"done_tasks"`
	TotalEstHours  float64 `json:"total_estimate_hours"`
	TotalEstDays   float64 `json:"total_estimate_days"`
}
