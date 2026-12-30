import type {
  DailyReport,
  Holiday,
  HolidayInput,
  Project,
  ProjectInput,
  ProjectNote,
  ProjectNoteInput,
  SubTask,
  SubTaskInput,
  SubTaskProgress,
  Task,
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
      tasks: Task[];
      holidays: Holiday[];
      notes: ProjectNote[];
      timeline: TimelineSummary;
    }>(`/api/v1/projects/${projectId}`);
  },

  deleteProject(projectId: string) {
    return request<void>(`/api/v1/projects/${projectId}`, {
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
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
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
      {
        method: "POST",
        body: JSON.stringify(input),
      }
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
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
  },

  deleteSubTask(projectId: string, taskId: string, subtaskId: string) {
    return request<void>(
      `/api/v1/projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`,
      {
        method: "DELETE",
      }
    );
  },

  createHoliday(projectId: string, input: HolidayInput) {
    return request<{ holiday: Holiday }>(
      `/api/v1/projects/${projectId}/holidays`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  deleteHoliday(projectId: string, holidayId: string) {
    return request<void>(
      `/api/v1/projects/${projectId}/holidays/${holidayId}`,
      {
        method: "DELETE",
      }
    );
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
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
  },

  deleteNote(projectId: string, noteId: string) {
    return request<void>(`/api/v1/projects/${projectId}/notes/${noteId}`, {
      method: "DELETE",
    });
  },

  getProjectDailyReport(projectId: string, date: string) {
    return request<{ report: DailyReport }>(
      `/api/v1/projects/${projectId}/report?date=${encodeURIComponent(date)}`
    );
  },

  getGlobalDailyReport(date: string) {
    return request<{ report: DailyReport }>(
      `/api/v1/report/daily?date=${encodeURIComponent(date)}`
    );
  },
};
