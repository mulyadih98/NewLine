package domain

import "testing"

func TestBuildDailyTimesheet_SkipsWeekendsAndHolidays(t *testing.T) {
	aliceID := "u1"
	bobID := "u2"

	inputs := []ProjectTimesheetInput{
		{
			Project: Project{ID: "p1", Name: "NewLine"},
			Holidays: []Holiday{
				{Date: "2026-01-05", Name: "Cuti Bersama"},
			},
			Tasks: []Task{
				{
					ID:            "t1",
					Title:         "Create Flow",
					AssigneeID:    &aliceID,
					AssigneeName:  "Alice",
					EstimateValue: 2,
					EstimateUnit:  EstimateDays,
					StartDate:     "2026-01-02", // Friday
					EndDate:       "2026-01-06", // Tuesday (Sat 3, Sun 4, Mon 5 holiday skipped -> 2 work days)
					Status:        StatusInProgress,
					Progress:      50,
				},
				{
					ID:            "t2",
					Title:         "Testing",
					AssigneeID:    &bobID,
					AssigneeName:  "Bob",
					EstimateValue: 4,
					EstimateUnit:  EstimateHours,
					StartDate:     "2026-01-06",
					EndDate:       "2026-01-06",
					Status:        StatusTodo,
					Progress:      0,
				},
			},
		},
	}

	// All members
	ts, err := BuildDailyTimesheet("2026-01-01", "2026-01-31", "NewLine", inputs)
	if err != nil {
		t.Fatalf("BuildDailyTimesheet failed: %v", err)
	}
	if len(ts.Rows) != 3 {
		t.Fatalf("expected 3 rows (Fri Alice 8h, Tue Alice 8h, Tue Bob 4h), got %d: %+v", len(ts.Rows), ts.Rows)
	}
	if ts.Rows[0].Date != "2026-01-02" || ts.Rows[0].Hours != 8 {
		t.Fatalf("unexpected row 0: %+v", ts.Rows[0])
	}
	if ts.Rows[1].Date != "2026-01-06" || ts.Rows[1].Hours != 8 {
		t.Fatalf("unexpected row 1: %+v", ts.Rows[1])
	}
	if ts.TotalHours != 20 || ts.TotalDays != 2.5 {
		t.Fatalf("expected 20h (2.5d), got %.2fh (%.2fd)", ts.TotalHours, ts.TotalDays)
	}

	// Filtered to Alice only
	aliceTS, err := BuildDailyTimesheet("2026-01-01", "2026-01-31", "NewLine (Alice)", inputs, aliceID)
	if err != nil {
		t.Fatalf("filtered timesheet failed: %v", err)
	}
	if len(aliceTS.Rows) != 2 || aliceTS.TotalHours != 16 {
		t.Fatalf("expected 2 rows / 16h for Alice, got %d rows / %.2fh", len(aliceTS.Rows), aliceTS.TotalHours)
	}
}
