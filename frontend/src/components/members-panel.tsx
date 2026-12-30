"use client";

import { useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import type { MemberRole, ProjectMember } from "@/lib/types";

interface MembersPanelProps {
  members: ProjectMember[];
  currentRole: MemberRole;
  busy: boolean;
  error?: string | null;
  onInvite: (email: string) => void;
  onRemove: (userId: string) => void;
}

export function MembersPanel({
  members,
  currentRole,
  busy,
  error,
  onInvite,
  onRemove,
}: MembersPanelProps) {
  const [email, setEmail] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    onInvite(trimmed);
    setEmail("");
  }

  return (
    <div className="mb-4 border border-border bg-surface p-4">
      <div className="mb-2">
        <h2 className="text-xs font-semibold text-ink">Project Members</h2>
        <p className="text-[11px] text-ink-muted">
          Only invited members can view and collaborate on this project. Invite
          registered teammates by email.
        </p>
      </div>

      {error ? (
        <div className="mb-3 border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mb-3 flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="teammate@company.local"
          className="min-w-[220px] flex-1 border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
          required
        />
        <button
          type="submit"
          disabled={busy || !email.trim()}
          className="inline-flex items-center gap-1 bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Invite
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {members.map((m) => (
          <span
            key={m.user_id}
            className="inline-flex items-center gap-1.5 border border-border bg-surface-subtle px-2.5 py-1 text-xs text-ink-secondary"
          >
            <span className="font-medium text-ink">{m.name}</span>
            <span className="text-[11px] text-ink-muted">{m.email}</span>
            <span className="border border-border bg-surface px-1 py-0.5 font-mono text-[10px] uppercase text-ink-muted">
              {m.role}
            </span>
            {currentRole === "owner" && m.role !== "owner" ? (
              <button
                type="button"
                onClick={() => onRemove(m.user_id)}
                disabled={busy}
                className="text-ink-muted hover:text-red-600"
                title={`Remove ${m.name}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}
