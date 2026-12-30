"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { DailyReportView } from "@/components/daily-report-view";
import { TopNav } from "@/components/top-nav";
import { api, ApiError, getToken } from "@/lib/api";

export default function GlobalDailyReportPage() {
  const router = useRouter();

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
    }
  }, [router]);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api.me(),
    retry: false,
  });

  useEffect(() => {
    if (meQuery.error instanceof ApiError && meQuery.error.status === 401) {
      router.replace("/login");
    }
  }, [meQuery.error, router]);

  return (
    <div className="min-h-screen bg-surface-subtle">
      <TopNav user={meQuery.data?.user} breadcrumb="Daily Report" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <Link
            href="/projects"
            className="mb-1.5 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3 w-3" />
            All projects
          </Link>
          <h1 className="text-base font-semibold text-ink">
            Daily Report — All Projects
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Summary of completed work, scheduled tasks, and ad-hoc fixes across
            every project.
          </p>
        </div>

        <DailyReportView />
      </main>
    </div>
  );
}
