package domain

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
)

type TimesheetRow struct {
	Date      string  `json:"date"`
	Day       string  `json:"day"`
	Member    string  `json:"member"`
	Project   string  `json:"project"`
	TaskTitle string  `json:"task_title"`
	Hours     float64 `json:"hours"`
	Progress  int     `json:"progress"`
	Status    string  `json:"status"`
}

type Timesheet struct {
	From       string         `json:"from"`
	To         string         `json:"to"`
	ScopeName  string         `json:"scope_name"`
	Rows       []TimesheetRow `json:"rows"`
	TotalHours float64        `json:"total_hours"`
	TotalDays  float64        `json:"total_days"`
}

type ProjectTimesheetInput struct {
	Project  Project
	Tasks    []Task
	Holidays []Holiday
}

func collectWorkingDays(startStr, endStr string, holidays map[string]bool) []time.Time {
	s, errS := time.Parse(DateLayout, startStr)
	e, errE := time.Parse(DateLayout, endStr)
	if errS != nil || errE != nil || e.Before(s) {
		return nil
	}
	days := make([]time.Time, 0)
	for cur := s; !cur.After(e); cur = cur.AddDate(0, 0, 1) {
		if !IsNonWorkingDay(cur, holidays) {
			days = append(days, cur)
		}
	}
	return days
}

// BuildDailyTimesheet expands tasks/sub-tasks into working-day rows within [fromStr, toStr],
// skipping Saturdays, Sundays, and project holidays, and distributing estimated hours evenly across working days.
func BuildDailyTimesheet(fromStr, toStr, scopeName string, inputs []ProjectTimesheetInput, assigneeID ...string) (Timesheet, error) {
	fromDate, err := time.Parse(DateLayout, fromStr)
	if err != nil {
		return Timesheet{}, ErrInvalidDateFormat
	}
	toDate, err := time.Parse(DateLayout, toStr)
	if err != nil {
		return Timesheet{}, ErrInvalidDateFormat
	}
	if toDate.Before(fromDate) {
		return Timesheet{}, ErrInvalidDateRange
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

	rows := make([]TimesheetRow, 0)
	totalHours := 0.0

	emitItem := func(projectName, title, memberName, status string, progress int, estVal float64, estUnit EstimateUnit, startStr, endStr string, holidays map[string]bool) {
		workDays := collectWorkingDays(startStr, endStr, holidays)
		if len(workDays) == 0 {
			return
		}
		itemHours := NormalizeEstimateToHours(estVal, estUnit)
		hoursPerDay := math.Round((itemHours/float64(len(workDays)))*100) / 100
		if memberName == "" {
			memberName = "Unassigned"
		}

		for _, d := range workDays {
			if d.Before(fromDate) || d.After(toDate) {
				continue
			}
			rows = append(rows, TimesheetRow{
				Date:      d.Format(DateLayout),
				Day:       d.Weekday().String()[:3],
				Member:    memberName,
				Project:   projectName,
				TaskTitle: title,
				Hours:     hoursPerDay,
				Progress:  progress,
				Status:    status,
			})
			totalHours += hoursPerDay
		}
	}

	for _, inp := range inputs {
		holidaySet := make(map[string]bool, len(inp.Holidays))
		for _, h := range inp.Holidays {
			holidaySet[h.Date] = true
		}

		for _, t := range inp.Tasks {
			if len(t.SubTasks) > 0 {
				for _, st := range t.SubTasks {
					effAssignee := st.AssigneeID
					effName := st.AssigneeName
					if effAssignee == nil {
						effAssignee = t.AssigneeID
						effName = t.AssigneeName
					}
					if !matchesAssignee(effAssignee) {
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
					stStatus := "in_progress"
					if st.IsDone || st.Progress >= 100 {
						stStatus = "done"
					} else if st.Progress == 0 {
						stStatus = "todo"
					}
					emitItem(
						inp.Project.Name,
						fmt.Sprintf("%s > %s", t.Title, st.Title),
						effName,
						stStatus,
						st.Progress,
						st.EstimateValue,
						st.EstimateUnit,
						stStart,
						stEnd,
						holidaySet,
					)
				}
			} else {
				if !matchesAssignee(t.AssigneeID) {
					continue
				}
				emitItem(
					inp.Project.Name,
					t.Title,
					t.AssigneeName,
					string(t.Status),
					t.Progress,
					t.EstimateValue,
					t.EstimateUnit,
					t.StartDate,
					t.EndDate,
					holidaySet,
				)
			}
		}
	}

	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Date != rows[j].Date {
			return rows[i].Date < rows[j].Date
		}
		if rows[i].Project != rows[j].Project {
			return rows[i].Project < rows[j].Project
		}
		return rows[i].TaskTitle < rows[j].TaskTitle
	})

	totalHours = math.Round(totalHours*100) / 100
	totalDays := math.Round((totalHours/HoursPerWorkDay)*100) / 100

	return Timesheet{
		From:       fromStr,
		To:         toStr,
		ScopeName:  scopeName,
		Rows:       rows,
		TotalHours: totalHours,
		TotalDays:  totalDays,
	}, nil
}
