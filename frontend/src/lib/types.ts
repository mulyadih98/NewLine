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
  created_at: string;
  updated_at: string;
}

export interface TimelineSummary {
  start_date: string;
  end_date: string;
  total_span_days: number;
  total_tasks: number;
  done_tasks: number;
  total_estimate_hours: number;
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
}
