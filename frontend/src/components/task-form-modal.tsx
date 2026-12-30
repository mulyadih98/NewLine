"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { z } from "zod";
import {
  buildHolidayMap,
  calculateFinishDate,
  todayISO,
} from "@/lib/timeline";
import type {
  EstimateUnit,
  Holiday,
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
    status: z.enum(["todo", "in_progress", "done"]),
    progress: z.number().min(0).max(100),
  })
  .refine((v) => v.end_date >= v.start_date, {
    message: "Finish date cannot be earlier than start date",
    path: ["end_date"],
  });

interface TaskFormModalProps {
  initial?: Task | null;
  holidays: Holiday[];
  submitting: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (input: TaskInput) => void;
  onDelete?: () => void;
}

export function TaskFormModal({
  initial,
  holidays,
  submitting,
  serverError,
  onClose,
  onSubmit,
  onDelete,
}: TaskFormModalProps) {
  const holidayMap = useMemo(() => buildHolidayMap(holidays), [holidays]);
  const defaultDate = todayISO();
  const hasSubTasks = (initial?.subtasks?.length ?? 0) > 0;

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
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? "todo");
  const [progress, setProgress] = useState(String(initial?.progress ?? 0));
  const [validationError, setValidationError] = useState<string | null>(null);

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
    });

    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    onSubmit(parsed.data);
  }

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
              sub-task(s). Edit individual sub-tasks directly in the WBS table.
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

          <div className="grid grid-cols-3 gap-3">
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
                onChange={(e) => {
                  setProgress(e.target.value);
                  const n = Number(e.target.value);
                  if (n >= 100) setStatus("done");
                  else if (n > 0) setStatus("in_progress");
                  else setStatus("todo");
                }}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Status
              </label>
              <select
                value={status}
                disabled={hasSubTasks}
                onChange={(e) => {
                  const s = e.target.value as TaskStatus;
                  setStatus(s);
                  if (s === "done") setProgress("100");
                  else if (s === "todo") setProgress("0");
                }}
                className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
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

          {!hasSubTasks ? (
            <p className="text-[11px] text-ink-muted">
              Finish date auto-calculates skipping Saturdays, Sundays
              {holidays.length > 0
                ? ` and ${holidays.length} project holiday(s)`
                : ""}
              .
            </p>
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
