"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { formatDurationLong, formatTotalDays } from "@/lib/timeline";
import type { SubTask, Task, TimelineSummary } from "@/lib/types";

interface WBSTableProps {
  tasks: Task[];
  summary: TimelineSummary;
  onEditTask: (task: Task) => void;
  onAddSubTask: (task: Task) => void;
  onEditSubTask: (task: Task, subtask: SubTask) => void;
  onToggleSubTaskDone: (task: Task, subtask: SubTask) => void;
}

export function WBSTable({
  tasks,
  summary,
  onEditTask,
  onAddSubTask,
  onEditSubTask,
  onToggleSubTaskDone,
}: WBSTableProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  if (tasks.length === 0) {
    return (
      <div className="border border-border bg-surface px-6 py-10 text-center">
        <p className="text-sm font-medium text-ink">No tasks yet</p>
        <p className="mt-1 text-xs text-ink-muted">
          Click &ldquo;Add task&rdquo; to create your first parent task, then
          add sub-tasks underneath it.
        </p>
      </div>
    );
  }

  function toggleCollapse(taskId: string) {
    setCollapsed((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  }

  return (
    <div className="overflow-x-auto border border-border bg-surface">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold text-ink-secondary">
            <th className="border-r border-border px-4 py-2.5">Task Name</th>
            <th className="w-28 border-r border-border px-3 py-2.5">
              Assignee
            </th>
            <th className="w-28 border-r border-border px-3 py-2.5">
              Progress
            </th>
            <th className="w-28 border-r border-border px-3 py-2.5">
              Duration
            </th>
            <th className="w-28 border-r border-border px-3 py-2.5">Start</th>
            <th className="w-28 px-3 py-2.5">Finish</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border">
          {tasks.map((task) => {
            const subtasks = task.subtasks ?? [];
            const hasChildren = subtasks.length > 0;
            const isCollapsed = Boolean(collapsed[task.id]);

            return (
              <Fragment key={task.id}>
                {/* Parent Task Row (Bold, WBS style) */}
                <tr className="group bg-surface hover:bg-surface-subtle">
                  <td className="border-r border-border px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {hasChildren ? (
                          <button
                            type="button"
                            onClick={() => toggleCollapse(task.id)}
                            className="p-0.5 text-ink-muted hover:text-ink"
                            aria-label={isCollapsed ? "Expand" : "Collapse"}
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

                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="truncate text-left font-semibold text-ink hover:text-accent"
                        >
                          {task.title}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAddSubTask(task)}
                        className="inline-flex shrink-0 items-center gap-0.5 border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-muted opacity-80 hover:border-accent hover:text-accent group-hover:opacity-100"
                        title={`Add sub-task under ${task.title}`}
                      >
                        <Plus className="h-2.5 w-2.5" />
                        Sub
                      </button>
                    </div>
                  </td>

                  <td
                    onClick={() => onEditTask(task)}
                    className="cursor-pointer border-r border-border px-3 py-2 text-xs text-ink-secondary"
                  >
                    {task.assignee_name || "—"}
                  </td>

                  <td
                    onClick={() => onEditTask(task)}
                    className="cursor-pointer border-r border-border px-3 py-2 font-mono tabular-nums"
                  >
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-12 overflow-hidden bg-surface-muted">
                        <div
                          className={`h-full ${
                            task.progress >= 100
                              ? "bg-emerald-600"
                              : "bg-accent"
                          }`}
                          style={{ width: `${task.progress}%` }}
                        />
                      </div>
                      <span className="font-semibold text-ink">
                        {task.progress}%
                      </span>
                    </div>
                  </td>

                  <td
                    onClick={() => onEditTask(task)}
                    className="cursor-pointer border-r border-border px-3 py-2 font-mono font-semibold text-ink tabular-nums whitespace-nowrap"
                  >
                    {formatDurationLong(task.estimate_value, task.estimate_unit)}
                  </td>

                  <td
                    onClick={() => onEditTask(task)}
                    className="cursor-pointer border-r border-border px-3 py-2 font-mono text-ink-secondary tabular-nums whitespace-nowrap"
                  >
                    {task.start_date}
                  </td>

                  <td
                    onClick={() => onEditTask(task)}
                    className="cursor-pointer px-3 py-2 font-mono text-ink-secondary tabular-nums whitespace-nowrap"
                  >
                    {task.end_date}
                  </td>
                </tr>

                {/* Indented Sub-task Rows */}
                {!isCollapsed
                  ? subtasks.map((st) => (
                      <tr
                        key={st.id}
                        className="bg-surface hover:bg-surface-subtle"
                      >
                        <td className="border-r border-border py-1.5 pl-10 pr-3">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={st.is_done || st.progress >= 100}
                              onChange={() => onToggleSubTaskDone(task, st)}
                              className="h-3.5 w-3.5 shrink-0 accent-accent"
                              aria-label={`Mark ${st.title} done`}
                            />
                            <button
                              type="button"
                              onClick={() => onEditSubTask(task, st)}
                              className={`truncate text-left hover:text-accent ${
                                st.is_done || st.progress >= 100
                                  ? "text-ink-muted line-through"
                                  : "text-ink"
                              }`}
                            >
                              {st.title}
                            </button>
                          </div>
                        </td>

                        <td
                          onClick={() => onEditSubTask(task, st)}
                          className="cursor-pointer border-r border-border px-3 py-1.5 text-xs text-ink-muted"
                        >
                          {st.assignee_name || "—"}
                        </td>

                        <td
                          onClick={() => onEditSubTask(task, st)}
                          className="cursor-pointer border-r border-border px-3 py-1.5 font-mono text-ink-secondary tabular-nums"
                        >
                          {st.progress}%
                        </td>

                        <td
                          onClick={() => onEditSubTask(task, st)}
                          className="cursor-pointer border-r border-border px-3 py-1.5 font-mono text-ink-secondary tabular-nums whitespace-nowrap"
                        >
                          {formatDurationLong(
                            st.estimate_value,
                            st.estimate_unit
                          )}
                        </td>

                        <td
                          onClick={() => onEditSubTask(task, st)}
                          className="cursor-pointer border-r border-border px-3 py-1.5 font-mono text-ink-muted tabular-nums whitespace-nowrap"
                        >
                          {st.start_date || "—"}
                        </td>

                        <td
                          onClick={() => onEditSubTask(task, st)}
                          className="cursor-pointer px-3 py-1.5 font-mono text-ink-muted tabular-nums whitespace-nowrap"
                        >
                          {st.end_date || "—"}
                        </td>
                      </tr>
                    ))
                  : null}
              </Fragment>
            );
          })}
        </tbody>

        <tfoot>
          <tr className="border-t-2 border-border-strong bg-surface-subtle">
            <td className="border-r border-border px-4 py-2 text-ink-muted" />
            <td className="border-r border-border px-3 py-2 text-ink-muted" />
            <td className="border-r border-border px-3 py-2 text-ink-muted" />
            <td className="border-r border-border px-3 py-2 font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
              {formatTotalDays(summary.total_estimate_days)}
            </td>
            <td className="border-r border-border px-3 py-2 font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
              {summary.start_date || "—"}
            </td>
            <td className="px-3 py-2 font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
              {summary.end_date || "—"}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
