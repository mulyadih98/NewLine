package export

import (
	"bytes"
	"fmt"

	"github.com/xuri/excelize/v2"

	"github.com/mulyadih98/NewLine/backend/internal/domain"
)

// RenderTimesheetXLSX generates a styled Excel workbook for a day-by-day timesheet.
func RenderTimesheetXLSX(ts domain.Timesheet) ([]byte, error) {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	sheet := "Timesheet"
	defaultSheet := f.GetSheetName(0)
	if err := f.SetSheetName(defaultSheet, sheet); err != nil {
		return nil, err
	}

	titleStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 13, Color: "#0F172A"},
	})
	metaStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Size: 10, Color: "#475569"},
	})
	headerStyle, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: "#FFFFFF"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"#334155"}, Pattern: 1},
		Alignment: &excelize.Alignment{Vertical: "center"},
		Border: []excelize.Border{
			{Type: "bottom", Color: "#1E293B", Style: 1},
		},
	})
	cellBorder := []excelize.Border{
		{Type: "bottom", Color: "#E2E8F0", Style: 1},
	}
	textStyle, _ := f.NewStyle(&excelize.Style{
		Font:   &excelize.Font{Size: 10, Color: "#0F172A"},
		Border: cellBorder,
	})
	hoursStyle, _ := f.NewStyle(&excelize.Style{
		Font:   &excelize.Font{Size: 10, Color: "#0F172A"},
		NumFmt: 2, // 0.00
		Border: cellBorder,
	})
	totalStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 10, Color: "#0F172A"},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"#F1F5F9"}, Pattern: 1},
		Border: []excelize.Border{
			{Type: "top", Color: "#94A3B8", Style: 2},
			{Type: "bottom", Color: "#94A3B8", Style: 1},
		},
	})
	totalHoursStyle, _ := f.NewStyle(&excelize.Style{
		Font:   &excelize.Font{Bold: true, Size: 10, Color: "#0F172A"},
		Fill:   excelize.Fill{Type: "pattern", Color: []string{"#F1F5F9"}, Pattern: 1},
		NumFmt: 2,
		Border: []excelize.Border{
			{Type: "top", Color: "#94A3B8", Style: 2},
			{Type: "bottom", Color: "#94A3B8", Style: 1},
		},
	})

	// Title & period metadata
	_ = f.SetCellValue(sheet, "A1", fmt.Sprintf("NewLine Timesheet — %s", ts.ScopeName))
	_ = f.SetCellStyle(sheet, "A1", "A1", titleStyle)
	_ = f.SetCellValue(sheet, "A2", fmt.Sprintf("Period: %s to %s (weekends & holidays excluded)", ts.From, ts.To))
	_ = f.SetCellStyle(sheet, "A2", "A2", metaStyle)

	// Headers on row 4
	headers := []string{"Date", "Day", "Member", "Project", "Task / Sub-task", "Hours", "Progress (%)", "Status"}
	for idx, h := range headers {
		col, _ := excelize.ColumnNumberToName(idx + 1)
		cell := fmt.Sprintf("%s4", col)
		_ = f.SetCellValue(sheet, cell, h)
	}
	_ = f.SetCellStyle(sheet, "A4", "H4", headerStyle)
	_ = f.SetRowHeight(sheet, 4, 22)

	// Data rows starting at row 5
	rowNum := 5
	for _, r := range ts.Rows {
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowNum), r.Date)
		_ = f.SetCellValue(sheet, fmt.Sprintf("B%d", rowNum), r.Day)
		_ = f.SetCellValue(sheet, fmt.Sprintf("C%d", rowNum), r.Member)
		_ = f.SetCellValue(sheet, fmt.Sprintf("D%d", rowNum), r.Project)
		_ = f.SetCellValue(sheet, fmt.Sprintf("E%d", rowNum), r.TaskTitle)
		_ = f.SetCellValue(sheet, fmt.Sprintf("F%d", rowNum), r.Hours)
		_ = f.SetCellValue(sheet, fmt.Sprintf("G%d", rowNum), r.Progress)
		_ = f.SetCellValue(sheet, fmt.Sprintf("H%d", rowNum), r.Status)

		_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowNum), fmt.Sprintf("E%d", rowNum), textStyle)
		_ = f.SetCellStyle(sheet, fmt.Sprintf("F%d", rowNum), fmt.Sprintf("F%d", rowNum), hoursStyle)
		_ = f.SetCellStyle(sheet, fmt.Sprintf("G%d", rowNum), fmt.Sprintf("H%d", rowNum), textStyle)
		rowNum++
	}

	// Total row
	_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowNum), "TOTAL")
	_ = f.SetCellValue(sheet, fmt.Sprintf("E%d", rowNum), fmt.Sprintf("%.2f working days", ts.TotalDays))
	_ = f.SetCellValue(sheet, fmt.Sprintf("F%d", rowNum), ts.TotalHours)
	_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowNum), fmt.Sprintf("E%d", rowNum), totalStyle)
	_ = f.SetCellStyle(sheet, fmt.Sprintf("F%d", rowNum), fmt.Sprintf("F%d", rowNum), totalHoursStyle)
	_ = f.SetCellStyle(sheet, fmt.Sprintf("G%d", rowNum), fmt.Sprintf("H%d", rowNum), totalStyle)
	_ = f.SetRowHeight(sheet, rowNum, 22)

	// Column widths
	widths := map[string]float64{
		"A": 13,
		"B": 7,
		"C": 18,
		"D": 22,
		"E": 40,
		"F": 11,
		"G": 14,
		"H": 15,
	}
	for col, w := range widths {
		_ = f.SetColWidth(sheet, col, col, w)
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
