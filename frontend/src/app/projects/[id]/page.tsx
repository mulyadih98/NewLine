"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarOff,
  CalendarRange,
  FileText,
  ListTree,
  Plus,
  StickyNote,
} from "lucide-react";
import { AdhocNotesView } from "@/components/adhoc-notes-view";
import { DailyReportView } from "@/components/daily-report-view";
import { HolidaysPanel } from "@/components/holidays-panel";
import { SubTaskFormModal } from "@/components/subtask-form-modal";
import { TaskFormModal } from "@/components/task-form-modal";
import { TimelineView } from "@/components/timeline-view";
import { TopNav } from "@/components/top-nav";
import { WBSTable } from "@/components/wbs-table";
import { api, ApiError, getToken } from "@/lib/api";
import type {
  HolidayInput,
  ProjectNoteInput,
  SubTask,
  SubTaskInput,
  Task,
  TaskInput,
} from "@/lib/types";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const router = useRouter();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"wbs" | "timeline" | "notes" | "report">(
    "wbs"
  );
  const [showHolidays, setShowHolidays] = useState(false);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskModalError, setTaskModalError] = useState<string | null>(null);

  const [subTaskTarget, setSubTaskTarget] = useState<{
    parent: Task;
    subtask: SubTask | null;
  } | null>(null);
  const [subTaskError, setSubTaskError] = useState<string | null>(null);
  const [holidayError, setHolidayError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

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

  const refreshProject = () =>
    queryClient.invalidateQueries({ queryKey: ["project", projectId] });

  const createTaskMutation = useMutation({
    mutationFn: (input: TaskInput) => api.createTask(projectId, input),
    onSuccess: () => {
      setTaskModalOpen(false);
      setTaskModalError(null);
      refreshProject();
    },
    onError: (err) => {
      setTaskModalError(
        err instanceof ApiError ? err.message : "Failed to create task"
      );
    },
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: TaskInput }) =>
      api.updateTask(projectId, taskId, input),
    onSuccess: () => {
      setTaskModalOpen(false);
      setEditingTask(null);
      setTaskModalError(null);
      refreshProject();
    },
    onError: (err) => {
      setTaskModalError(
        err instanceof ApiError ? err.message : "Failed to update task"
      );
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => api.deleteTask(projectId, taskId),
    onSuccess: () => {
      setTaskModalOpen(false);
      setEditingTask(null);
      setTaskModalError(null);
      refreshProject();
    },
    onError: (err) => {
      setTaskModalError(
        err instanceof ApiError ? err.message : "Failed to delete task"
      );
    },
  });

  const createSubTaskMutation = useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: SubTaskInput }) =>
      api.createSubTask(projectId, taskId, input),
    onSuccess: () => {
      setSubTaskTarget(null);
      setSubTaskError(null);
      refreshProject();
    },
    onError: (err) => {
      setSubTaskError(
        err instanceof ApiError ? err.message : "Failed to add sub-task"
      );
    },
  });

  const updateSubTaskMutation = useMutation({
    mutationFn: ({
      taskId,
      subtaskId,
      input,
    }: {
      taskId: string;
      subtaskId: string;
      input: SubTaskInput;
    }) => api.updateSubTask(projectId, taskId, subtaskId, input),
    onSuccess: () => {
      setSubTaskTarget(null);
      setSubTaskError(null);
      refreshProject();
    },
    onError: (err) => {
      setSubTaskError(
        err instanceof ApiError ? err.message : "Failed to update sub-task"
      );
    },
  });

  const deleteSubTaskMutation = useMutation({
    mutationFn: ({
      taskId,
      subtaskId,
    }: {
      taskId: string;
      subtaskId: string;
    }) => api.deleteSubTask(projectId, taskId, subtaskId),
    onSuccess: () => {
      setSubTaskTarget(null);
      setSubTaskError(null);
      refreshProject();
    },
    onError: (err) => {
      setSubTaskError(
        err instanceof ApiError ? err.message : "Failed to delete sub-task"
      );
    },
  });

  const addHolidayMutation = useMutation({
    mutationFn: (input: HolidayInput) => api.createHoliday(projectId, input),
    onSuccess: () => {
      setHolidayError(null);
      refreshProject();
    },
    onError: (err) => {
      setHolidayError(
        err instanceof ApiError ? err.message : "Failed to add holiday"
      );
    },
  });

  const deleteHolidayMutation = useMutation({
    mutationFn: (holidayId: string) => api.deleteHoliday(projectId, holidayId),
    onSuccess: () => {
      setHolidayError(null);
      refreshProject();
    },
    onError: (err) => {
      setHolidayError(
        err instanceof ApiError ? err.message : "Failed to delete holiday"
      );
    },
  });

  const createNoteMutation = useMutation({
    mutationFn: (input: ProjectNoteInput) => api.createNote(projectId, input),
    onSuccess: () => {
      setNoteError(null);
      refreshProject();
    },
    onError: (err) => {
      setNoteError(
        err instanceof ApiError ? err.message : "Failed to add note"
      );
    },
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({
      noteId,
      input,
    }: {
      noteId: string;
      input: ProjectNoteInput;
    }) => api.updateNote(projectId, noteId, input),
    onSuccess: () => {
      setNoteError(null);
      refreshProject();
    },
    onError: (err) => {
      setNoteError(
        err instanceof ApiError ? err.message : "Failed to update note"
      );
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) => api.deleteNote(projectId, noteId),
    onSuccess: () => {
      setNoteError(null);
      refreshProject();
    },
    onError: (err) => {
      setNoteError(
        err instanceof ApiError ? err.message : "Failed to delete note"
      );
    },
  });

  function openNewTask() {
    setEditingTask(null);
    setTaskModalError(null);
    setTaskModalOpen(true);
  }

  function openEditTask(task: Task) {
    setEditingTask(task);
    setTaskModalError(null);
    setTaskModalOpen(true);
  }

  function handleSaveTask(input: TaskInput) {
    if (editingTask) {
      updateTaskMutation.mutate({ taskId: editingTask.id, input });
    } else {
      createTaskMutation.mutate(input);
    }
  }

  function handleToggleSubTaskDone(task: Task, st: SubTask) {
    const nextDone = !(st.is_done || st.progress >= 100);
    updateSubTaskMutation.mutate({
      taskId: task.id,
      subtaskId: st.id,
      input: {
        title: st.title,
        is_done: nextDone,
        progress: nextDone ? 100 : 0,
        estimate_value: st.estimate_value,
        estimate_unit: st.estimate_unit,
        start_date: st.start_date || task.start_date,
        end_date: st.end_date || task.end_date,
        sort_order: st.sort_order,
      },
    });
  }

  const project = detailQuery.data?.project;
  const tasks = detailQuery.data?.tasks ?? [];
  const holidays = detailQuery.data?.holidays ?? [];
  const notes = detailQuery.data?.notes ?? [];
  const openNotesCount = notes.filter((n) => !n.is_resolved).length;
  const timeline = detailQuery.data?.timeline ?? {
    start_date: "",
    end_date: "",
    total_span_days: 0,
    total_tasks: 0,
    done_tasks: 0,
    total_estimate_hours: 0,
    total_estimate_days: 0,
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex border border-border bg-surface">
              <button
                type="button"
                onClick={() => setTab("wbs")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${
                  tab === "wbs"
                    ? "bg-surface-muted text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <ListTree className="h-3.5 w-3.5" />
                WBS ({tasks.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("timeline")}
                className={`inline-flex items-center gap-1.5 border-l border-border px-3 py-1.5 text-xs font-medium ${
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
                onClick={() => setTab("notes")}
                className={`inline-flex items-center gap-1.5 border-l border-border px-3 py-1.5 text-xs font-medium ${
                  tab === "notes"
                    ? "bg-surface-muted text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" />
                Ad-hoc{openNotesCount > 0 ? ` (${openNotesCount})` : ""}
              </button>
              <button
                type="button"
                onClick={() => setTab("report")}
                className={`inline-flex items-center gap-1.5 border-l border-border px-3 py-1.5 text-xs font-medium ${
                  tab === "report"
                    ? "bg-surface-muted text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Report
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHolidays((v) => !v)}
              className={`inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs font-medium ${
                showHolidays
                  ? "bg-surface-muted text-ink"
                  : "bg-surface text-ink-secondary hover:bg-surface-muted"
              }`}
            >
              <CalendarOff className="h-3.5 w-3.5" />
              Holidays{holidays.length > 0 ? ` (${holidays.length})` : ""}
            </button>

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

        {showHolidays ? (
          <HolidaysPanel
            holidays={holidays}
            busy={
              addHolidayMutation.isPending || deleteHolidayMutation.isPending
            }
            error={holidayError}
            onAdd={(input) => addHolidayMutation.mutate(input)}
            onDelete={(id) => deleteHolidayMutation.mutate(id)}
          />
        ) : null}

        {detailQuery.isLoading ? (
          <div className="border border-border bg-surface p-6 text-xs text-ink-muted">
            Loading project...
          </div>
        ) : detailQuery.isError ? (
          <div className="border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : "Failed to load project"}
          </div>
        ) : tab === "wbs" ? (
          <WBSTable
            tasks={tasks}
            summary={timeline}
            onEditTask={openEditTask}
            onAddSubTask={(parent) => {
              setSubTaskError(null);
              setSubTaskTarget({ parent, subtask: null });
            }}
            onEditSubTask={(parent, subtask) => {
              setSubTaskError(null);
              setSubTaskTarget({ parent, subtask });
            }}
            onToggleSubTaskDone={handleToggleSubTaskDone}
          />
        ) : tab === "timeline" ? (
          <TimelineView
            tasks={tasks}
            holidays={holidays}
            summary={timeline}
            onSelectTask={openEditTask}
            onSelectSubTask={(parent, subtask) => {
              setSubTaskError(null);
              setSubTaskTarget({ parent, subtask });
            }}
          />
        ) : tab === "notes" ? (
          <AdhocNotesView
            notes={notes}
            busy={
              createNoteMutation.isPending ||
              updateNoteMutation.isPending ||
              deleteNoteMutation.isPending
            }
            error={noteError}
            onCreate={(input) => createNoteMutation.mutate(input)}
            onUpdate={(noteId, input) =>
              updateNoteMutation.mutate({ noteId, input })
            }
            onDelete={(noteId) => deleteNoteMutation.mutate(noteId)}
          />
        ) : (
          <DailyReportView projectId={projectId} />
        )}
      </main>

      {taskModalOpen ? (
        <TaskFormModal
          initial={editingTask}
          holidays={holidays}
          submitting={
            createTaskMutation.isPending ||
            updateTaskMutation.isPending ||
            deleteTaskMutation.isPending
          }
          serverError={taskModalError}
          onClose={() => {
            setTaskModalOpen(false);
            setEditingTask(null);
            setTaskModalError(null);
          }}
          onSubmit={handleSaveTask}
          onDelete={
            editingTask
              ? () => deleteTaskMutation.mutate(editingTask.id)
              : undefined
          }
        />
      ) : null}

      {subTaskTarget ? (
        <SubTaskFormModal
          parentTitle={subTaskTarget.parent.title}
          parentStartDate={subTaskTarget.parent.start_date}
          initial={subTaskTarget.subtask}
          holidays={holidays}
          submitting={
            createSubTaskMutation.isPending ||
            updateSubTaskMutation.isPending ||
            deleteSubTaskMutation.isPending
          }
          serverError={subTaskError}
          onClose={() => {
            setSubTaskTarget(null);
            setSubTaskError(null);
          }}
          onSubmit={(input) => {
            if (subTaskTarget.subtask) {
              updateSubTaskMutation.mutate({
                taskId: subTaskTarget.parent.id,
                subtaskId: subTaskTarget.subtask.id,
                input,
              });
            } else {
              createSubTaskMutation.mutate({
                taskId: subTaskTarget.parent.id,
                input: {
                  ...input,
                  sort_order: subTaskTarget.parent.subtasks?.length ?? 0,
                },
              });
            }
          }}
          onDelete={
            subTaskTarget.subtask
              ? () =>
                  deleteSubTaskMutation.mutate({
                    taskId: subTaskTarget.parent.id,
                    subtaskId: subTaskTarget.subtask!.id,
                  })
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
