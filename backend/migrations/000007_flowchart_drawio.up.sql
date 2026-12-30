ALTER TABLE flowchart_nodes DROP CONSTRAINT IF EXISTS flowchart_nodes_node_type_check;
ALTER TABLE flowchart_nodes
    ADD CONSTRAINT flowchart_nodes_node_type_nonempty CHECK (LENGTH(TRIM(node_type)) > 0),
    ADD COLUMN IF NOT EXISTS width DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS height DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS z_index INT NOT NULL DEFAULT 0;

ALTER TABLE flowchart_edges
    ADD COLUMN IF NOT EXISTS line_style TEXT NOT NULL DEFAULT 'solid' CHECK (line_style IN ('solid', 'dashed', 'dotted')),
    ADD COLUMN IF NOT EXISTS arrow_type TEXT NOT NULL DEFAULT 'end' CHECK (arrow_type IN ('end', 'both', 'none')),
    ADD COLUMN IF NOT EXISTS color TEXT NOT NULL DEFAULT 'slate',
    ADD COLUMN IF NOT EXISTS animated BOOLEAN NOT NULL DEFAULT FALSE;
