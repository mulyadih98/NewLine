"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatEstimate } from "@/lib/timeline";
import type {
  KanbanColumn,
  KanbanColumnInput,
  ProjectMember,
  Task,
} from "@/lib/types";

interface KanbanBoardProps {
  columns: KanbanColumn[];
  tasks: Task[];
  members: ProjectMember[];
  busy: boolean;
  onMoveTask: (task: Task, targetColumn: KanbanColumn) => void;
  onSelectTask: (task: Task) => void;
  onAddColumn: (input: KanbanColumnInput) => void;
  onDeleteColumn: (columnId: string) => void;
}

export function KanbanBoard({
  columns,
  tasks,
  members,
  busy,
  onMoveTask,
  onSelectTask,
  onAddColumn,
  onDeleteColumn,
}: KanbanBoardProps) {
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColIsDone, setNewColIsDone] = useState(false);

  const visibleTasks = assigneeFilter
    ? tasks.filter((t) => t.assignee_id === assigneeFilter)
    : tasks;

  const colKeys = new Set(columns.map((c) => c.column_key));
  const firstColKey = columns[0]?.column_key ?? "todo";

  function tasksForColumn(colKey: string): Task[] {
    return visibleTasks.filter((t) => {
      if (colKeys.has(t.status)) {
        return t.status === colKey;
      }
      return colKey === firstColKey;
    });
  }

  function handleDrop(col: KanbanColumn) {
    setDragOverKey(null);
    if (!dragTaskId) return;
    const task = tasks.find((t) => t.id === dragTaskId);
    setDragTaskId(null);
    if (!task || task.status === col.column_key) return;
    onMoveTask(task, col);
  }

  function handleCreateColumn(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    onAddColumn({ name: trimmed, is_done: newColIsDone });
    setNewColName("");
    setNewColIsDone(false);
    setAddingCol(false);
  }

  return (
    <div className="space-y-3">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-border bg-surface px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-ink-muted">Assignee</span>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="border border-border bg-surface-subtle px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
          >
            <option value="">All members</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-[11px] text-ink-muted">
          Drag cards between columns to update status
        </span>
      </div>

      {/* Columns */}
      <div className="flex items-start gap-3 overflow-x-auto pb-2">
        {columns.map((col) => {
          const colTasks = tasksForColumn(col.column_key);
          const isOver = dragOverKey === col.column_key;

          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverKey(col.column_key);
              }}
              onDragLeave={() => setDragOverKey(null)}
              onDrop={() => handleDrop(col)}
              className={`w-72 shrink-0 border bg-surface-subtle transition-colors ${
                isOver ? "border-accent bg-accent-subtle/40" : "border-border"
              }`}
            >
              <div className="flex items-center justify-between border-b border-border bg-surface px-3 py-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      col.is_done
                        ? "bg-emerald-600"
                        : col.column_key === "in_progress"
                          ? "bg-accent"
                          : "bg-slate-400"
                    }`}
                  />
                  <span className="text-xs font-semibold text-ink">
                    {col.name}
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                {columns.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete column "${col.name}"? Tasks in it will move to "${columns.find((c) => c.id !== col.id)?.name}".`
                        )
                      ) {
                        onDeleteColumn(col.id);
                      }
                    }}
                    disabled={busy}
                    className="p-0.5 text-ink-muted hover:text-red-600"
                    title="Delete column"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                ) : null}
              </div>

              <div className="min-h-[120px] space-y-2 p-2">
                {colTasks.length === 0 ? (
                  <div className="border border-dashed border-border py-6 text-center text-[11px] text-ink-muted">
                    Drop task here
                  </div>
                ) : (
                  colTasks.map((task) => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={() => setDragTaskId(task.id)}
                      onDragEnd={() => {
                        setDragTaskId(null);
                        setDragOverKey(null);
                      }}
                      onClick={() => onSelectTask(task)}
                      className="cursor-grab border border-border bg-surface p-3 hover:border-border-strong active:cursor-grabbing"
                    >
                      <div className="text-xs font-semibold text-ink">
                        {task.title}
                      </div>
                      {task.description ? (
                        <p className="mt-1 line-clamp-2 text-[11px] text-ink-muted">
                          {task.description}
                        </p>
                      ) : null}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-ink-secondary tabular-nums">
                            {formatEstimate(
                              task.estimate_value,
                              task.estimate_unit
                            )}
                          </span>
                          <span className="text-border-strong">·</span>
                          <span className="font-mono text-ink-muted tabular-nums">
                            {task.progress}%
                          </span>
                          {task.subtask_total > 0 ? (
                            <span className="border border-border bg-surface-subtle px-1 font-mono text-[10px] text-ink-secondary tabular-nums">
                              {task.subtask_done}/{task.subtask_total}
                            </span>
                          ) : null}
                        </div>

                        {task.assignee_name ? (
                          <span className="border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                            {task.assignee_name}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}

        {/* Add Custom Column */}
        <div className="w-64 shrink-0">
          {addingCol ? (
            <form
              onSubmit={handleCreateColumn}
              className="space-y-2 border border-border bg-surface p-3"
            >
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Column name (e.g. QA Review)"
                className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                required
                autoFocus
              />
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-secondary">
                <input
                  type="checkbox"
                  checked={newColIsDone}
                  onChange={(e) => setNewColIsDone(e.target.checked)}
                  className="h-3.5 w-3.5 accent-accent"
                />
                Marks tasks as done (100%)
              </label>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddingCol(false)}
                  className="border border-border bg-surface px-2.5 py-1 text-xs text-ink-secondary hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !newColName.trim()}
                  className="bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingCol(true)}
              className="flex w-full items-center justify-center gap-1.5 border border-dashed border-border-strong bg-surface/60 py-2.5 text-xs font-medium text-ink-secondary hover:border-accent hover:text-accent"
            >
              <Plus className="h-3.5 w-3.5" />
              Add column
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
