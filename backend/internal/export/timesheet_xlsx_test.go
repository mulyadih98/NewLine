package export

import (
	"bytes"
	"testing"

	"github.com/xuri/excelize/v2"

	"github.com/mulyadih98/NewLine/backend/internal/domain"
)

func TestRenderTimesheetXLSX(t *testing.T) {
	ts := domain.Timesheet{
		From:       "2026-01-01",
		To:         "2026-01-31",
		ScopeName:  "NewLine",
		TotalHours: 16,
		TotalDays:  2,
		Rows: []domain.TimesheetRow{
			{Date: "2026-01-02", Day: "Fri", Member: "Alice", Project: "NewLine", TaskTitle: "Create Flow", Hours: 8, Progress: 50, Status: "in_progress"},
			{Date: "2026-01-06", Day: "Tue", Member: "Alice", Project: "NewLine", TaskTitle: "Create Flow", Hours: 8, Progress: 100, Status: "done"},
		},
	}

	data, err := RenderTimesheetXLSX(ts)
	if err != nil {
		t.Fatalf("RenderTimesheetXLSX failed: %v", err)
	}
	if len(data) == 0 {
		t.Fatal("expected non-empty xlsx bytes")
	}

	f, err := excelize.OpenReader(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("open generated xlsx failed: %v", err)
	}
	defer func() { _ = f.Close() }()

	val, err := f.GetCellValue("Timesheet", "A5")
	if err != nil || val != "2026-01-02" {
		t.Fatalf("expected A5=2026-01-02, got %q (err=%v)", val, err)
	}
	totalVal, err := f.GetCellValue("Timesheet", "A7")
	if err != nil || totalVal != "TOTAL" {
		t.Fatalf("expected A7=TOTAL, got %q (err=%v)", totalVal, err)
	}
}
