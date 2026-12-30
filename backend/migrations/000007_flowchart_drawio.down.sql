ALTER TABLE flowchart_edges
    DROP COLUMN IF EXISTS animated,
    DROP COLUMN IF EXISTS color,
    DROP COLUMN IF EXISTS arrow_type,
    DROP COLUMN IF EXISTS line_style;

ALTER TABLE flowchart_nodes
    DROP COLUMN IF EXISTS z_index,
    DROP COLUMN IF EXISTS height,
    DROP COLUMN IF EXISTS width;
