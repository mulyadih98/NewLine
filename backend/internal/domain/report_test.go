package domain

import (
	"strings"
	"testing"
	"time"
)

func TestBuildDailyReport(t *testing.T) {
	today := time.Date(2026, 12, 30, 9, 0, 0, 0, time.UTC)
	yesterday := time.Date(2026, 12, 29, 9, 0, 0, 0, time.UTC)

	inputs := []ProjectReportInput{
		{
			Project: Project{ID: "p1", Name: "NewLine"},
			Tasks: []Task{
				{
					ID:            "t1",
					Title:         "Setup Env",
					EstimateValue: 1,
					EstimateUnit:  EstimateDays,
					StartDate:     "2026-12-30",
					EndDate:       "2026-12-30",
					Status:        StatusDone,
					Progress:      100,
					UpdatedAt:     today,
				},
				{
					ID:            "t2",
					Title:         "Create Flow",
					EstimateValue: 3,
					EstimateUnit:  EstimateDays,
					StartDate:     "2026-12-30",
					EndDate:       "2027-01-01",
					SubTasks: []SubTask{
						{
							ID:            "s1",
							Title:         "setup trigger",
							EstimateValue: 1,
							EstimateUnit:  EstimateDays,
							StartDate:     "2026-12-30",
							EndDate:       "2026-12-30",
							Progress:      50,
							UpdatedAt:     today,
						},
						{
							ID:            "s2",
							Title:         "future step",
							EstimateValue: 2,
							EstimateUnit:  EstimateDays,
							StartDate:     "2027-01-05",
							EndDate:       "2027-01-06",
							Progress:      0,
							UpdatedAt:     yesterday,
						},
					},
				},
			},
			Notes: []ProjectNote{
				{ID: "n1", Tag: NoteTagFix, Title: "fix - login", IsResolved: true, CreatedAt: today, UpdatedAt: today},
				{ID: "n2", Tag: NoteTagNote, Title: "old resolved note", IsResolved: true, CreatedAt: yesterday, UpdatedAt: yesterday},
				{ID: "n3", Tag: NoteTagAdhoc, Title: "still open item", IsResolved: false, CreatedAt: yesterday, UpdatedAt: yesterday},
			},
		},
	}

	got, err := BuildDailyReport("2026-12-30", "NewLine", inputs)
	if err != nil {
		t.Fatalf("BuildDailyReport failed: %v", err)
	}
	if len(got.Completed) != 1 || got.Completed[0].Title != "Setup Env" {
		t.Fatalf("unexpected completed items: %+v", got.Completed)
	}
	if len(got.InProgress) != 1 || got.InProgress[0].Title != "setup trigger" || got.InProgress[0].ParentTitle != "Create Flow" {
		t.Fatalf("unexpected in-progress items: %+v", got.InProgress)
	}
	if len(got.Adhoc) != 2 {
		t.Fatalf("expected 2 adhoc notes (resolved today + still open), got %+v", got.Adhoc)
	}
	if !strings.Contains(got.PlainText, "Create Flow > setup trigger (50%, 1d)") {
		t.Fatalf("plain text missing subtask line:\n%s", got.PlainText)
	}
	if !strings.Contains(got.PlainText, "[FIX] fix - login (Resolved)") {
		t.Fatalf("plain text missing adhoc fix line:\n%s", got.PlainText)
	}
}
