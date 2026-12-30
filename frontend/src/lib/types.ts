export type EstimateUnit = "hours" | "days";
export type TaskStatus = "todo" | "in_progress" | "done";

export interface User {
  id: string;
  name: string;
  email: string;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface SubTask {
  id: string;
  task_id: string;
  title: string;
  is_done: boolean;
  progress: number;
  estimate_value: number;
  estimate_unit: EstimateUnit;
  start_date?: string;
  end_date?: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  assignee_id?: string | null;
  title: string;
  description: string;
  estimate_value: number;
  estimate_unit: EstimateUnit;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  status: TaskStatus;
  progress: number;
  subtask_total: number;
  subtask_done: number;
  subtasks?: SubTask[];
  created_at: string;
  updated_at: string;
}

export interface Holiday {
  id: string;
  project_id: string;
  date: string; // YYYY-MM-DD
  name: string;
  created_at: string;
}

export interface HolidayInput {
  date: string;
  name: string;
}

export type NoteTag = "adhoc" | "fix" | "note" | "blocker";

export interface ProjectNote {
  id: string;
  project_id: string;
  tag: NoteTag;
  title: string;
  body: string;
  is_resolved: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectNoteInput {
  tag: NoteTag;
  title: string;
  body: string;
  is_resolved: boolean;
}

export interface SubTaskProgress {
  total: number;
  done: number;
  percent: number;
}

export interface SubTaskInput {
  title: string;
  is_done: boolean;
  progress?: number;
  estimate_value: number;
  estimate_unit: EstimateUnit;
  start_date: string;
  end_date: string;
  sort_order?: number;
}

export interface TimelineSummary {
  start_date: string;
  end_date: string;
  total_span_days: number;
  total_tasks: number;
  done_tasks: number;
  total_estimate_hours: number;
  total_estimate_days: number;
}

export interface ProjectInput {
  name: string;
  description: string;
}

export interface TaskInput {
  title: string;
  description: string;
  estimate_value: number;
  estimate_unit: EstimateUnit;
  start_date: string;
  end_date: string;
  status: TaskStatus;
  progress?: number;
}
