"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarRange, List, Plus } from "lucide-react";
import { TaskFormModal } from "@/components/task-form-modal";
import { TimelineView } from "@/components/timeline-view";
import { TopNav } from "@/components/top-nav";
import { api, ApiError, getToken } from "@/lib/api";
import { formatEstimate, statusMeta } from "@/lib/timeline";
import type { Task, TaskInput } from "@/lib/types";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const router = useRouter();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"timeline" | "list">("timeline");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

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

  const detailQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.getProject(projectId),
    enabled: Boolean(projectId),
  });

  useEffect(() => {
    if (
      detailQuery.error instanceof ApiError &&
      detailQuery.error.status === 401
    ) {
      router.replace("/login");
    }
  }, [detailQuery.error, router]);

  const createTaskMutation = useMutation({
    mutationFn: (input: TaskInput) => api.createTask(projectId, input),
    onSuccess: () => {
      setModalOpen(false);
      setModalError(null);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    },
    onError: (err) => {
      setModalError(
        err instanceof ApiError ? err.message : "Failed to create task"
      );
    },
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: TaskInput }) =>
      api.updateTask(projectId, taskId, input),
    onSuccess: () => {
      setModalOpen(false);
      setEditingTask(null);
      setModalError(null);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    },
    onError: (err) => {
      setModalError(
        err instanceof ApiError ? err.message : "Failed to update task"
      );
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => api.deleteTask(projectId, taskId),
    onSuccess: () => {
      setModalOpen(false);
      setEditingTask(null);
      setModalError(null);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    },
    onError: (err) => {
      setModalError(
        err instanceof ApiError ? err.message : "Failed to delete task"
      );
    },
  });

  function openNewTask() {
    setEditingTask(null);
    setModalError(null);
    setModalOpen(true);
  }

  function openEditTask(task: Task) {
    setEditingTask(task);
    setModalError(null);
    setModalOpen(true);
  }

  function handleSaveTask(input: TaskInput) {
    if (editingTask) {
      updateTaskMutation.mutate({ taskId: editingTask.id, input });
    } else {
      createTaskMutation.mutate(input);
    }
  }

  const project = detailQuery.data?.project;
  const tasks = detailQuery.data?.tasks ?? [];
  const timeline = detailQuery.data?.timeline ?? {
    start_date: "",
    end_date: "",
    total_span_days: 0,
    total_tasks: 0,
    done_tasks: 0,
    total_estimate_hours: 0,
  };

  return (
    <div className="min-h-screen bg-surface-subtle">
      <TopNav
        user={meQuery.data?.user}
        breadcrumb={project?.name ?? "Project"}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              href="/projects"
              className="mb-1.5 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3 w-3" />
              All projects
            </Link>
            <h1 className="text-base font-semibold text-ink">
              {project?.name ?? "Loading..."}
            </h1>
            {project?.description ? (
              <p className="mt-0.5 text-xs text-ink-muted">
                {project.description}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex border border-border bg-surface">
              <button
                type="button"
                onClick={() => setTab("timeline")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${
                  tab === "timeline"
                    ? "bg-surface-muted text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                Timeline
              </button>
              <button
                type="button"
                onClick={() => setTab("list")}
                className={`inline-flex items-center gap-1.5 border-l border-border px-3 py-1.5 text-xs font-medium ${
                  tab === "list"
                    ? "bg-surface-muted text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Tasks ({tasks.length})
              </button>
            </div>

            <button
              type="button"
              onClick={openNewTask}
              className="inline-flex items-center gap-1.5 bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Add task
            </button>
          </div>
        </div>

        {detailQuery.isLoading ? (
          <div className="border border-border bg-surface p-6 text-xs text-ink-muted">
            Loading project timeline...
          </div>
        ) : detailQuery.isError ? (
          <div className="border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : "Failed to load project"}
          </div>
        ) : tab === "timeline" ? (
          <TimelineView
            tasks={tasks}
            summary={timeline}
            onSelectTask={openEditTask}
          />
        ) : tasks.length === 0 ? (
          <div className="border border-border bg-surface px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink">No tasks yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              Click &ldquo;Add task&rdquo; to break down this project.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-border bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-[11px] font-medium text-ink-muted">
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Actions</th>
                  <th className="px-4 py-2.5">Estimate</th>
                  <th className="px-4 py-2.5">Schedule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tasks.map((task) => {
                  const meta = statusMeta(task.status);
                  return (
                    <tr
                      key={task.id}
                      onClick={() => openEditTask(task)}
                      className="cursor-pointer hover:bg-surface-subtle"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-ink">{task.title}</div>
                        {task.description ? (
                          <div className="mt-0.5 line-clamp-1 text-ink-muted">
                            {task.description}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                          <span
                            className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                          />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink-muted tabular-nums whitespace-nowrap">
                        {task.subtask_total > 0
                          ? `${task.subtask_done}/${task.subtask_total}`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink-secondary tabular-nums whitespace-nowrap">
                        {formatEstimate(task.estimate_value, task.estimate_unit)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink-muted tabular-nums whitespace-nowrap">
                        {task.start_date} → {task.end_date}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {modalOpen ? (
        <TaskFormModal
          projectId={projectId}
          initial={editingTask}
          submitting={
            createTaskMutation.isPending ||
            updateTaskMutation.isPending ||
            deleteTaskMutation.isPending
          }
          serverError={modalError}
          onClose={() => {
            setModalOpen(false);
            setEditingTask(null);
            setModalError(null);
          }}
          onSubmit={handleSaveTask}
          onDelete={
            editingTask
              ? () => deleteTaskMutation.mutate(editingTask.id)
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
