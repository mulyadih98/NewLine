-- 1. Project members (per-project access control) + backfill existing owners
CREATE TABLE IF NOT EXISTS project_members (
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id);

INSERT INTO project_members (project_id, user_id, role)
SELECT id, owner_id, 'owner' FROM projects
ON CONFLICT (project_id, user_id) DO NOTHING;

-- 2. Sub-task assignee support
ALTER TABLE subtasks
    ADD COLUMN IF NOT EXISTS assignee_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- 3. Custom Kanban columns per project + backfill default columns
CREATE TABLE IF NOT EXISTS kanban_columns (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    column_key TEXT NOT NULL,
    name TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_done BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, column_key)
);

CREATE INDEX IF NOT EXISTS idx_kanban_columns_project_order ON kanban_columns(project_id, sort_order, created_at);

-- Allow custom column keys in tasks.status (keep old todo/in_progress/done valid)
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_status_nonempty CHECK (LENGTH(TRIM(status)) > 0);

INSERT INTO kanban_columns (id, project_id, column_key, name, sort_order, is_done)
SELECT gen_random_uuid(), id, 'todo', 'Todo', 0, FALSE FROM projects
ON CONFLICT (project_id, column_key) DO NOTHING;

INSERT INTO kanban_columns (id, project_id, column_key, name, sort_order, is_done)
SELECT gen_random_uuid(), id, 'in_progress', 'In Progress', 1, FALSE FROM projects
ON CONFLICT (project_id, column_key) DO NOTHING;

INSERT INTO kanban_columns (id, project_id, column_key, name, sort_order, is_done)
SELECT gen_random_uuid(), id, 'done', 'Done', 2, TRUE FROM projects
ON CONFLICT (project_id, column_key) DO NOTHING;

-- 4. Task comments
CREATE TABLE IF NOT EXISTS task_comments (
    id UUID PRIMARY KEY,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_comments_task_created ON task_comments(task_id, created_at ASC);

-- 5. Lightweight project activity log
CREATE TABLE IF NOT EXISTS project_activities (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_title TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_activities_project_created ON project_activities(project_id, created_at DESC);
