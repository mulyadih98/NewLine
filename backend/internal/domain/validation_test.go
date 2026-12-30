package domain

import (
	"errors"
	"testing"
)

func TestValidateProjectInput(t *testing.T) {
	if err := ValidateProjectInput(ProjectInput{Name: "NewLine Core"}); err != nil {
		t.Fatalf("expected valid project, got error: %v", err)
	}
	if err := ValidateProjectInput(ProjectInput{Name: "   "}); !errors.Is(err, ErrEmptyName) {
		t.Fatalf("expected ErrEmptyName, got: %v", err)
	}
}

func TestValidateLoginInput(t *testing.T) {
	tests := []struct {
		name     string
		email    string
		password string
		wantErr  error
	}{
		{"valid", "team@newline.local", "secret123", nil},
		{"empty email", "", "secret123", ErrInvalidEmail},
		{"missing at", "team.newline.local", "secret123", ErrInvalidEmail},
		{"short password", "team@newline.local", "123", ErrWeakPassword},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			err := ValidateLoginInput(tc.email, tc.password)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("got %v, want %v", err, tc.wantErr)
			}
		})
	}
}

func TestValidateTaskInput(t *testing.T) {
	base := TaskInput{
		Title:         "Design timeline grid",
		Description:   "Create compact Classic Slate grid",
		EstimateValue: 4,
		EstimateUnit:  EstimateHours,
		StartDate:     "2026-01-05",
		EndDate:       "2026-01-07",
		Status:        StatusTodo,
	}

	tests := []struct {
		name    string
		mutate  func(*TaskInput)
		wantErr error
	}{
		{"valid range", func(in *TaskInput) {}, nil},
		{"same day valid", func(in *TaskInput) { in.EndDate = in.StartDate }, nil},
		{"days unit valid", func(in *TaskInput) { in.EstimateUnit = EstimateDays; in.EstimateValue = 2.5 }, nil},
		{"default empty status valid", func(in *TaskInput) { in.Status = "" }, nil},
		{"empty title", func(in *TaskInput) { in.Title = "  " }, ErrEmptyTitle},
		{"zero estimate", func(in *TaskInput) { in.EstimateValue = 0 }, ErrInvalidEstimate},
		{"negative estimate", func(in *TaskInput) { in.EstimateValue = -2 }, ErrInvalidEstimate},
		{"invalid unit", func(in *TaskInput) { in.EstimateUnit = "weeks" }, ErrInvalidUnit},
		{"bad start date", func(in *TaskInput) { in.StartDate = "05-01-2026" }, ErrInvalidDateFormat},
		{"bad end date", func(in *TaskInput) { in.EndDate = "not-a-date" }, ErrInvalidDateFormat},
		{"end before start", func(in *TaskInput) { in.EndDate = "2026-01-04" }, ErrInvalidDateRange},
		{"custom column status valid", func(in *TaskInput) { in.Status = "qa_review" }, nil},
		{"invalid status chars", func(in *TaskInput) { in.Status = "INVALID STATUS!" }, ErrInvalidStatus},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			in := base
			tc.mutate(&in)
			err := ValidateTaskInput(in)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("got %v, want %v", err, tc.wantErr)
			}
		})
	}
}

