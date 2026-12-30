package domain

import (
	"errors"
	"math"
	"strings"
	"time"
)

const (
	DateLayout      = "2006-01-02"
	HoursPerWorkDay = 8.0
)

var (
	ErrEmptyName         = errors.New("name is required")
	ErrEmptyTitle        = errors.New("title is required")
	ErrInvalidEmail      = errors.New("valid email is required")
	ErrWeakPassword      = errors.New("password must be at least 6 characters")
	ErrInvalidEstimate   = errors.New("estimate value must be greater than 0")
	ErrInvalidUnit       = errors.New("estimate unit must be 'hours' or 'days'")
	ErrInvalidDateFormat = errors.New("date must use YYYY-MM-DD format")
	ErrInvalidDateRange  = errors.New("end_date cannot be earlier than start_date")
	ErrInvalidStatus     = errors.New("status must be a valid column key")
	ErrInvalidProgress   = errors.New("progress must be between 0 and 100")
	ErrInvalidNoteTag    = errors.New("tag must be 'adhoc', 'fix', 'note', or 'blocker'")
	ErrEmptyBody         = errors.New("comment body is required")
	ErrInvalidFlowchart  = errors.New("invalid flowchart node or edge")
)

func ValidateProjectInput(in ProjectInput) error {
	if strings.TrimSpace(in.Name) == "" {
		return ErrEmptyName
	}
	return nil
}

func ValidateLoginInput(email, password string) error {
	e := strings.TrimSpace(email)
	if e == "" || !strings.Contains(e, "@") || strings.HasPrefix(e, "@") || strings.HasSuffix(e, "@") {
		return ErrInvalidEmail
	}
	if len(password) < 6 {
		return ErrWeakPassword
	}
	return nil
}

func ValidateTaskInput(in TaskInput) error {
	if strings.TrimSpace(in.Title) == "" {
		return ErrEmptyTitle
	}
	if in.EstimateValue <= 0 || math.IsNaN(in.EstimateValue) || math.IsInf(in.EstimateValue, 0) {
		return ErrInvalidEstimate
	}
	if in.EstimateUnit != EstimateHours && in.EstimateUnit != EstimateDays {
		return ErrInvalidUnit
	}

	start, err := time.Parse(DateLayout, in.StartDate)
	if err != nil {
		return ErrInvalidDateFormat
	}
	end, err := time.Parse(DateLayout, in.EndDate)
	if err != nil {
		return ErrInvalidDateFormat
	}
	if end.Before(start) {
		return ErrInvalidDateRange
	}

	status := strings.TrimSpace(string(in.Status))
	if status == "" {
		status = string(StatusTodo)
	}
	if !isValidColumnKey(status) {
		return ErrInvalidStatus
	}
	if in.Progress != nil && (*in.Progress < 0 || *in.Progress > 100) {
		return ErrInvalidProgress
	}

	return nil
}

func isValidColumnKey(s string) bool {
	if len(s) == 0 || len(s) > 40 {
		return false
	}
	for _, r := range s {
		if !((r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '_' || r == '-') {
			return false
		}
	}
	return true
}

func SlugifyColumnKey(name string) string {
	s := strings.ToLower(strings.TrimSpace(name))
	var b strings.Builder
	prevUnderscore := false
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			prevUnderscore = false
		} else if !prevUnderscore && b.Len() > 0 {
			b.WriteRune('_')
			prevUnderscore = true
		}
		if b.Len() >= 32 {
			break
		}
	}
	out := strings.Trim(b.String(), "_")
	if out == "" {
		return "col"
	}
	return out
}

func ValidateKanbanColumnInput(in KanbanColumnInput) error {
	if strings.TrimSpace(in.Name) == "" {
		return ErrEmptyName
	}
	return nil
}

func ValidateCommentInput(in TaskCommentInput) error {
	if strings.TrimSpace(in.Body) == "" {
		return ErrEmptyBody
	}
	return nil
}

func ValidateFlowchart(fc Flowchart) error {
	nodeIDs := make(map[string]bool, len(fc.Nodes))
	for _, n := range fc.Nodes {
		if strings.TrimSpace(n.ID) == "" || strings.TrimSpace(n.Label) == "" {
			return ErrInvalidFlowchart
		}
		if !isValidColumnKey(string(n.NodeType)) {
			return ErrInvalidFlowchart
		}
		nodeIDs[n.ID] = true
	}
	for _, e := range fc.Edges {
		if strings.TrimSpace(e.ID) == "" || !nodeIDs[e.SourceNodeID] || !nodeIDs[e.TargetNodeID] {
			return ErrInvalidFlowchart
		}
		if e.EdgeType != "" && e.EdgeType != "smoothstep" && e.EdgeType != "straight" && e.EdgeType != "default" {
			return ErrInvalidFlowchart
		}
		if e.LineStyle != "" && e.LineStyle != "solid" && e.LineStyle != "dashed" && e.LineStyle != "dotted" {
			return ErrInvalidFlowchart
		}
		if e.ArrowType != "" && e.ArrowType != "end" && e.ArrowType != "both" && e.ArrowType != "none" {
			return ErrInvalidFlowchart
		}
	}
	return nil
}

