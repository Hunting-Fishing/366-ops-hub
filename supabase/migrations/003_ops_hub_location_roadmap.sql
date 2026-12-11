alter table ops_hub.locations
  add column if not exists city text not null default '',
  add column if not exists sort_order int not null default 0;

alter table ops_hub.tasks
  add column if not exists location_id uuid references ops_hub.locations(id) on delete set null,
  add column if not exists contact_name text not null default '',
  add column if not exists contact_phone text not null default '',
  add column if not exists contact_email text not null default '',
  add column if not exists price_paid boolean not null default false;

alter table ops_hub.task_steps
  add column if not exists location_id uuid references ops_hub.locations(id) on delete set null,
  add column if not exists contact_name text not null default '',
  add column if not exists contact_phone text not null default '',
  add column if not exists contact_email text not null default '',
  add column if not exists quote_price numeric(14,2),
  add column if not exists quote_currency text not null default 'PHP',
  add column if not exists price_paid boolean not null default false;

alter table ops_hub.files
  add column if not exists location_id uuid references ops_hub.locations(id) on delete set null,
  add column if not exists task_id uuid references ops_hub.tasks(id) on delete set null,
  add column if not exists step_id uuid references ops_hub.task_steps(id) on delete set null,
  add column if not exists doc_tag text not null default 'receipt';

create index if not exists idx_ops_hub_tasks_location_id on ops_hub.tasks(location_id);
create index if not exists idx_ops_hub_task_steps_location_id on ops_hub.task_steps(location_id);
create index if not exists idx_ops_hub_files_task_id on ops_hub.files(task_id);
create index if not exists idx_ops_hub_files_step_id on ops_hub.files(step_id);
create index if not exists idx_ops_hub_files_location_id on ops_hub.files(location_id);
