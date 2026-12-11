ALTER TABLE ops_hub.projects
  ADD COLUMN IF NOT EXISTS target_date date;

ALTER TABLE ops_hub.tasks
  ADD COLUMN IF NOT EXISTS due_time text NOT NULL DEFAULT '';

ALTER TABLE ops_hub.task_steps
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS due_time text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS ops_hub_tasks_due_date_idx
  ON ops_hub.tasks (due_date);

CREATE INDEX IF NOT EXISTS ops_hub_task_steps_due_date_idx
  ON ops_hub.task_steps (due_date);
