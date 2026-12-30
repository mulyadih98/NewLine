"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import {
  buildHolidayMap,
  calculateFinishDate,
  todayISO,
} from "@/lib/timeline";
import type {
  EstimateUnit,
  Holiday,
  ProjectMember,
  SubTask,
  SubTaskInput,
} from "@/lib/types";

interface SubTaskFormModalProps {
  parentTitle: string;
  parentStartDate: string;
  initial?: SubTask | null;
  holidays: Holiday[];
  members: ProjectMember[];
  submitting: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (input: SubTaskInput) => void;
  onDelete?: () => void;
}

export function SubTaskFormModal({
  parentTitle,
  parentStartDate,
  initial,
  holidays,
  members,
  submitting,
  serverError,
  onClose,
  onSubmit,
  onDelete,
}: SubTaskFormModalProps) {
  const holidayMap = useMemo(() => buildHolidayMap(holidays), [holidays]);
  const defaultStart = initial?.start_date || parentStartDate || todayISO();
  const defaultVal = initial?.estimate_value ?? 1;
  const defaultUnit: EstimateUnit = initial?.estimate_unit ?? "days";

  const [title, setTitle] = useState(initial?.title ?? "");
  const [estimateValue, setEstimateValue] = useState(String(defaultVal));
  const [estimateUnit, setEstimateUnit] = useState<EstimateUnit>(defaultUnit);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(
    initial?.end_date ||
      calculateFinishDate(defaultStart, defaultVal, defaultUnit, holidayMap)
  );
  const [progress, setProgress] = useState(String(initial?.progress ?? 0));
  const [assigneeId, setAssigneeId] = useState<string>(
    initial?.assignee_id ?? ""
  );
  const [error, setError] = useState<string | null>(null);

  function recalcEnd(nextStart: string, nextVal: string, nextUnit: EstimateUnit) {
    const num = Number(nextVal);
    if (num > 0 && /^\d{4}-\d{2}-\d{2}$/.test(nextStart)) {
      setEndDate(calculateFinishDate(nextStart, num, nextUnit, holidayMap));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmed = title.trim();
    const numEst = Number(estimateValue);
    const numProg = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));

    if (!trimmed) {
      setError("Sub-task name is required");
      return;
    }
    if (!Number.isFinite(numEst) || numEst <= 0) {
      setError("Duration must be greater than 0");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError("Finish date cannot be earlier than start date");
      return;
    }

    onSubmit({
      title: trimmed,
      estimate_value: numEst,
      estimate_unit: estimateUnit,
      start_date: startDate,
      end_date: endDate,
      progress: numProg,
      is_done: numProg >= 100,
      sort_order: initial?.sort_order ?? 0,
      assignee_id: assigneeId || null,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4">
      <div className="w-full max-w-md border border-border-strong bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              {initial ? "Edit Sub-task" : "New Sub-task"}
            </h2>
            <p className="text-[11px] text-ink-muted">Under: {parentTitle}</p>
          </div>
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
          {error || serverError ? (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error || serverError}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Sub-task Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. setup trigger"
              className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Assignee
            </label>
            <select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="">Inherit / Unassigned</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </select>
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
                  onChange={(e) => {
                    setEstimateValue(e.target.value);
                    recalcEnd(startDate, e.target.value, estimateUnit);
                  }}
                  className="w-full border border-r-0 border-border bg-surface px-3 py-1.5 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
                  required
                />
                <select
                  value={estimateUnit}
                  onChange={(e) => {
                    const u = e.target.value as EstimateUnit;
                    setEstimateUnit(u);
                    recalcEnd(startDate, estimateValue, u);
                  }}
                  className="border border-border bg-surface-subtle px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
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
                onChange={(e) => setProgress(e.target.value)}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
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
                onChange={(e) => {
                  setStartDate(e.target.value);
                  recalcEnd(e.target.value, estimateValue, estimateUnit);
                }}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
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
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                required
              />
            </div>
          </div>

          <p className="text-[11px] text-ink-muted">
            Finish date auto-calculates skipping Saturdays, Sundays
            {holidays.length > 0
              ? ` and ${holidays.length} project holiday(s)`
              : ""}
            .
          </p>

          <div className="flex items-center justify-between border-t border-border pt-4">
            {initial && onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                disabled={submitting}
                className="border border-red-200 bg-surface px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Delete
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
                {submitting ? "Saving..." : initial ? "Save" : "Add sub-task"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
