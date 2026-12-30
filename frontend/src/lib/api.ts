import type {
  DailyReport,
  Flowchart,
  Holiday,
  HolidayInput,
  KanbanColumn,
  KanbanColumnInput,
  MemberRole,
  Project,
  ProjectActivity,
  ProjectInput,
  ProjectMember,
  ProjectNote,
  ProjectNoteInput,
  SubTask,
  SubTaskInput,
  SubTaskProgress,
  Task,
  TaskComment,
  TaskInput,
  TimelineSummary,
  User,
} from "./types";

// Empty string = same-origin (/api/v1/*), proxied by Next.js rewrites to Go backend.
const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";

const TOKEN_KEY = "newline_token";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (requireAuth) {
    const token = getToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError("Cannot reach NewLine API server", 0);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && requireAuth) {
      clearToken();
    }
    throw new ApiError(
      typeof data.error === "string" ? data.error : `Request failed (${res.status})`,
      res.status
    );
  }

  return data as T;
}

export const api = {
  register(body: { name: string; email: string; password: string }) {
    return request<{ token: string; user: User }>(
      "/api/v1/auth/register",
      { method: "POST", body: JSON.stringify(body) },
      false
    );
  },

  login(body: { email: string; password: string }) {
    return request<{ token: string; user: User }>(
      "/api/v1/auth/login",
      { method: "POST", body: JSON.stringify(body) },
      false
    );
  },

  me() {
    return request<{ user: User }>("/api/v1/auth/me");
  },

  listProjects() {
    return request<{ projects: Project[] }>("/api/v1/projects");
  },

  createProject(input: ProjectInput) {
    return request<{ project: Project }>("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getProject(projectId: string) {
    return request<{
      project: Project;
      role: MemberRole;
      tasks: Task[];
      holidays: Holiday[];
      notes: ProjectNote[];
      members: ProjectMember[];
      columns: KanbanColumn[];
      timeline: TimelineSummary;
    }>(`/api/v1/projects/${projectId}`);
  },

  deleteProject(projectId: string) {
    return request<void>(`/api/v1/projects/${projectId}`, {
      method: "DELETE",
    });
  },

  addMember(projectId: string, email: string) {
    return request<{ member: ProjectMember }>(
      `/api/v1/projects/${projectId}/members`,
      { method: "POST", body: JSON.stringify({ email }) }
    );
  },

  removeMember(projectId: string, userId: string) {
    return request<void>(`/api/v1/projects/${projectId}/members/${userId}`, {
      method: "DELETE",
    });
  },

  createColumn(projectId: string, input: KanbanColumnInput) {
    return request<{ column: KanbanColumn }>(
      `/api/v1/projects/${projectId}/columns`,
      { method: "POST", body: JSON.stringify(input) }
    );
  },

  updateColumn(projectId: string, columnId: string, input: KanbanColumnInput) {
    return request<{ column: KanbanColumn }>(
      `/api/v1/projects/${projectId}/columns/${columnId}`,
      { method: "PUT", body: JSON.stringify(input) }
    );
  },

  deleteColumn(projectId: string, columnId: string) {
    return request<void>(`/api/v1/projects/${projectId}/columns/${columnId}`, {
      method: "DELETE",
    });
  },

  createTask(projectId: string, input: TaskInput) {
    return request<{ task: Task }>(`/api/v1/projects/${projectId}/tasks`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateTask(projectId: string, taskId: string, input: TaskInput) {
    return request<{ task: Task }>(
      `/api/v1/projects/${projectId}/tasks/${taskId}`,
      { method: "PUT", body: JSON.stringify(input) }
    );
  },

  deleteTask(projectId: string, taskId: string) {
    return request<void>(`/api/v1/projects/${projectId}/tasks/${taskId}`, {
      method: "DELETE",
    });
  },

  listSubTasks(projectId: string, taskId: string) {
    return request<{ subtasks: SubTask[]; progress: SubTaskProgress }>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/subtasks`
    );
  },

  createSubTask(projectId: string, taskId: string, input: SubTaskInput) {
    return request<{ subtask: SubTask }>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/subtasks`,
      { method: "POST", body: JSON.stringify(input) }
    );
  },

  updateSubTask(
    projectId: string,
    taskId: string,
    subtaskId: string,
    input: SubTaskInput
  ) {
    return request<{ subtask: SubTask }>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`,
      { method: "PUT", body: JSON.stringify(input) }
    );
  },

  deleteSubTask(projectId: string, taskId: string, subtaskId: string) {
    return request<void>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`,
      { method: "DELETE" }
    );
  },

  listTaskComments(projectId: string, taskId: string) {
    return request<{ comments: TaskComment[] }>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/comments`
    );
  },

  createTaskComment(projectId: string, taskId: string, body: string) {
    return request<{ comment: TaskComment }>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/comments`,
      { method: "POST", body: JSON.stringify({ body }) }
    );
  },

  listActivities(projectId: string) {
    return request<{ activities: ProjectActivity[] }>(
      `/api/v1/projects/${projectId}/activities`
    );
  },

  createHoliday(projectId: string, input: HolidayInput) {
    return request<{ holiday: Holiday }>(
      `/api/v1/projects/${projectId}/holidays`,
      { method: "POST", body: JSON.stringify(input) }
    );
  },

  deleteHoliday(projectId: string, holidayId: string) {
    return request<void>(`/api/v1/projects/${projectId}/holidays/${holidayId}`, {
      method: "DELETE",
    });
  },

  createNote(projectId: string, input: ProjectNoteInput) {
    return request<{ note: ProjectNote }>(`/api/v1/projects/${projectId}/notes`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateNote(projectId: string, noteId: string, input: ProjectNoteInput) {
    return request<{ note: ProjectNote }>(
      `/api/v1/projects/${projectId}/notes/${noteId}`,
      { method: "PUT", body: JSON.stringify(input) }
    );
  },

  deleteNote(projectId: string, noteId: string) {
    return request<void>(`/api/v1/projects/${projectId}/notes/${noteId}`, {
      method: "DELETE",
    });
  },

  getProjectDailyReport(projectId: string, date: string, assigneeId?: string) {
    const q = new URLSearchParams({ date });
    if (assigneeId) q.set("assignee_id", assigneeId);
    return request<{ report: DailyReport; members: ProjectMember[] }>(
      `/api/v1/projects/${projectId}/report?${q.toString()}`
    );
  },

  getGlobalDailyReport(date: string, assigneeId?: string) {
    const q = new URLSearchParams({ date });
    if (assigneeId) q.set("assignee_id", assigneeId);
    return request<{ report: DailyReport; members: ProjectMember[] }>(
      `/api/v1/report/daily?${q.toString()}`
    );
  },

  async downloadTimesheetXLSX(opts: {
    projectId?: string;
    from: string;
    to: string;
    assigneeId?: string;
  }) {
    const q = new URLSearchParams({ from: opts.from, to: opts.to });
    if (opts.assigneeId) q.set("assignee_id", opts.assigneeId);

    const path = opts.projectId
      ? `/api/v1/projects/${opts.projectId}/timesheet.xlsx?${q.toString()}`
      : `/api/v1/timesheet.xlsx?${q.toString()}`;

    const headers = new Headers();
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let res: Response;
    try {
      res = await fetch(`${API_BASE}${path}`, { headers });
    } catch {
      throw new ApiError("Cannot reach NewLine API server", 0);
    }

    if (!res.ok) {
      if (res.status === 401) clearToken();
      const data = await res.json().catch(() => ({}));
      throw new ApiError(
        typeof data.error === "string"
          ? data.error
          : `Export failed (${res.status})`,
        res.status
      );
    }

    const blob = await res.blob();
    const disp = res.headers.get("Content-Disposition") || "";
    const match = disp.match(/filename="([^"]+)"/);
    const filename =
      match?.[1] || `timesheet-${opts.from}-to-${opts.to}.xlsx`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getFlowchart(projectId: string) {
    return request<{ flowchart: Flowchart }>(
      `/api/v1/projects/${projectId}/flowchart`
    );
  },

  saveFlowchart(projectId: string, flowchart: Flowchart) {
    return request<{ flowchart: Flowchart }>(
      `/api/v1/projects/${projectId}/flowchart`,
      {
        method: "PUT",
        body: JSON.stringify(flowchart),
      }
    );
  },
};
