import type { EstimateUnit, Holiday, TaskStatus } from "./types";

const MS_PER_DAY = 86_400_000;
const HOURS_PER_WORK_DAY = 8;

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return "—";
  const d = parseISODate(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function diffDays(startStr: string, endStr: string): number {
  const a = parseISODate(startStr).getTime();
  const b = parseISODate(endStr).getTime();
  return Math.round((b - a) / MS_PER_DAY);
}

export function buildDateColumns(startStr: string, endStr: string): Date[] {
  const start = parseISODate(startStr);
  const total = Math.max(diffDays(startStr, endStr) + 1, 1);
  const count = Math.min(total, 120);
  const days: Date[] = [];
  for (let i = 0; i < count; i++) {
    days.push(new Date(start.getTime() + i * MS_PER_DAY));
  }
  return days;
}

export function buildHolidayMap(holidays: Holiday[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const h of holidays) {
    map.set(h.date, h.name);
  }
  return map;
}

export function isNonWorkingDay(
  d: Date,
  holidayMap: Map<string, string>
): boolean {
  const wd = d.getUTCDay();
  if (wd === 0 || wd === 6) return true;
  return holidayMap.has(formatISODate(d));
}

/**
 * Computes inclusive finish date from startStr + duration, skipping Sat/Sun and holidays.
 */
export function calculateFinishDate(
  startStr: string,
  estimateValue: number,
  unit: EstimateUnit,
  holidayMap: Map<string, string>
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr) || estimateValue <= 0) {
    return startStr;
  }

  const workDays = Math.max(
    1,
    unit === "hours"
      ? Math.ceil(estimateValue / HOURS_PER_WORK_DAY)
      : Math.ceil(estimateValue)
  );

  let cur = parseISODate(startStr);
  while (isNonWorkingDay(cur, holidayMap)) {
    cur = new Date(cur.getTime() + MS_PER_DAY);
  }

  let remaining = workDays - 1;
  while (remaining > 0) {
    cur = new Date(cur.getTime() + MS_PER_DAY);
    if (!isNonWorkingDay(cur, holidayMap)) {
      remaining--;
    }
  }

  return formatISODate(cur);
}

export function formatEstimate(value: number, unit: EstimateUnit): string {
  const clean = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit === "days" ? `${clean}d` : `${clean}h`;
}

export function formatDurationLong(value: number, unit: EstimateUnit): string {
  const clean = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit === "days" ? `${clean} days` : `${clean} hours`;
}

export function formatTotalDays(days: number): string {
  const clean = Number.isInteger(days) ? String(days) : days.toFixed(1);
  return `total ${clean} days`;
}

export function statusMeta(status: TaskStatus): {
  label: string;
  dotClass: string;
  barClass: string;
} {
  switch (status) {
    case "done":
      return {
        label: "Done",
        dotClass: "bg-emerald-600",
        barClass: "bg-emerald-600/85 border-emerald-700 text-white",
      };
    case "in_progress":
      return {
        label: "In Progress",
        dotClass: "bg-accent",
        barClass: "bg-accent border-accent-hover text-white",
      };
    default:
      return {
        label: "Todo",
        dotClass: "bg-slate-400",
        barClass: "bg-slate-200 border-slate-300 text-ink",
      };
  }
}

export function getRangeSpan(
  startDate: string,
  endDate: string,
  timelineStart: string,
  maxCols: number
): { startIdx: number; span: number } {
  const rawStart = diffDays(timelineStart, startDate);
  const startIdx = Math.max(0, Math.min(rawStart, maxCols - 1));
  const rawSpan = diffDays(startDate, endDate) + 1;
  const span = Math.max(1, Math.min(rawSpan, maxCols - startIdx));
  return { startIdx, span };
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
