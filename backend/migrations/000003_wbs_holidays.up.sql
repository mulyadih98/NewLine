ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS progress INT NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100);

UPDATE tasks SET progress = 100 WHERE status = 'done' AND progress = 0;

ALTER TABLE subtasks
    ADD COLUMN IF NOT EXISTS estimate_value NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (estimate_value > 0),
    ADD COLUMN IF NOT EXISTS estimate_unit TEXT NOT NULL DEFAULT 'days' CHECK (estimate_unit IN ('hours', 'days')),
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS progress INT NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100);

UPDATE subtasks SET progress = 100 WHERE is_done = TRUE AND progress = 0;

CREATE TABLE IF NOT EXISTS project_holidays (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    holiday_date DATE NOT NULL,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, holiday_date)
);

CREATE INDEX IF NOT EXISTS idx_project_holidays_project_date ON project_holidays(project_id, holiday_date);
