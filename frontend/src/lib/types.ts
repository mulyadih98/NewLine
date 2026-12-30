export type EstimateUnit = "hours" | "days";
export type TaskStatus = string;
export type MemberRole = "owner" | "member";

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

export interface ProjectMember {
  project_id: string;
  user_id: string;
  name: string;
  email: string;
  role: MemberRole;
  created_at: string;
}

export interface KanbanColumn {
  id: string;
  project_id: string;
  column_key: string;
  name: string;
  sort_order: number;
  is_done: boolean;
  created_at: string;
}

export interface KanbanColumnInput {
  name: string;
  sort_order?: number;
  is_done: boolean;
}

export interface SubTask {
  id: string;
  task_id: string;
  assignee_id?: string | null;
  assignee_name?: string;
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
  assignee_name?: string;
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

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  user_name: string;
  body: string;
  created_at: string;
}

export interface ProjectActivity {
  id: string;
  project_id: string;
  user_id?: string | null;
  user_name: string;
  action: string;
  target_title: string;
  detail: string;
  created_at: string;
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

export interface DailyReportItem {
  project_id: string;
  project_name: string;
  parent_title?: string;
  title: string;
  assignee_name?: string;
  progress: number;
  duration: string;
  start_date: string;
  end_date: string;
  is_done: boolean;
}

export interface DailyReportNote {
  project_id: string;
  project_name: string;
  tag: NoteTag;
  title: string;
  body?: string;
  is_resolved: boolean;
}

export interface DailyReport {
  date: string;
  scope_name: string;
  completed: DailyReportItem[];
  in_progress: DailyReportItem[];
  adhoc: DailyReportNote[];
  plain_text: string;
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
  assignee_id?: string | null;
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
  assignee_id?: string | null;
}

export type FlowNodeType =
  | "start"
  | "end"
  | "process"
  | "decision"
  | "io"
  | "document"
  | "data"
  | "subprocess"
  | "preparation"
  | "delay"
  | "actor"
  | "cloud"
  | "trigger"
  | "note"
  | "task"
  | "group";

export type FlowEdgeLineStyle = "solid" | "dashed" | "dotted";
export type FlowEdgeArrowType = "end" | "both" | "none";

export interface FlowchartNode {
  id: string;
  task_id?: string | null;
  node_type: FlowNodeType;
  label: string;
  info: string;
  color: string;
  pos_x: number;
  pos_y: number;
  width?: number;
  height?: number;
  z_index?: number;
  task_status?: string;
  task_progress?: number;
  task_duration?: string;
  task_assignee_name?: string;
}

export interface FlowchartEdge {
  id: string;
  source_node_id: string;
  target_node_id: string;
  label: string;
  edge_type: "smoothstep" | "straight" | "default";
  line_style?: FlowEdgeLineStyle;
  arrow_type?: FlowEdgeArrowType;
  color?: string;
  animated?: boolean;
}

export interface Flowchart {
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
}
