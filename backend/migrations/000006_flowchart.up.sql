CREATE TABLE IF NOT EXISTS flowchart_nodes (
    id TEXT NOT NULL,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    node_type TEXT NOT NULL DEFAULT 'process' CHECK (node_type IN ('start', 'end', 'process', 'decision', 'data', 'note', 'task')),
    label TEXT NOT NULL,
    info TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT 'slate',
    pos_x DOUBLE PRECISION NOT NULL DEFAULT 0,
    pos_y DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, id)
);

CREATE TABLE IF NOT EXISTS flowchart_edges (
    id TEXT NOT NULL,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    source_node_id TEXT NOT NULL,
    target_node_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    edge_type TEXT NOT NULL DEFAULT 'smoothstep' CHECK (edge_type IN ('smoothstep', 'straight', 'default')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, id)
);

CREATE INDEX IF NOT EXISTS idx_flowchart_nodes_project ON flowchart_nodes(project_id);
CREATE INDEX IF NOT EXISTS idx_flowchart_edges_project ON flowchart_edges(project_id);
