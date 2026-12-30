package domain

import (
	"fmt"
	"sort"
	"strings"
	"time"
)

type DailyReportItem struct {
	ProjectID    string `json:"project_id"`
	ProjectName  string `json:"project_name"`
	ParentTitle  string `json:"parent_title,omitempty"`
	Title        string `json:"title"`
	AssigneeName string `json:"assignee_name,omitempty"`
	Progress     int    `json:"progress"`
	Duration     string `json:"duration"`
	StartDate    string `json:"start_date"`
	EndDate      string `json:"end_date"`
	IsDone       bool   `json:"is_done"`
}

type DailyReportNote struct {
	ProjectID   string  `json:"project_id"`
	ProjectName string  `json:"project_name"`
	Tag         NoteTag `json:"tag"`
	Title       string  `json:"title"`
	Body        string  `json:"body,omitempty"`
	IsResolved  bool    `json:"is_resolved"`
}

type DailyReport struct {
	Date       string            `json:"date"`
	ScopeName  string            `json:"scope_name"`
	Completed  []DailyReportItem `json:"completed"`
	InProgress []DailyReportItem `json:"in_progress"`
	Adhoc      []DailyReportNote `json:"adhoc"`
	PlainText  string            `json:"plain_text"`
}

type ProjectReportInput struct {
	Project Project
	Tasks   []Task
	Notes   []ProjectNote
}

func formatDurationShort(val float64, unit EstimateUnit) string {
	if val == float64(int64(val)) {
		if unit == EstimateHours {
			return fmt.Sprintf("%dh", int64(val))
		}
		return fmt.Sprintf("%dd", int64(val))
	}
	if unit == EstimateHours {
		return fmt.Sprintf("%.1fh", val)
	}
	return fmt.Sprintf("%.1fd", val)
}

func isDateInRangeOrUpdated(dateStr, startStr, endStr string, updatedAt time.Time) bool {
	if !updatedAt.IsZero() && updatedAt.Format(DateLayout) == dateStr {
		return true
	}
	if startStr != "" && endStr != "" {
		return startStr <= dateStr && dateStr <= endStr
	}
	return false
}

