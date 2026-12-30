"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, X } from "lucide-react";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import {
  buildHolidayMap,
  calculateFinishDate,
  todayISO,
} from "@/lib/timeline";
import type {
  EstimateUnit,
  Holiday,
  KanbanColumn,
  ProjectMember,
  Task,
  TaskInput,
  TaskStatus,
} from "@/lib/types";

const taskSchema = z
  .object({
    title: z.string().trim().min(1, "Task title is required"),
    description: z.string(),
    estimate_value: z.number().positive("Duration must be greater than 0"),
    estimate_unit: z.enum(["hours", "days"]),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid start date"),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid finish date"),
    status: z.string().min(1),
    progress: z.number().min(0).max(100),
    assignee_id: z.string().nullable().optional(),
  })
  .refine((v) => v.end_date >= v.start_date, {
    message: "Finish date cannot be earlier than start date",
    path: ["end_date"],
  });

interface TaskFormModalProps {
  projectId: string;
  initial?: Task | null;
  holidays: Holiday[];
  members: ProjectMember[];
  columns: KanbanColumn[];
  submitting: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (input: TaskInput) => void;
  onDelete?: () => void;
}

export function TaskFormModal({
  projectId,
  initial,
  holidays,
  members,
  columns,
  submitting,
  serverError,
  onClose,
  onSubmit,
  onDelete,
}: TaskFormModalProps) {
  const queryClient = useQueryClient();
  const holidayMap = useMemo(() => buildHolidayMap(holidays), [holidays]);
  const defaultDate = todayISO();
  const hasSubTasks = (initial?.subtasks?.length ?? 0) > 0;
  const defaultStatus = columns[0]?.column_key ?? "todo";

  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [estimateValue, setEstimateValue] = useState(
    initial ? String(initial.estimate_value) : "1"
  );
  const [estimateUnit, setEstimateUnit] = useState<EstimateUnit>(
    initial?.estimate_unit ?? "days"
  );
  const [startDate, setStartDate] = useState(initial?.start_date ?? defaultDate);
  const [endDate, setEndDate] = useState(
    initial?.end_date ??
      calculateFinishDate(defaultDate, 1, "days", holidayMap)
  );
  const [status, setStatus] = useState<TaskStatus>(
    initial?.status ?? defaultStatus
  );
  const [progress, setProgress] = useState(String(initial?.progress ?? 0));
  const [assigneeId, setAssigneeId] = useState<string>(
    initial?.assignee_id ?? ""
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);

  const commentsQuery = useQuery({
    queryKey: ["task-comments", projectId, initial?.id],
    queryFn: () => api.listTaskComments(projectId, initial!.id),
    enabled: Boolean(initial?.id),
  });

  const addCommentMutation = useMutation({
    mutationFn: (body: string) =>
      api.createTaskComment(projectId, initial!.id, body),
    onSuccess: () => {
      setCommentBody("");
      setCommentError(null);
      queryClient.invalidateQueries({
        queryKey: ["task-comments", projectId, initial?.id],
      });
      queryClient.invalidateQueries({ queryKey: ["activities", projectId] });
    },
    onError: (err) => {
      setCommentError(
        err instanceof ApiError ? err.message : "Failed to post comment"
      );
    },
  });

  function recalcEnd(nextStart: string, nextVal: string, nextUnit: EstimateUnit) {
    const num = Number(nextVal);
    if (num > 0 && /^\d{4}-\d{2}-\d{2}$/.test(nextStart)) {
      setEndDate(calculateFinishDate(nextStart, num, nextUnit, holidayMap));
    }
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
      progress: Math.max(0, Math.min(100, Math.round(Number(progress) || 0))),
      assignee_id: assigneeId || null,
    });

    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    onSubmit(parsed.data);
  }

  const comments = commentsQuery.data?.comments ?? [];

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

          {hasSubTasks ? (
            <div className="border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
              Duration, Start/Finish, and Progress automatically roll up from{" "}
              <span className="font-mono font-medium">
                {initial?.subtasks?.length}
              </span>{" "}
              sub-task(s).
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Task Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Create Flow"
              className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes or deliverables..."
              className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Assignee
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Column / Status
              </label>
              <select
                value={status}
                onChange={(e) => {
                  const key = e.target.value;
                  setStatus(key);
                  const col = columns.find((c) => c.column_key === key);
                  if (!hasSubTasks) {
                    if (col?.is_done) setProgress("100");
                    else if (key === "todo") setProgress("0");
                  }
                }}
                className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.column_key}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Duration
              </label>
              <div className="flex">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={estimateValue}
                  disabled={hasSubTasks}
                  onChange={(e) => {
                    setEstimateValue(e.target.value);
                    recalcEnd(startDate, e.target.value, estimateUnit);
                  }}
                  className="w-full border border-r-0 border-border bg-surface px-2.5 py-1.5 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
                  required
                />
                <select
                  value={estimateUnit}
                  disabled={hasSubTasks}
                  onChange={(e) => {
                    const u = e.target.value as EstimateUnit;
                    setEstimateUnit(u);
                    recalcEnd(startDate, estimateValue, u);
                  }}
                  className="border border-border bg-surface-subtle px-2 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none disabled:text-ink-muted"
                >
                  <option value="days">days</option>
                  <option value="hours">hours</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Progress (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="5"
                value={progress}
                disabled={hasSubTasks}
                onChange={(e) => setProgress(e.target.value)}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Start
              </label>
              <input
                type="date"
                value={startDate}
                disabled={hasSubTasks}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  recalcEnd(e.target.value, estimateValue, estimateUnit);
                }}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Finish
              </label>
              <input
                type="date"
                value={endDate}
                disabled={hasSubTasks}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
                required
              />
            </div>
          </div>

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

        {/* Task Comments */}
        {initial ? (
          <div className="border-t border-border bg-surface-subtle p-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">
                Discussion ({comments.length})
              </span>
            </div>

            {commentError ? (
              <div className="mb-2 border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                {commentError}
              </div>
            ) : null}

            <div className="mb-3 flex gap-1.5">
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && commentBody.trim()) {
                    e.preventDefault();
                    addCommentMutation.mutate(commentBody.trim());
                  }
                }}
                placeholder="Write a comment and press Enter..."
                className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (commentBody.trim()) {
                    addCommentMutation.mutate(commentBody.trim());
                  }
                }}
                disabled={addCommentMutation.isPending || !commentBody.trim()}
                className="inline-flex shrink-0 items-center gap-1 border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
              >
                <Send className="h-3 w-3" />
                Post
              </button>
            </div>

            {commentsQuery.isLoading ? (
              <p className="text-xs text-ink-muted">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-ink-muted">No comments yet.</p>
            ) : (
              <ul className="space-y-2">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className="border border-border bg-surface px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {c.user_name}
                      </span>
                      <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                        {c.created_at.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-ink-secondary">
                      {c.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
