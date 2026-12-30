package domain

import "testing"

func TestCalculateFinishDate_SkipsWeekendsAndHolidays(t *testing.T) {
	holidays := map[string]bool{
		"2026-01-05": true, // Monday holiday
	}

	// Friday 2026-01-02 + 2 working days:
	// Day 1 = Fri Jan 2
	// Sat Jan 3 (skip), Sun Jan 4 (skip), Mon Jan 5 (holiday, skip)
	// Day 2 = Tue Jan 6
	got, err := CalculateFinishDate("2026-01-02", 2, EstimateDays, holidays)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != "2026-01-06" {
		t.Fatalf("got %s, want 2026-01-06", got)
	}

	// Starting on Saturday 2026-01-03 + 1 day -> skips Sat, Sun, Mon(holiday) -> Tue Jan 6
	got, err = CalculateFinishDate("2026-01-03", 1, EstimateDays, holidays)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != "2026-01-06" {
		t.Fatalf("got %s, want 2026-01-06", got)
	}

	// 4 hours on a weekday -> same day
	got, err = CalculateFinishDate("2026-01-07", 4, EstimateHours, holidays)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != "2026-01-07" {
		t.Fatalf("got %s, want 2026-01-07", got)
	}
}

func TestApplyWBSRollup(t *testing.T) {
	tasks := []Task{
		{
			ID:            "t1",
			Title:         "Setup Env",
			EstimateValue: 1,
			EstimateUnit:  EstimateDays,
			StartDate:     "2026-01-05",
			EndDate:       "2026-01-05",
			Status:        StatusDone,
			Progress:      100,
		},
		{
			ID:            "t2",
			Title:         "Create Flow",
			EstimateValue: 1,
			EstimateUnit:  EstimateDays,
			StartDate:     "2026-01-06",
			EndDate:       "2026-01-06",
			Status:        StatusTodo,
			SubTasks: []SubTask{
				{Title: "setup trigger", EstimateValue: 1, EstimateUnit: EstimateDays, StartDate: "2026-01-06", EndDate: "2026-01-06", IsDone: true, Progress: 100},
				{Title: "create connector split pdf", EstimateValue: 2, EstimateUnit: EstimateDays, StartDate: "2026-01-07", EndDate: "2026-01-08", Progress: 50},
				{Title: "upload file part to GenAI", EstimateValue: 1, EstimateUnit: EstimateDays, StartDate: "2026-01-09", EndDate: "2026-01-09", Progress: 0},
				{Title: "update file excel monitoring", EstimateValue: 1, EstimateUnit: EstimateDays, StartDate: "2026-01-12", EndDate: "2026-01-12", Progress: 0},
			},
		},
		{
			ID:            "t3",
			Title:         "Testing",
			EstimateValue: 1,
			EstimateUnit:  EstimateDays,
			StartDate:     "2026-01-13",
			EndDate:       "2026-01-13",
			Status:        StatusTodo,
		},
	}

	rolled := ApplyWBSRollup(tasks)
	// Create Flow = 1 + 2 + 1 + 1 = 5 days
	if rolled[1].EstimateValue != 5 || rolled[1].EstimateUnit != EstimateDays {
		t.Fatalf("expected Create Flow = 5 days, got %v %s", rolled[1].EstimateValue, rolled[1].EstimateUnit)
	}
	if rolled[1].StartDate != "2026-01-06" || rolled[1].EndDate != "2026-01-12" {
		t.Fatalf("expected Create Flow span 2026-01-06..2026-01-12, got %s..%s", rolled[1].StartDate, rolled[1].EndDate)
	}
	// Progress = (100 + 50 + 0 + 0) / 4 = 38%
	if rolled[1].Progress != 38 {
		t.Fatalf("expected Create Flow progress 38, got %d", rolled[1].Progress)
	}

	summary := BuildTimelineSummary(rolled)
	if summary.TotalEstDays != 7 {
		t.Fatalf("expected total 7 days, got %v", summary.TotalEstDays)
	}
}
