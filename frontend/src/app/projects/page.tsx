"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { TopNav } from "@/components/top-nav";
import { api, ApiError, getToken } from "@/lib/api";

export default function ProjectsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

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

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.listProjects(),
  });

  useEffect(() => {
    if (
      (meQuery.error instanceof ApiError && meQuery.error.status === 401) ||
      (projectsQuery.error instanceof ApiError &&
        projectsQuery.error.status === 401)
    ) {
      router.replace("/login");
    }
  }, [meQuery.error, projectsQuery.error, router]);

  const createMutation = useMutation({
    mutationFn: () => api.createProject({ name, description }),
    onSuccess: (data) => {
      setName("");
      setDescription("");
      setFormError(null);
      setShowForm(false);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/projects/${data.project.id}`);
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError ? err.message : "Failed to create project"
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Project name is required");
      return;
    }
    createMutation.mutate();
  }

  const projects = projectsQuery.data?.projects ?? [];

  return (
    <div className="min-h-screen bg-surface-subtle">
      <TopNav user={meQuery.data?.user} breadcrumb="Projects" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-ink">Projects</h1>
            <p className="text-xs text-ink-muted">
              Select a project to manage tasks and view its timeline breakdown.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            New project
          </button>
        </div>

        {showForm ? (
          <form
            onSubmit={handleCreate}
            className="mb-5 border border-border bg-surface p-4"
          >
            <div className="mb-3 text-xs font-semibold text-ink">
              Create Project
            </div>
            {formError ? (
              <div className="mb-3 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Q1 Platform Migration"
                  className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short scope or objective"
                  className="w-full border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
              >
                {createMutation.isPending ? "Creating..." : "Create"}
              </button>
            </div>
          </form>
        ) : null}

        {projectsQuery.isLoading ? (
          <div className="border border-border bg-surface p-6 text-xs text-ink-muted">
            Loading projects...
          </div>
        ) : projectsQuery.isError ? (
          <div className="border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {projectsQuery.error instanceof ApiError
              ? projectsQuery.error.message
              : "Failed to load projects"}
          </div>
        ) : projects.length === 0 ? (
          <div className="border border-border bg-surface px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink">No projects yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              Create your first project to start adding tasks and tracking
              timelines.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border border border-border bg-surface">
            {projects.map((project) => (
              <div
                key={project.id}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-subtle"
              >
                <Link
                  href={`/projects/${project.id}`}
                  className="min-w-0 flex-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-ink">
                      {project.name}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  </div>
                  {project.description ? (
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {project.description}
                    </p>
                  ) : null}
                </Link>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="hidden font-mono text-[11px] text-ink-muted tabular-nums sm:inline">
                    {project.created_at.slice(0, 10)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete project "${project.name}" and all its tasks?`
                        )
                      ) {
                        deleteMutation.mutate(project.id);
                      }
                    }}
                    className="p-1 text-ink-muted hover:text-red-600"
                    title="Delete project"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
