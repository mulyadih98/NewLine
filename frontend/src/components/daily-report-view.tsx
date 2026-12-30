"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Download } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatISODate, todayISO } from "@/lib/timeline";

function offsetDateISO(daysDelta: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysDelta);
  return formatISODate(d);
}

function currentMonthBounds(): { first: string; last: string } {
  const now = new Date();
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const last = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)
  );
  return { first: formatISODate(first), last: formatISODate(last) };
}

export function DailyReportView({ projectId }: { projectId?: string }) {
  const month = currentMonthBounds();
  const [date, setDate] = useState(todayISO);
  const [assigneeId, setAssigneeId] = useState("");
  const [copied, setCopied] = useState(false);

  const [tsFrom, setTsFrom] = useState(month.first);
  const [tsTo, setTsTo] = useState(month.last);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const reportQuery = useQuery({
    queryKey: ["daily-report", projectId ?? "global", date, assigneeId],
    queryFn: () =>
      projectId
        ? api.getProjectDailyReport(projectId, date, assigneeId || undefined)
        : api.getGlobalDailyReport(date, assigneeId || undefined),
  });

  const report = reportQuery.data?.report;
  const members = reportQuery.data?.members ?? [];

  async function handleCopy() {
    if (!report?.plain_text) return;
    try {
      await navigator.clipboard.writeText(report.plain_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for non-HTTPS local contexts
      const ta = document.createElement("textarea");
      ta.value = report.plain_text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleExportXLSX() {
    setExportError(null);
    if (tsTo < tsFrom) {
      setExportError("End date cannot be earlier than start date");
      return;
    }
    setExporting(true);
    try {
      await api.downloadTimesheetXLSX({
        projectId,
        from: tsFrom,
        to: tsTo,
        assigneeId: assigneeId || undefined,
      });
    } catch (err) {
      setExportError(
        err instanceof ApiError ? err.message : "Failed to export timesheet"
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Timesheet Export Bar */}
      <div className="border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-ink">
              Export Timesheet (.xlsx)
            </span>
            <span className="text-ink-muted">Period</span>
            <input
              type="date"
              value={tsFrom}
              onChange={(e) => setTsFrom(e.target.value)}
              className="border border-border bg-surface px-2 py-1 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
            />
            <span className="text-ink-muted">to</span>
            <input
              type="date"
              value={tsTo}
              onChange={(e) => setTsTo(e.target.value)}
              className="border border-border bg-surface px-2 py-1 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportXLSX}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 border border-border-strong bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : "Download Excel (.xlsx)"}
          </button>
        </div>
        {exportError ? (
          <div className="mt-2 border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
            {exportError}
          </div>
        ) : null}
      </div>

      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-ink-secondary">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="border border-border bg-surface px-2.5 py-1 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setDate(todayISO())}
            className="border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setDate(offsetDateISO(-1))}
            className="border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            Yesterday
          </button>

          {members.length > 0 ? (
            <select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="border border-border bg-surface-subtle px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="">All members</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          disabled={!report}
          className="inline-flex items-center gap-1.5 bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Report
            </>
          )}
        </button>
      </div>

      {reportQuery.isLoading ? (
        <div className="border border-border bg-surface p-6 text-xs text-ink-muted">
          Generating daily report...
        </div>
      ) : reportQuery.isError ? (
        <div className="border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {reportQuery.error instanceof ApiError
            ? reportQuery.error.message
            : "Failed to load daily report"}
        </div>
      ) : report ? (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Completed */}
            <section className="border border-border bg-surface">
              <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  Completed
                </span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {report.completed.length}
                </span>
              </div>
              {report.completed.length === 0 ? (
                <p className="px-4 py-6 text-xs text-ink-muted">
                  No completed items on this date.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {report.completed.map((it, idx) => (
                    <li key={`${it.title}-${idx}`} className="px-4 py-2.5 text-xs">
                      {!projectId ? (
                        <div className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                          {it.project_name}
                        </div>
                      ) : null}
                      <div className="font-medium text-ink">
                        {it.parent_title ? (
                          <>
                            <span className="text-ink-muted">
                              {it.parent_title} /{" "}
                            </span>
                            {it.title}
                          </>
                        ) : (
                          it.title
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                        100% · {it.duration}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* In Progress / Scheduled */}
            <section className="border border-border bg-surface">
              <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-accent" />
                  In Progress / Scheduled
                </span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {report.in_progress.length}
                </span>
              </div>
              {report.in_progress.length === 0 ? (
                <p className="px-4 py-6 text-xs text-ink-muted">
                  Nothing scheduled on this date.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {report.in_progress.map((it, idx) => (
                    <li key={`${it.title}-${idx}`} className="px-4 py-2.5 text-xs">
                      {!projectId ? (
                        <div className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                          {it.project_name}
                        </div>
                      ) : null}
                      <div className="font-medium text-ink">
                        {it.parent_title ? (
                          <>
                            <span className="text-ink-muted">
                              {it.parent_title} /{" "}
                            </span>
                            {it.title}
                          </>
                        ) : (
                          it.title
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                        {it.progress}% · {it.duration} · {it.start_date} →{" "}
                        {it.end_date}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Ad-hoc & Notes */}
            <section className="border border-border bg-surface">
              <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Ad-hoc &amp; Notes
                </span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {report.adhoc.length}
                </span>
              </div>
              {report.adhoc.length === 0 ? (
                <p className="px-4 py-6 text-xs text-ink-muted">
                  No ad-hoc items or notes for this date.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {report.adhoc.map((n, idx) => (
                    <li key={`${n.title}-${idx}`} className="px-4 py-2.5 text-xs">
                      {!projectId ? (
                        <div className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                          {n.project_name}
                        </div>
                      ) : null}
                      <div className="flex items-center gap-1.5">
                        <span className="border border-border bg-surface-subtle px-1 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                          {n.tag}
                        </span>
                        <span
                          className={`font-medium ${
                            n.is_resolved
                              ? "text-ink-muted line-through"
                              : "text-ink"
                          }`}
                        >
                          {n.title}
                        </span>
                      </div>
                      {n.body ? (
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {n.body}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Ready-to-share plain text preview */}
          <div className="border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink">
              <span>Text Preview (WhatsApp / Slack / Email)</span>
              <span className="font-mono text-[11px] text-ink-muted">
                {report.date}
              </span>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-ink-secondary">
              {report.plain_text}
            </pre>
          </div>
        </>
      ) : null}
    </div>
  );
}