func TestBuildTimelineSummary(t *testing.T) {
	empty := BuildTimelineSummary(nil)
	if empty.TotalTasks != 0 || empty.TotalSpanDays != 0 {
		t.Fatalf("expected empty summary, got %+v", empty)
	}

	tasks := []Task{
		{
			Title:         "Setup DB",
			EstimateValue: 4,
			EstimateUnit:  EstimateHours,
			StartDate:     "2026-01-02",
			EndDate:       "2026-01-03",
			Status:        StatusDone,
		},
		{
			Title:         "Build API",
			EstimateValue: 2,
			EstimateUnit:  EstimateDays,
			StartDate:     "2026-01-04",
			EndDate:       "2026-01-06",
			Status:        StatusInProgress,
		},
	}

	got := BuildTimelineSummary(tasks)
	if got.StartDate != "2026-01-02" || got.EndDate != "2026-01-06" {
		t.Fatalf("unexpected date span: %s .. %s", got.StartDate, got.EndDate)
	}
	if got.TotalSpanDays != 5 {
		t.Fatalf("expected 5 span days, got %d", got.TotalSpanDays)
	}
	if got.TotalTasks != 2 || got.DoneTasks != 1 {
		t.Fatalf("unexpected task counts: total=%d done=%d", got.TotalTasks, got.DoneTasks)
	}
	if got.TotalEstHours != 20 {
		t.Fatalf("expected 20 total hours (4h + 2d*8h), got %v", got.TotalEstHours)
	}
}

func TestValidateSubTaskInput(t *testing.T) {
	if err := ValidateSubTaskInput(SubTaskInput{Title: "Write unit test"}); err != nil {
		t.Fatalf("expected valid subtask, got %v", err)
	}
	if err := ValidateSubTaskInput(SubTaskInput{Title: "   "}); !errors.Is(err, ErrEmptyTitle) {
		t.Fatalf("expected ErrEmptyTitle, got %v", err)
	}
}

func TestCalculateSubTaskProgress(t *testing.T) {
	empty := CalculateSubTaskProgress(nil)
	if empty.Total != 0 || empty.Done != 0 || empty.Percent != 0 {
		t.Fatalf("expected zero progress, got %+v", empty)
	}

	items := []SubTask{
		{Title: "A", IsDone: true},
		{Title: "B", IsDone: false},
		{Title: "C", IsDone: true},
	}
	got := CalculateSubTaskProgress(items)
	if got.Total != 3 || got.Done != 2 || got.Percent != 67 {
		t.Fatalf("expected 2/3 (67%%), got %+v", got)
	}
}

func TestValidateProjectNoteInput(t *testing.T) {
	if err := ValidateProjectNoteInput(ProjectNoteInput{Tag: NoteTagFix, Title: "fix - login"}); err != nil {
		t.Fatalf("expected valid note, got %v", err)
	}
	if err := ValidateProjectNoteInput(ProjectNoteInput{Title: "quick note"}); err != nil {
		t.Fatalf("expected default tag valid, got %v", err)
	}
	if err := ValidateProjectNoteInput(ProjectNoteInput{Tag: NoteTagFix, Title: "  "}); !errors.Is(err, ErrEmptyTitle) {
		t.Fatalf("expected ErrEmptyTitle, got %v", err)
	}
	if err := ValidateProjectNoteInput(ProjectNoteInput{Tag: "unknown", Title: "test"}); !errors.Is(err, ErrInvalidNoteTag) {
		t.Fatalf("expected ErrInvalidNoteTag, got %v", err)
	}
}

func TestValidateFlowchart(t *testing.T) {
	valid := Flowchart{
		Nodes: []FlowchartNode{
			{ID: "n1", NodeType: FlowNodeStart, Label: "Start", PosX: 0, PosY: 0},
			{ID: "n2", NodeType: FlowNodeDecision, Label: "Approved?", PosX: 200, PosY: 0},
		},
		Edges: []FlowchartEdge{
			{ID: "e1", SourceNodeID: "n1", TargetNodeID: "n2", Label: "Next", EdgeType: "smoothstep"},
		},
	}
	if err := ValidateFlowchart(valid); err != nil {
		t.Fatalf("expected valid flowchart, got %v", err)
	}

	badEdge := Flowchart{
		Nodes: valid.Nodes,
		Edges: []FlowchartEdge{{ID: "e2", SourceNodeID: "n1", TargetNodeID: "missing"}},
	}
	if err := ValidateFlowchart(badEdge); !errors.Is(err, ErrInvalidFlowchart) {
		t.Fatalf("expected ErrInvalidFlowchart for dangling edge, got %v", err)
	}
}
