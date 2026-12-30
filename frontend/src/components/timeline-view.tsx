"use client";

import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  buildDateColumns,
  buildHolidayMap,
  formatEstimate,
  formatISODate,
  formatShortDate,
  formatTotalDays,
  getRangeSpan,
  statusMeta,
} from "@/lib/timeline";
import type { Holiday, SubTask, Task, TimelineSummary } from "@/lib/types";

interface TimelineViewProps {
  tasks: Task[];
  holidays: Holiday[];
  summary: TimelineSummary;
  onSelectTask: (task: Task) => void;
  onSelectSubTask: (task: Task, subtask: SubTask) => void;
}

export function TimelineView({
  tasks,
  holidays,
  summary,
  onSelectTask,
  onSelectSubTask,
}: TimelineViewProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const holidayMap = useMemo(() => buildHolidayMap(holidays), [holidays]);

  if (tasks.length === 0 || !summary.start_date || !summary.end_date) {
    return (
      <div className="border border-border bg-surface px-6 py-10 text-center">
        <p className="text-sm font-medium text-ink">No tasks on timeline yet</p>
        <p className="mt-1 text-xs text-ink-muted">
          Add a task with start and finish dates to generate the timeline
          breakdown.
        </p>
      </div>
    );
  }

  const columns = buildDateColumns(summary.start_date, summary.end_date);
  const colWidth = 44;
  const gridWidth = columns.length * colWidth;

  function renderGridCells() {
    return (
      <div className="pointer-events-none absolute inset-0 flex">
        {columns.map((day) => {
          const iso = formatISODate(day);
          const isWeekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
          const isHoliday = holidayMap.has(iso);
          return (
            <div
              key={iso}
              style={{ width: colWidth }}
              className={`h-full shrink-0 border-r border-border/60 ${
                isHoliday
                  ? "bg-amber-50/80"
                  : isWeekend
                    ? "bg-surface-muted/50"
                    : ""
              }`}
            />
          );
        })}
      </div>
    );
  }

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
          <span className="text-ink-muted">Duration </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {formatTotalDays(summary.total_estimate_days)}
          </span>
        </div>
        <div>
          <span className="text-ink-muted">Calendar Span </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {summary.total_span_days}d
          </span>
        </div>
        <div>
          <span className="text-ink-muted">Holidays skipped </span>
          <span className="font-mono font-medium text-ink tabular-nums">
            Sat/Sun{holidays.length > 0 ? ` + ${holidays.length}` : ""}
          </span>
        </div>
      </div>

      {/* Scrollable Gantt grid */}
      <div className="overflow-x-auto">
        <div className="min-w-fit">
          {/* Header row */}
          <div className="flex border-b border-border bg-surface-subtle text-[11px] font-medium text-ink-muted">
            <div className="sticky left-0 z-10 w-72 shrink-0 border-r border-border bg-surface-subtle px-4 py-2">
              Task / Duration
            </div>
            <div className="flex" style={{ width: gridWidth }}>
              {columns.map((day, idx) => {
                const iso = formatISODate(day);
                const isWeekend =
                  day.getUTCDay() === 0 || day.getUTCDay() === 6;
                const holidayName = holidayMap.get(iso);
                const dayNum = day.getUTCDate();
                const showMonth = idx === 0 || dayNum === 1;
                const monthLabel = day.toLocaleDateString("en-US", {
                  month: "short",
                  timeZone: "UTC",
                });
                return (
                  <div
                    key={iso}
                    style={{ width: colWidth }}
                    title={
                      holidayName
                        ? `Holiday: ${holidayName}`
                        : isWeekend
                          ? "Weekend (skipped)"
                          : iso
                    }
                    className={`shrink-0 border-r border-border px-1 py-1.5 text-center font-mono tabular-nums ${
                      holidayName
                        ? "bg-amber-50 text-amber-800"
                        : isWeekend
                          ? "bg-surface-muted/70 text-ink-muted"
                          : ""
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

          {/* Hierarchical Task & Sub-task rows */}
          <div className="divide-y divide-border">
            {tasks.map((task) => {
              const meta = statusMeta(task.status);
              const subtasks = task.subtasks ?? [];
              const hasChildren = subtasks.length > 0;
              const isCollapsed = Boolean(collapsed[task.id]);
              const { startIdx, span } = getRangeSpan(
                task.start_date,
                task.end_date,
                summary.start_date,
                columns.length
              );
              const leftPx = startIdx * colWidth + 3;
              const widthPx = Math.max(span * colWidth - 6, 20);

              return (
                <Fragment key={task.id}>
                  <div className="group flex hover:bg-surface-subtle">
                    <div className="sticky left-0 z-10 flex w-72 shrink-0 items-center justify-between gap-2 border-r border-border bg-surface px-3 py-2.5 group-hover:bg-surface-subtle">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {hasChildren ? (
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsed((prev) => ({
                                ...prev,
                                [task.id]: !prev[task.id],
                              }))
                            }
                            className="p-0.5 text-ink-muted hover:text-ink"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="inline-block w-4 shrink-0" />
                        )}
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
                        />
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          className="truncate text-left text-xs font-semibold text-ink hover:text-accent"
                        >
                          {task.title}
                        </button>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                        {formatEstimate(task.estimate_value, task.estimate_unit)}
                      </span>
                    </div>

                    <div
                      onClick={() => onSelectTask(task)}
                      className="relative flex cursor-pointer items-center"
                      style={{ width: gridWidth, height: 40 }}
                    >
                      {renderGridCells()}
                      <div
                        style={{ left: leftPx, width: widthPx }}
                        title={`${task.title} (${task.start_date} → ${task.end_date}, ${task.progress}%)`}
                        className={`relative z-[1] flex h-6 items-center truncate rounded-sm border px-2 text-[11px] font-medium ${
                          hasChildren
                            ? "border-slate-700 bg-slate-800 text-white"
                            : meta.barClass
                        }`}
                      >
                        <span className="truncate">{task.title}</span>
                      </div>
                    </div>
                  </div>

                  {!isCollapsed
                    ? subtasks.map((st) => {
                        const stStart = st.start_date || task.start_date;
                        const stEnd = st.end_date || task.end_date;
                        const stSpan = getRangeSpan(
                          stStart,
                          stEnd,
                          summary.start_date,
                          columns.length
                        );
                        const stLeft = stSpan.startIdx * colWidth + 3;
                        const stWidth = Math.max(stSpan.span * colWidth - 6, 20);
                        const done = st.is_done || st.progress >= 100;

                        return (
                          <div
                            key={st.id}
                            className="group flex hover:bg-surface-subtle"
                          >
                            <div className="sticky left-0 z-10 flex w-72 shrink-0 items-center justify-between gap-2 border-r border-border bg-surface py-2 pl-9 pr-3 group-hover:bg-surface-subtle">
                              <button
                                type="button"
                                onClick={() => onSelectSubTask(task, st)}
                                className={`truncate text-left text-xs hover:text-accent ${
                                  done
                                    ? "text-ink-muted line-through"
                                    : "text-ink-secondary"
                                }`}
                              >
                                {st.title}
                              </button>
                              <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                                {formatEstimate(
                                  st.estimate_value,
                                  st.estimate_unit
                                )}
                              </span>
                            </div>

                            <div
                              onClick={() => onSelectSubTask(task, st)}
                              className="relative flex cursor-pointer items-center"
                              style={{ width: gridWidth, height: 34 }}
                            >
                              {renderGridCells()}
                              <div
                                style={{ left: stLeft, width: stWidth }}
                                title={`${st.title} (${stStart} → ${stEnd}, ${st.progress}%)`}
                                className={`relative z-[1] flex h-5 items-center truncate rounded-sm border px-2 text-[10px] font-medium ${
                                  done
                                    ? "border-emerald-700 bg-emerald-600/80 text-white"
                                    : "border-accent-hover bg-accent/85 text-white"
                                }`}
                              >
                                <span className="truncate">{st.title}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    : null}
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
