-- Complete clean rollback for 366 Ops Hub isolated schemas & bucket.
-- Does NOT touch any public, game_forge, sacred_connections, or staging_viral objects.

delete from storage.objects where bucket_id = 'ops-hub-attachments';
delete from storage.buckets where id = 'ops-hub-attachments';

drop policy if exists "ops_hub_attachments_select" on storage.objects;
drop policy if exists "ops_hub_attachments_insert" on storage.objects;
drop policy if exists "ops_hub_attachments_update" on storage.objects;
drop policy if exists "ops_hub_attachments_delete" on storage.objects;

drop schema if exists ops_hub_internal cascade;
drop schema if exists ops_hub cascade;
