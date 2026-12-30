"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { NoteTag, ProjectNote, ProjectNoteInput } from "@/lib/types";

interface AdhocNotesViewProps {
  notes: ProjectNote[];
  busy: boolean;
  error?: string | null;
  onCreate: (input: ProjectNoteInput) => void;
  onUpdate: (noteId: string, input: ProjectNoteInput) => void;
  onDelete: (noteId: string) => void;
}

const TAG_META: Record<NoteTag, { label: string; badgeClass: string }> = {
  fix: {
    label: "FIX",
    badgeClass: "border-red-200 bg-red-50 text-red-700",
  },
  blocker: {
    label: "BLOCKER",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  adhoc: {
    label: "ADHOC",
    badgeClass: "border-blue-200 bg-accent-subtle text-accent",
  },
  note: {
    label: "NOTE",
    badgeClass: "border-border bg-surface-subtle text-ink-secondary",
  },
};

export function AdhocNotesView({
  notes,
  busy,
  error,
  onCreate,
  onUpdate,
  onDelete,
}: AdhocNotesViewProps) {
  const [tag, setTag] = useState<NoteTag>("fix");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "resolved">("all");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onCreate({
      tag,
      title: trimmed,
      body: body.trim(),
      is_resolved: false,
    });
    setTitle("");
    setBody("");
  }

  const filtered = notes.filter((n) => {
    if (filter === "open") return !n.is_resolved;
    if (filter === "resolved") return n.is_resolved;
    return true;
  });

  const openCount = notes.filter((n) => !n.is_resolved).length;
  const resolvedCount = notes.length - openCount;

  return (
    <div className="space-y-4">
      {/* Quick-add bar */}
      <form
        onSubmit={handleSubmit}
        className="border border-border bg-surface p-4"
      >
        <div className="mb-2 text-xs font-semibold text-ink">
          Quick Ad-hoc / Project Note
        </div>

        {error ? (
          <div className="mb-3 border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value as NoteTag)}
            className="border border-border bg-surface-subtle px-2.5 py-1.5 font-mono text-xs font-medium text-ink focus:border-accent focus:outline-none"
          >
            <option value="fix">fix</option>
            <option value="adhoc">adhoc</option>
            <option value="note">note</option>
            <option value="blocker">blocker</option>
          </select>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. fix - login redirect issue"
            className="min-w-[220px] flex-1 border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            required
          />

          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Optional detail or context..."
            className="min-w-[200px] flex-1 border border-border bg-surface px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
          />

          <button
            type="submit"
            disabled={busy || !title.trim()}
            className="inline-flex items-center gap-1 bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </form>

      {/* Filter & List */}
      <div className="border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2 text-xs">
          <div className="flex items-center gap-1">
            {(
              [
                { id: "all", label: `All (${notes.length})` },
                { id: "open", label: `Open (${openCount})` },
                { id: "resolved", label: `Resolved (${resolvedCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-2.5 py-1 text-xs font-medium ${
                  filter === item.id
                    ? "border border-border bg-surface text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            {openCount} open
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink">
              {notes.length === 0
                ? "No ad-hoc items or notes yet"
                : "No items in this filter"}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Track quick fixes, blockers, or project notes without adding them
              to the timeline.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((note) => {
              const meta = TAG_META[note.tag] ?? TAG_META.adhoc;
              return (
                <li
                  key={note.id}
                  className="flex items-start justify-between gap-4 px-4 py-3 hover:bg-surface-subtle"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={note.is_resolved}
                      onChange={() =>
                        onUpdate(note.id, {
                          tag: note.tag,
                          title: note.title,
                          body: note.body,
                          is_resolved: !note.is_resolved,
                        })
                      }
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-accent"
                      aria-label={`Mark ${note.title} resolved`}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`border px-1.5 py-0.5 font-mono text-[10px] font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span
                          className={`text-sm font-medium ${
                            note.is_resolved
                              ? "text-ink-muted line-through"
                              : "text-ink"
                          }`}
                        >
                          {note.title}
                        </span>
                      </div>
                      {note.body ? (
                        <p className="mt-1 text-xs text-ink-muted">
                          {note.body}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="hidden font-mono text-[11px] text-ink-muted tabular-nums sm:inline">
                      {note.created_at.slice(0, 10)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDelete(note.id)}
                      disabled={busy}
                      className="p-1 text-ink-muted hover:text-red-600"
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