// BuildDailyReport compiles completed items, in-progress/scheduled items, and ad-hoc notes
// for the given YYYY-MM-DD date across one or more projects. Optional assigneeID filters items to one member.
func BuildDailyReport(dateStr, scopeName string, inputs []ProjectReportInput, assigneeID ...string) (DailyReport, error) {
	if _, err := time.Parse(DateLayout, dateStr); err != nil {
		return DailyReport{}, ErrInvalidDateFormat
	}

	filterUserID := ""
	if len(assigneeID) > 0 {
		filterUserID = strings.TrimSpace(assigneeID[0])
	}

	matchesAssignee := func(id *string) bool {
		if filterUserID == "" {
			return true
		}
		return id != nil && *id == filterUserID
	}

	sorted := make([]ProjectReportInput, len(inputs))
	copy(sorted, inputs)
	sort.Slice(sorted, func(i, j int) bool {
		return strings.ToLower(sorted[i].Project.Name) < strings.ToLower(sorted[j].Project.Name)
	})

	report := DailyReport{
		Date:       dateStr,
		ScopeName:  scopeName,
		Completed:  make([]DailyReportItem, 0),
		InProgress: make([]DailyReportItem, 0),
		Adhoc:      make([]DailyReportNote, 0),
	}

	for _, inp := range sorted {
		p := inp.Project
		for _, t := range inp.Tasks {
			if len(t.SubTasks) > 0 {
				for _, st := range t.SubTasks {
					effectiveAssignee := st.AssigneeID
					effectiveName := st.AssigneeName
					if effectiveAssignee == nil {
						effectiveAssignee = t.AssigneeID
						effectiveName = t.AssigneeName
					}
					if !matchesAssignee(effectiveAssignee) {
						continue
					}
					stStart := st.StartDate
					stEnd := st.EndDate
					if stStart == "" {
						stStart = t.StartDate
					}
					if stEnd == "" {
						stEnd = t.EndDate
					}
					if !isDateInRangeOrUpdated(dateStr, stStart, stEnd, st.UpdatedAt) {
						continue
					}
					done := st.IsDone || st.Progress >= 100
					prog := st.Progress
					if done {
						prog = 100
					}
					item := DailyReportItem{
						ProjectID:    p.ID,
						ProjectName:  p.Name,
						ParentTitle:  t.Title,
						Title:        st.Title,
						AssigneeName: effectiveName,
						Progress:     prog,
						Duration:     formatDurationShort(st.EstimateValue, st.EstimateUnit),
						StartDate:    stStart,
						EndDate:      stEnd,
						IsDone:       done,
					}
					if done {
						report.Completed = append(report.Completed, item)
					} else {
						report.InProgress = append(report.InProgress, item)
					}
				}
			} else {
				if !matchesAssignee(t.AssigneeID) {
					continue
				}
				if !isDateInRangeOrUpdated(dateStr, t.StartDate, t.EndDate, t.UpdatedAt) {
					continue
				}
				done := t.Status == StatusDone || t.Progress >= 100
				prog := t.Progress
				if done {
					prog = 100
				}
				item := DailyReportItem{
					ProjectID:    p.ID,
					ProjectName:  p.Name,
					Title:        t.Title,
					AssigneeName: t.AssigneeName,
					Progress:     prog,
					Duration:     formatDurationShort(t.EstimateValue, t.EstimateUnit),
					StartDate:    t.StartDate,
					EndDate:      t.EndDate,
					IsDone:       done,
				}
				if done {
					report.Completed = append(report.Completed, item)
				} else {
					report.InProgress = append(report.InProgress, item)
				}
			}
		}

		for _, n := range inp.Notes {
			createdToday := !n.CreatedAt.IsZero() && n.CreatedAt.Format(DateLayout) == dateStr
			updatedToday := !n.UpdatedAt.IsZero() && n.UpdatedAt.Format(DateLayout) == dateStr
			if !n.IsResolved || createdToday || updatedToday {
				report.Adhoc = append(report.Adhoc, DailyReportNote{
					ProjectID:   p.ID,
					ProjectName: p.Name,
					Tag:         n.Tag,
					Title:       n.Title,
					Body:        n.Body,
					IsResolved:  n.IsResolved,
				})
			}
		}
	}

	report.PlainText = FormatDailyReportText(report, len(sorted) > 1)
	return report, nil
}

func FormatDailyReportText(r DailyReport, includeProjectPrefix bool) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Daily Report — %s (%s)\n", r.ScopeName, r.Date)

	writeItem := func(it DailyReportItem) {
		prefix := ""
		if includeProjectPrefix {
			prefix = "[" + it.ProjectName + "] "
		}
		if it.ParentTitle != "" {
			fmt.Fprintf(&b, "- %s%s > %s (%d%%, %s)\n", prefix, it.ParentTitle, it.Title, it.Progress, it.Duration)
		} else {
			fmt.Fprintf(&b, "- %s%s (%d%%, %s)\n", prefix, it.Title, it.Progress, it.Duration)
		}
	}

	b.WriteString("\n[Completed]\n")
	if len(r.Completed) == 0 {
		b.WriteString("- (none)\n")
	} else {
		for _, it := range r.Completed {
			writeItem(it)
		}
	}

	b.WriteString("\n[In Progress / Scheduled]\n")
	if len(r.InProgress) == 0 {
		b.WriteString("- (none)\n")
	} else {
		for _, it := range r.InProgress {
			writeItem(it)
		}
	}

	b.WriteString("\n[Ad-hoc & Notes]\n")
	if len(r.Adhoc) == 0 {
		b.WriteString("- (none)\n")
	} else {
		for _, n := range r.Adhoc {
			status := "Open"
			if n.IsResolved {
				status = "Resolved"
			}
			prefix := ""
			if includeProjectPrefix {
				prefix = "[" + n.ProjectName + "] "
			}
			fmt.Fprintf(&b, "- %s[%s] %s (%s)\n", prefix, strings.ToUpper(string(n.Tag)), n.Title, status)
		}
	}

	return strings.TrimSpace(b.String())
}
