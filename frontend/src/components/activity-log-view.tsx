"use client";

import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";

const ACTION_LABELS: Record<string, string> = {
  project_created: "created project",
  member_added: "invited member",
  member_removed: "removed member",
  column_created: "added column",
  column_deleted: "deleted column",
  task_created: "created task",
  task_updated: "updated task",
  task_deleted: "deleted task",
  subtask_created: "added sub-task",
  subtask_updated: "updated sub-task",
  comment_added: "commented",
  note_created: "added ad-hoc note",
  note_resolved: "resolved ad-hoc note",
  flowchart_saved: "saved flowchart",
};

export function ActivityLogView({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["activities", projectId],
    queryFn: () => api.listActivities(projectId),
  });

  if (query.isLoading) {
    return (
      <div className="border border-border bg-surface p-6 text-xs text-ink-muted">
        Loading activity log...
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="border border-red-200 bg-red-50 p-4 text-xs text-red-700">
        {query.error instanceof ApiError
          ? query.error.message
          : "Failed to load activity log"}
      </div>
    );
  }

  const activities = query.data?.activities ?? [];
  if (activities.length === 0) {
    return (
      <div className="border border-border bg-surface px-6 py-10 text-center text-xs text-ink-muted">
        No activity recorded yet.
      </div>
    );
  }

  return (
    <div className="border border-border bg-surface">
      <ul className="divide-y divide-border">
        {activities.map((a) => (
          <li
            key={a.id}
            className="flex items-start justify-between gap-4 px-4 py-2.5 text-xs"
          >
            <div className="min-w-0">
              <span className="font-semibold text-ink">{a.user_name}</span>{" "}
              <span className="text-ink-muted">
                {ACTION_LABELS[a.action] ?? a.action}
              </span>{" "}
              {a.target_title ? (
                <span className="font-medium text-ink">{a.target_title}</span>
              ) : null}
              {a.detail ? (
                <span className="ml-1.5 font-mono text-[11px] text-ink-muted">
                  ({a.detail})
                </span>
              ) : null}
            </div>
            <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
              {a.created_at.slice(0, 16).replace("T", " ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
