"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { z } from "zod";
import { todayISO } from "@/lib/timeline";
import type { EstimateUnit, Task, TaskInput, TaskStatus } from "@/lib/types";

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
  initial?: Task | null;
  submitting: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (input: TaskInput) => void;
  onDelete?: () => void;
}

export function TaskFormModal({
  initial,
  submitting,
  serverError,
  onClose,
  onSubmit,
  onDelete,
}: TaskFormModalProps) {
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4">
      <div className="w-full max-w-lg border border-border-strong bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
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
