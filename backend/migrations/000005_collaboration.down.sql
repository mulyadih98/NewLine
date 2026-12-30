DROP TABLE IF EXISTS project_activities;
DROP TABLE IF EXISTS task_comments;
DROP TABLE IF EXISTS kanban_columns;
ALTER TABLE subtasks DROP COLUMN IF EXISTS assignee_id;
DROP TABLE IF EXISTS project_members;
