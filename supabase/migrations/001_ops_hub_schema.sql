-- Isolated schema for 366 Ops Hub (zero edits to public or existing schemas)
create schema if not exists ops_hub;
create schema if not exists ops_hub_internal;

revoke all on schema ops_hub from public, anon;
revoke all on schema ops_hub_internal from public, anon;

grant usage on schema ops_hub to authenticated, service_role;
grant usage on schema ops_hub_internal to authenticated, service_role;

create table if not exists ops_hub.team_members (
  email text primary key,
  display_name text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);

create or replace function ops_hub_internal.is_team_member()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from ops_hub.team_members m
      where lower(m.email) = lower((select auth.jwt()) ->> 'email')
    );
$$;

create or replace function ops_hub_internal.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from ops_hub.team_members m
      where lower(m.email) = lower((select auth.jwt()) ->> 'email')
        and m.role = 'admin'
    );
$$;

revoke execute on function ops_hub_internal.is_team_member() from public, anon;
grant execute on function ops_hub_internal.is_team_member() to authenticated;

revoke execute on function ops_hub_internal.is_admin() from public, anon;
grant execute on function ops_hub_internal.is_admin() to authenticated;

create table if not exists ops_hub.projects (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  subtitle text not null default '',
  country_region text not null default '',
  accent_color text not null default '#0F766E',
  default_currency text not null default 'PHP',
  exchange_rate_php numeric(10,2) not null default 58.00,
  notes text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ops_hub.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  title text not null,
  category text not null default 'task' check (category in ('task', 'permit')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'submitted', 'approved', 'done')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  agency text not null default '',
  fee_estimate numeric(14,2),
  fee_currency text not null default 'PHP',
  due_date date,
  is_completed boolean not null default false,
  completed_by text,
  completed_at timestamptz,
  notes text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ops_hub.task_sections (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references ops_hub.tasks(id) on delete cascade,
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  title text not null,
  notes text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists ops_hub.task_steps (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references ops_hub.task_sections(id) on delete cascade,
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  title text not null,
  is_completed boolean not null default false,
  completed_by text,
  completed_at timestamptz,
  notes text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists ops_hub.contacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  name text not null,
  role_org text not null default '',
  phone text not null default '',
  email text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists ops_hub.locations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  name text not null,
  address text not null default '',
  maps_url text not null default '',
  open_days text[] not null default array['Mon','Tue','Wed','Thu','Fri'],
  open_hours text not null default '8:00 AM - 5:00 PM',
  phone text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists ops_hub.costs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  title text not null,
  category text not null default 'General',
  amount numeric(14,2) not null default 0,
  currency text not null default 'PHP',
  status text not null default 'estimated' check (status in ('estimated', 'paid')),
  paid_by text,
  paid_date date,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists ops_hub.files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references ops_hub.projects(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  file_type text not null default 'document' check (file_type in ('photo', 'document')),
  mime_type text not null default '',
  size_bytes bigint not null default 0,
  uploaded_by text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists ops_hub.whiteboards (
  project_id uuid primary key references ops_hub.projects(id) on delete cascade,
  strokes jsonb not null default '[]'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_ops_hub_tasks_project_id on ops_hub.tasks(project_id);
create index if not exists idx_ops_hub_task_sections_task_id on ops_hub.task_sections(task_id);
create index if not exists idx_ops_hub_task_sections_project_id on ops_hub.task_sections(project_id);
create index if not exists idx_ops_hub_task_steps_section_id on ops_hub.task_steps(section_id);
create index if not exists idx_ops_hub_task_steps_project_id on ops_hub.task_steps(project_id);
create index if not exists idx_ops_hub_contacts_project_id on ops_hub.contacts(project_id);
create index if not exists idx_ops_hub_locations_project_id on ops_hub.locations(project_id);
create index if not exists idx_ops_hub_costs_project_id on ops_hub.costs(project_id);
create index if not exists idx_ops_hub_files_project_id on ops_hub.files(project_id);

alter table ops_hub.team_members enable row level security;
alter table ops_hub.projects enable row level security;
alter table ops_hub.tasks enable row level security;
alter table ops_hub.task_sections enable row level security;
alter table ops_hub.task_steps enable row level security;
alter table ops_hub.contacts enable row level security;
alter table ops_hub.locations enable row level security;
alter table ops_hub.costs enable row level security;
alter table ops_hub.files enable row level security;
alter table ops_hub.whiteboards enable row level security;

revoke all on all tables in schema ops_hub from public, anon;
grant select, insert, update, delete on all tables in schema ops_hub to authenticated;
grant all on all tables in schema ops_hub to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'ops_hub' and tablename = 'team_members' and policyname = 'ops_hub_team_members_select'
  ) then
    create policy "ops_hub_team_members_select" on ops_hub.team_members
      for select to authenticated
      using ((select ops_hub_internal.is_team_member()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'ops_hub' and tablename = 'team_members' and policyname = 'ops_hub_team_members_insert'
  ) then
    create policy "ops_hub_team_members_insert" on ops_hub.team_members
      for insert to authenticated
      with check ((select ops_hub_internal.is_admin()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'ops_hub' and tablename = 'team_members' and policyname = 'ops_hub_team_members_delete'
  ) then
    create policy "ops_hub_team_members_delete" on ops_hub.team_members
      for delete to authenticated
      using ((select ops_hub_internal.is_admin()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'ops_hub' and tablename = 'team_members' and policyname = 'ops_hub_team_members_update'
  ) then
    create policy "ops_hub_team_members_update" on ops_hub.team_members
      for update to authenticated
      using (
        (select ops_hub_internal.is_admin())
        or lower(email) = lower((select auth.jwt()) ->> 'email')
      )
      with check (
        (select ops_hub_internal.is_admin())
        or (
          lower(email) = lower((select auth.jwt()) ->> 'email')
          and role = (select m.role from ops_hub.team_members m where lower(m.email) = lower(email))
        )
      );
  end if;
end $$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'projects',
    'tasks',
    'task_sections',
    'task_steps',
    'contacts',
    'locations',
    'costs',
    'files',
    'whiteboards'
  ]
  loop
    if not exists (select 1 from pg_policies where schemaname = 'ops_hub' and tablename = tbl and policyname = format('ops_hub_%s_select', tbl)) then
      execute format('create policy "ops_hub_%1$s_select" on ops_hub.%1$I for select to authenticated using ((select ops_hub_internal.is_team_member()))', tbl);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'ops_hub' and tablename = tbl and policyname = format('ops_hub_%s_insert', tbl)) then
      execute format('create policy "ops_hub_%1$s_insert" on ops_hub.%1$I for insert to authenticated with check ((select ops_hub_internal.is_team_member()))', tbl);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'ops_hub' and tablename = tbl and policyname = format('ops_hub_%s_update', tbl)) then
      execute format('create policy "ops_hub_%1$s_update" on ops_hub.%1$I for update to authenticated using ((select ops_hub_internal.is_team_member())) with check ((select ops_hub_internal.is_team_member()))', tbl);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'ops_hub' and tablename = tbl and policyname = format('ops_hub_%s_delete', tbl)) then
      execute format('create policy "ops_hub_%1$s_delete" on ops_hub.%1$I for delete to authenticated using ((select ops_hub_internal.is_team_member()))', tbl);
    end if;
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('ops-hub-attachments', 'ops-hub-attachments', false, 26214400)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ops_hub_attachments_select') then
    create policy "ops_hub_attachments_select" on storage.objects
      for select to authenticated
      using (bucket_id = 'ops-hub-attachments' and (select ops_hub_internal.is_team_member()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ops_hub_attachments_insert') then
    create policy "ops_hub_attachments_insert" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'ops-hub-attachments' and (select ops_hub_internal.is_team_member()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ops_hub_attachments_update') then
    create policy "ops_hub_attachments_update" on storage.objects
      for update to authenticated
      using (bucket_id = 'ops-hub-attachments' and (select ops_hub_internal.is_team_member()))
      with check (bucket_id = 'ops-hub-attachments' and (select ops_hub_internal.is_team_member()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ops_hub_attachments_delete') then
    create policy "ops_hub_attachments_delete" on storage.objects
      for delete to authenticated
      using (bucket_id = 'ops-hub-attachments' and (select ops_hub_internal.is_team_member()));
  end if;
end $$;
