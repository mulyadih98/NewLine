"use client";

import {
  buildDateColumns,
  formatEstimate,
  formatShortDate,
  getTaskSpan,
  statusMeta,
} from "@/lib/timeline";
import type { Task, TimelineSummary } from "@/lib/types";

interface TimelineViewProps {
  tasks: Task[];
  summary: TimelineSummary;
  onSelectTask: (task: Task) => void;
}

export function TimelineView({
  tasks,
  summary,
  onSelectTask,
}: TimelineViewProps) {
  if (tasks.length === 0 || !summary.start_date || !summary.end_date) {
    return (
      <div className="border border-border bg-surface px-6 py-10 text-center">
        <p className="text-sm font-medium text-ink">No tasks on timeline yet</p>
        <p className="mt-1 text-xs text-ink-muted">
          Add a task with start and end dates to generate the timeline breakdown.
        </p>
      </div>
    );
  }

  const columns = buildDateColumns(summary.start_date, summary.end_date);
  const colWidth = 44;
  const gridWidth = columns.length * colWidth;

  return (
    <div className="border border-border bg-surface">
      {/* Compact metrics strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border bg-surface-subtle px-4 py-2.5 text-xs">
        <div>
          <span className="text-ink-muted">Window </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {formatShortDate(summary.start_date)} –{" "}
            {formatShortDate(summary.end_date)}
          </span>
        </div>
        <div>
          <span className="text-ink-muted">Span </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {summary.total_span_days}d
          </span>
        </div>
        <div>
          <span className="text-ink-muted">Total Estimate </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {summary.total_estimate_hours}h
          </span>
        </div>
        <div>
          <span className="text-ink-muted">Progress </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {summary.done_tasks}/{summary.total_tasks} done
          </span>
        </div>
      </div>

      {/* Scrollable Gantt grid */}
      <div className="overflow-x-auto">
        <div className="min-w-fit">
          {/* Header row */}
          <div className="flex border-b border-border bg-surface-subtle text-[11px] font-medium text-ink-muted">
            <div className="sticky left-0 z-10 w-64 shrink-0 border-r border-border bg-surface-subtle px-4 py-2">
              Task / Estimate
            </div>
            <div className="flex" style={{ width: gridWidth }}>
              {columns.map((day, idx) => {
                const isWeekend =
                  day.getUTCDay() === 0 || day.getUTCDay() === 6;
                const dayNum = day.getUTCDate();
                const showMonth = idx === 0 || dayNum === 1;
                const monthLabel = day.toLocaleDateString("en-US", {
                  month: "short",
                  timeZone: "UTC",
                });
                return (
                  <div
                    key={day.toISOString()}
                    style={{ width: colWidth }}
                    className={`shrink-0 border-r border-border px-1 py-1.5 text-center font-mono tabular-nums ${
                      isWeekend ? "bg-surface-muted/70 text-ink-muted" : ""
                    }`}
                  >
                    <div className="text-[10px] leading-none">
                      {showMonth ? monthLabel : "\u00A0"}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-secondary">
                      {dayNum}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Task rows */}
          <div className="divide-y divide-border">
            {tasks.map((task) => {
              const meta = statusMeta(task.status);
              const { startIdx, span } = getTaskSpan(
                task,
                summary.start_date,
                columns.length
              );
              const leftPx = startIdx * colWidth + 3;
              const widthPx = Math.max(span * colWidth - 6, 20);

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task)}
                  className="group flex cursor-pointer hover:bg-surface-subtle"
                >
                  <div className="sticky left-0 z-10 flex w-64 shrink-0 items-center justify-between gap-2 border-r border-border bg-surface px-4 py-2.5 group-hover:bg-surface-subtle">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
                        title={meta.label}
                      />
                      <span className="truncate text-xs font-medium text-ink">
                        {task.title}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                      {task.subtask_total > 0 ? (
                        <span
                          title={`${task.subtask_done} of ${task.subtask_total} actions done`}
                          className="border border-border bg-surface-subtle px-1 py-0.5 text-[10px] text-ink-secondary"
                        >
                          {task.subtask_done}/{task.subtask_total}
                        </span>
                      ) : null}
                      <span>
                        {formatEstimate(task.estimate_value, task.estimate_unit)}
                      </span>
                    </div>
                  </div>

                  <div
                    className="relative flex items-center"
                    style={{ width: gridWidth, height: 40 }}
                  >
                    {/* Day gridlines */}
                    <div className="pointer-events-none absolute inset-0 flex">
                      {columns.map((day) => {
                        const isWeekend =
                          day.getUTCDay() === 0 || day.getUTCDay() === 6;
                        return (
                          <div
                            key={day.toISOString()}
                            style={{ width: colWidth }}
                            className={`h-full shrink-0 border-r border-border/60 ${
                              isWeekend ? "bg-surface-muted/40" : ""
                            }`}
                          />
                        );
                      })}
                    </div>

                    {/* Task bar */}
                    <div
                      style={{ left: leftPx, width: widthPx }}
                      title={`${task.title} (${task.start_date} → ${task.end_date}, ${formatEstimate(task.estimate_value, task.estimate_unit)})`}
                      className={`relative z-[1] flex h-6 items-center truncate rounded-sm border px-2 text-[11px] font-medium ${meta.barClass}`}
                    >
                      <span className="truncate">{task.title}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
