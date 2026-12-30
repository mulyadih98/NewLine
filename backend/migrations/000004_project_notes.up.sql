CREATE TABLE IF NOT EXISTS project_notes (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    tag TEXT NOT NULL DEFAULT 'adhoc' CHECK (tag IN ('adhoc', 'fix', 'note', 'blocker')),
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_notes_project_created ON project_notes(project_id, is_resolved, created_at DESC);
