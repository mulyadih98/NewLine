"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, X } from "lucide-react";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { todayISO } from "@/lib/timeline";
import type {
  EstimateUnit,
  SubTask,
  Task,
  TaskInput,
  TaskStatus,
} from "@/lib/types";

const taskSchema = z
  .object({
    title: z.string().trim().min(1, "Task title is required"),
    description: z.string(),
    estimate_value: z.number().positive("Estimate must be greater than 0"),
    estimate_unit: z.enum(["hours", "days"]),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid start date"),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid end date"),
    status: z.enum(["todo", "in_progress", "done"]),
  })
  .refine((v) => v.end_date >= v.start_date, {
    message: "End date cannot be earlier than start date",
    path: ["end_date"],
  });

interface TaskFormModalProps {
  projectId: string;
  initial?: Task | null;
  submitting: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (input: TaskInput) => void;
  onDelete?: () => void;
}

export function TaskFormModal({
  projectId,
  initial,
  submitting,
  serverError,
  onClose,
  onSubmit,
  onDelete,
}: TaskFormModalProps) {
  const queryClient = useQueryClient();
  const defaultDate = todayISO();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [estimateValue, setEstimateValue] = useState(
    initial ? String(initial.estimate_value) : "4"
  );
  const [estimateUnit, setEstimateUnit] = useState<EstimateUnit>(
    initial?.estimate_unit ?? "hours"
  );
  const [startDate, setStartDate] = useState(initial?.start_date ?? defaultDate);
  const [endDate, setEndDate] = useState(initial?.end_date ?? defaultDate);
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? "todo");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [subtaskError, setSubtaskError] = useState<string | null>(null);

  const subtasksQuery = useQuery({
    queryKey: ["subtasks", projectId, initial?.id],
    queryFn: () => api.listSubTasks(projectId, initial!.id),
    enabled: Boolean(initial?.id),
  });

  const invalidateSubtasks = () => {
    if (!initial?.id) return;
    queryClient.invalidateQueries({
      queryKey: ["subtasks", projectId, initial.id],
    });
    queryClient.invalidateQueries({ queryKey: ["project", projectId] });
  };

  const addSubtaskMutation = useMutation({
    mutationFn: (stTitle: string) =>
      api.createSubTask(projectId, initial!.id, {
        title: stTitle,
        is_done: false,
        sort_order: subtasksQuery.data?.subtasks.length ?? 0,
      }),
    onSuccess: () => {
      setNewSubtaskTitle("");
      setSubtaskError(null);
      invalidateSubtasks();
    },
    onError: (err) => {
      setSubtaskError(
        err instanceof ApiError ? err.message : "Failed to add action item"
      );
    },
  });

  const toggleSubtaskMutation = useMutation({
    mutationFn: (st: SubTask) =>
      api.updateSubTask(projectId, initial!.id, st.id, {
        title: st.title,
        is_done: !st.is_done,
        sort_order: st.sort_order,
      }),
    onSuccess: invalidateSubtasks,
    onError: (err) => {
      setSubtaskError(
        err instanceof ApiError ? err.message : "Failed to update action item"
      );
    },
  });

  const deleteSubtaskMutation = useMutation({
    mutationFn: (subtaskId: string) =>
      api.deleteSubTask(projectId, initial!.id, subtaskId),
    onSuccess: invalidateSubtasks,
    onError: (err) => {
      setSubtaskError(
        err instanceof ApiError ? err.message : "Failed to delete action item"
      );
    },
  });

  function handleAddSubtask() {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    addSubtaskMutation.mutate(trimmed);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);

    const parsed = taskSchema.safeParse({
      title,
      description,
      estimate_value: Number(estimateValue),
      estimate_unit: estimateUnit,
      start_date: startDate,
      end_date: endDate,
      status,
    });

    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    onSubmit(parsed.data);
  }

  const subtasks = subtasksQuery.data?.subtasks ?? [];
  const progress = subtasksQuery.data?.progress;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-border-strong bg-surface">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-5 py-3">
          <h2 className="text-sm font-semibold text-ink">
            {initial ? "Edit Task" : "New Task"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {validationError || serverError ? (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {validationError || serverError}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Implement API auth middleware"
              className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes, scope, or deliverables..."
              className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Estimate
              </label>
              <div className="flex">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={estimateValue}
                  onChange={(e) => setEstimateValue(e.target.value)}
                  className="w-full border border-r-0 border-border bg-surface px-3 py-1.5 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
                  required
                />
                <select
                  value={estimateUnit}
                  onChange={(e) =>
                    setEstimateUnit(e.target.value as EstimateUnit)
                  }
                  className="border border-border bg-surface-subtle px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                >
                  <option value="hours">hours</option>
                  <option value="days">days</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
              >
                <option value="todo">Todo</option>
                <option value="in_progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                required
              />
            </div>
          </div>

          {initial ? (
            <div className="border-t border-border pt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  Sub-tasks / Actions
                </span>
                {progress && progress.total > 0 ? (
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {progress.done}/{progress.total} ({progress.percent}%)
                  </span>
                ) : null}
              </div>

              {subtaskError ? (
                <div className="mb-2 border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                  {subtaskError}
                </div>
              ) : null}

              <div className="mb-2 flex gap-1.5">
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddSubtask();
                    }
                  }}
                  placeholder="Add an action item and press Enter..."
                  className="w-full border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  disabled={
                    addSubtaskMutation.isPending || !newSubtaskTitle.trim()
                  }
                  className="inline-flex shrink-0 items-center gap-1 border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              </div>

              {subtasksQuery.isLoading ? (
                <div className="py-2 text-xs text-ink-muted">
                  Loading actions...
                </div>
              ) : subtasks.length === 0 ? (
                <div className="border border-dashed border-border py-2.5 text-center text-xs text-ink-muted">
                  No action items yet.
                </div>
              ) : (
                <ul className="divide-y divide-border border border-border">
                  {subtasks.map((st) => (
                    <li
                      key={st.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={st.is_done}
                          onChange={() => toggleSubtaskMutation.mutate(st)}
                          className="h-3.5 w-3.5 accent-accent"
                        />
                        <span
                          className={`truncate ${
                            st.is_done
                              ? "text-ink-muted line-through"
                              : "text-ink"
                          }`}
                        >
                          {st.title}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => deleteSubtaskMutation.mutate(st.id)}
                        className="p-0.5 text-ink-muted hover:text-red-600"
                        aria-label="Delete action item"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-border pt-4">
            {initial && onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                disabled={submitting}
                className="border border-red-200 bg-surface px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Delete task
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bg-accent px-4 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
              >
                {submitting
                  ? "Saving..."
                  : initial
                    ? "Save changes"
                    : "Add task"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
