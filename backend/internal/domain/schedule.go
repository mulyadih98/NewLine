package domain

import (
	"math"
	"time"
)

// IsNonWorkingDay returns true for Saturday, Sunday, or any configured holiday (YYYY-MM-DD).
func IsNonWorkingDay(d time.Time, holidays map[string]bool) bool {
	wd := d.Weekday()
	if wd == time.Saturday || wd == time.Sunday {
		return true
	}
	if holidays != nil && holidays[d.Format(DateLayout)] {
		return true
	}
	return false
}

// CalculateFinishDate computes the inclusive finish date from startStr and duration,
// skipping Saturdays, Sundays, and any date present in holidays.
func CalculateFinishDate(startStr string, estimateValue float64, unit EstimateUnit, holidays map[string]bool) (string, error) {
	start, err := time.Parse(DateLayout, startStr)
	if err != nil {
		return "", ErrInvalidDateFormat
	}
	if estimateValue <= 0 || math.IsNaN(estimateValue) || math.IsInf(estimateValue, 0) {
		return "", ErrInvalidEstimate
	}

	var workDays int
	if unit == EstimateHours {
		workDays = int(math.Ceil(estimateValue / HoursPerWorkDay))
	} else {
		workDays = int(math.Ceil(estimateValue))
	}
	if workDays < 1 {
		workDays = 1
	}

	cur := start
	for IsNonWorkingDay(cur, holidays) {
		cur = cur.AddDate(0, 0, 1)
	}

	remaining := workDays - 1
	for remaining > 0 {
		cur = cur.AddDate(0, 0, 1)
		if !IsNonWorkingDay(cur, holidays) {
			remaining--
		}
	}

	return cur.Format(DateLayout), nil
}

// ApplyWBSRollup rolls up duration, start/end dates, and progress from subtasks
// onto each parent task when subtasks exist. Tasks without subtasks keep their own values.
func ApplyWBSRollup(tasks []Task) []Task {
	out := make([]Task, len(tasks))
	for i, t := range tasks {
		if len(t.SubTasks) == 0 {
			if t.Status == StatusDone && t.Progress == 0 {
				t.Progress = 100
			}
			out[i] = t
			continue
		}

		totalHours := 0.0
		totalDays := 0.0
		allDays := true
		sumProgress := 0
		doneCount := 0
		var minStart, maxEnd time.Time
		hasDates := false

		for _, st := range t.SubTasks {
			estVal := st.EstimateValue
			estUnit := st.EstimateUnit
			if estVal <= 0 {
				estVal = 1
			}
			if estUnit == "" {
				estUnit = EstimateDays
			}
			if estUnit == EstimateDays {
				totalDays += estVal
			} else {
				allDays = false
			}
			totalHours += NormalizeEstimateToHours(estVal, estUnit)

			prog := st.Progress
			if st.IsDone {
				doneCount++
				if prog < 100 {
					prog = 100
				}
			}
			sumProgress += prog

			if st.StartDate != "" && st.EndDate != "" {
				s, errS := time.Parse(DateLayout, st.StartDate)
				e, errE := time.Parse(DateLayout, st.EndDate)
				if errS == nil && errE == nil {
					if !hasDates {
						minStart, maxEnd = s, e
						hasDates = true
					} else {
						if s.Before(minStart) {
							minStart = s
						}
						if e.After(maxEnd) {
							maxEnd = e
						}
					}
				}
			}
		}

		t.SubTaskTotal = len(t.SubTasks)
		t.SubTaskDone = doneCount
		t.Progress = int(math.Round(float64(sumProgress) / float64(len(t.SubTasks))))

		if allDays {
			t.EstimateUnit = EstimateDays
			t.EstimateValue = math.Round(totalDays*100) / 100
		} else {
			t.EstimateUnit = EstimateDays
			t.EstimateValue = math.Round((totalHours/HoursPerWorkDay)*100) / 100
		}

		if hasDates {
			t.StartDate = minStart.Format(DateLayout)
			t.EndDate = maxEnd.Format(DateLayout)
		}

		if doneCount == len(t.SubTasks) {
			t.Status = StatusDone
		} else if doneCount > 0 || t.Progress > 0 {
			t.Status = StatusInProgress
		}

		out[i] = t
	}
	return out
}
