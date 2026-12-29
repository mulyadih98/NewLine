import type { EstimateUnit, Task, TaskStatus } from "./types";

const MS_PER_DAY = 86_400_000;

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatShortDate(dateStr: string): string {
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
  // Cap visual columns to 120 days to keep DOM lightweight
  const count = Math.min(total, 120);
  const days: Date[] = [];
  for (let i = 0; i < count; i++) {
    days.push(new Date(start.getTime() + i * MS_PER_DAY));
  }
  return days;
}

export function formatEstimate(value: number, unit: EstimateUnit): string {
  const clean = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit === "days" ? `${clean}d` : `${clean}h`;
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

export function getTaskSpan(
  task: Task,
  timelineStart: string,
  maxCols: number
): { startIdx: number; span: number } {
  const rawStart = diffDays(timelineStart, task.start_date);
  const startIdx = Math.max(0, Math.min(rawStart, maxCols - 1));
  const rawSpan = diffDays(task.start_date, task.end_date) + 1;
  const span = Math.max(1, Math.min(rawSpan, maxCols - startIdx));
  return { startIdx, span };
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