func NormalizeEstimateToHours(value float64, unit EstimateUnit) float64 {
	if unit == EstimateDays {
		return value * HoursPerWorkDay
	}
	return value
}

func BuildTimelineSummary(tasks []Task) TimelineSummary {
	if len(tasks) == 0 {
		return TimelineSummary{}
	}

	var minStart, maxEnd time.Time
	hasValidDates := false
	doneCount := 0
	totalHours := 0.0

	for _, t := range tasks {
		if t.Status == StatusDone {
			doneCount++
		}
		totalHours += NormalizeEstimateToHours(t.EstimateValue, t.EstimateUnit)

		s, errS := time.Parse(DateLayout, t.StartDate)
		e, errE := time.Parse(DateLayout, t.EndDate)
		if errS != nil || errE != nil {
			continue
		}
		if !hasValidDates {
			minStart = s
			maxEnd = e
			hasValidDates = true
		} else {
			if s.Before(minStart) {
				minStart = s
			}
			if e.After(maxEnd) {
				maxEnd = e
			}
		}
	}

	summary := TimelineSummary{
		TotalTasks:    len(tasks),
		DoneTasks:     doneCount,
		TotalEstHours: math.Round(totalHours*100) / 100,
		TotalEstDays:  math.Round((totalHours/HoursPerWorkDay)*100) / 100,
	}

	if hasValidDates {
		summary.StartDate = minStart.Format(DateLayout)
		summary.EndDate = maxEnd.Format(DateLayout)
		summary.TotalSpanDays = int(maxEnd.Sub(minStart).Hours()/24) + 1
	}

	return summary
}

func ValidateSubTaskInput(in SubTaskInput) error {
	if strings.TrimSpace(in.Title) == "" {
		return ErrEmptyTitle
	}
	if in.EstimateValue != 0 && (in.EstimateValue < 0 || math.IsNaN(in.EstimateValue) || math.IsInf(in.EstimateValue, 0)) {
		return ErrInvalidEstimate
	}
	if in.EstimateUnit != "" && in.EstimateUnit != EstimateHours && in.EstimateUnit != EstimateDays {
		return ErrInvalidUnit
	}
	if in.Progress != nil && (*in.Progress < 0 || *in.Progress > 100) {
		return ErrInvalidProgress
	}
	if in.StartDate != "" {
		s, err := time.Parse(DateLayout, in.StartDate)
		if err != nil {
			return ErrInvalidDateFormat
		}
		if in.EndDate != "" {
			e, err := time.Parse(DateLayout, in.EndDate)
			if err != nil {
				return ErrInvalidDateFormat
			}
			if e.Before(s) {
				return ErrInvalidDateRange
			}
		}
	} else if in.EndDate != "" {
		if _, err := time.Parse(DateLayout, in.EndDate); err != nil {
			return ErrInvalidDateFormat
		}
	}
	return nil
}

func ValidateHolidayInput(in HolidayInput) error {
	if strings.TrimSpace(in.Name) == "" {
		return ErrEmptyName
	}
	if _, err := time.Parse(DateLayout, in.Date); err != nil {
		return ErrInvalidDateFormat
	}
	return nil
}

func ValidateProjectNoteInput(in ProjectNoteInput) error {
	if strings.TrimSpace(in.Title) == "" {
		return ErrEmptyTitle
	}
	tag := in.Tag
	if tag == "" {
		tag = NoteTagAdhoc
	}
	switch tag {
	case NoteTagAdhoc, NoteTagFix, NoteTagNote, NoteTagBlocker:
		return nil
	default:
		return ErrInvalidNoteTag
	}
}

func CalculateSubTaskProgress(subtasks []SubTask) SubTaskProgress {
	total := len(subtasks)
	if total == 0 {
		return SubTaskProgress{}
	}
	done := 0
	for _, st := range subtasks {
		if st.IsDone {
			done++
		}
	}
	percent := int(math.Round(float64(done) * 100 / float64(total)))
	return SubTaskProgress{
		Total:   total,
		Done:    done,
		Percent: percent,
	}
}
