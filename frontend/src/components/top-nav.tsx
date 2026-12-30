"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { clearToken } from "@/lib/api";
import type { User } from "@/lib/types";

export function TopNav({
  user,
  breadcrumb,
}: {
  user?: User;
  breadcrumb?: string;
}) {
  const router = useRouter();

  function handleLogout() {
    clearToken();
    router.replace("/login");
  }

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2 text-sm">
          <Link
            href="/projects"
            className="font-semibold tracking-tight text-ink hover:text-accent"
          >
            NewLine
          </Link>
          {breadcrumb ? (
            <>
              <span className="text-border-strong">/</span>
              <span className="truncate font-medium text-ink-secondary">
                {breadcrumb}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-4">
          <Link
            href="/report"
            className="text-xs font-medium text-ink-secondary hover:text-accent"
          >
            Daily Report
          </Link>
          {user ? (
            <span className="hidden text-xs text-ink-muted sm:inline">
              {user.name} <span className="text-border-strong">·</span>{" "}
              {user.email}
            </span>
          ) : null}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
