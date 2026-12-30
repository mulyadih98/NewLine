DROP TABLE IF EXISTS project_holidays;

ALTER TABLE subtasks
    DROP COLUMN IF EXISTS progress,
    DROP COLUMN IF EXISTS end_date,
    DROP COLUMN IF EXISTS start_date,
    DROP COLUMN IF EXISTS estimate_unit,
    DROP COLUMN IF EXISTS estimate_value;

ALTER TABLE tasks
    DROP COLUMN IF EXISTS progress;
