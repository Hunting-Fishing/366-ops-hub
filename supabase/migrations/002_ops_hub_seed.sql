-- Starter team allowlist and 4 business projects for ops_hub
insert into ops_hub.team_members (email, display_name, role)
values
  ('jordilwbailey@gmail.com', 'Jordy', 'admin'),
  ('goldcity4u@icloud.com', 'Team', 'member'),
  ('endogamer@gmail.com', 'Jordy (Alt)', 'admin')
on conflict (email) do nothing;
-- Full project seed rows were applied via Supabase migration seed_ops_hub_starter_projects.
