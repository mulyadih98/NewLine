"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Holiday, HolidayInput } from "@/lib/types";

interface HolidaysPanelProps {
  holidays: Holiday[];
  busy: boolean;
  error?: string | null;
  onAdd: (input: HolidayInput) => void;
  onDelete: (id: string) => void;
}

export function HolidaysPanel({
  holidays,
  busy,
  error,
  onAdd,
  onDelete,
}: HolidaysPanelProps) {
  const [date, setDate] = useState("");
  const [name, setName] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !name.trim()) return;
    onAdd({ date, name: name.trim() });
    setDate("");
    setName("");
  }

  return (
    <div className="mb-4 border border-border bg-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-ink">
            Non-Working Days &amp; Holidays
          </h2>
          <p className="text-[11px] text-ink-muted">
            Saturdays &amp; Sundays are skipped automatically. Add national
            holidays or company leave below.
          </p>
        </div>
      </div>

      {error ? (
        <div className="mb-3 border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mb-3 flex flex-wrap gap-2">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="border border-border bg-surface px-2.5 py-1 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
          required
        />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Holiday name (e.g. Cuti Bersama)"
          className="min-w-[200px] flex-1 border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
          required
        />
        <button
          type="submit"
          disabled={busy || !date || !name.trim()}
          className="inline-flex items-center gap-1 bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Add holiday
        </button>
      </form>

      {holidays.length === 0 ? (
        <p className="text-xs text-ink-muted">No custom holidays added yet.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {holidays.map((h) => (
            <span
              key={h.id}
              className="inline-flex items-center gap-1.5 border border-border bg-surface-subtle px-2 py-1 text-xs text-ink-secondary"
            >
              <span className="font-mono text-[11px] text-ink tabular-nums">
                {h.date}
              </span>
              <span>{h.name}</span>
              <button
                type="button"
                onClick={() => onDelete(h.id)}
                disabled={busy}
                className="text-ink-muted hover:text-red-600"
                aria-label={`Remove ${h.name}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
