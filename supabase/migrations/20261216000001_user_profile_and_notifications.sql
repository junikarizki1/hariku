-- Tambah kolom display_name pada user_settings dan dukung entity_type 'focus' di reminder_deliveries

alter table public.user_settings
  add column if not exists display_name text;

alter table public.reminder_deliveries
  drop constraint if exists reminder_deliveries_entity_type_check;

alter table public.reminder_deliveries
  add constraint reminder_deliveries_entity_type_check
  check (entity_type in ('event', 'task', 'habit', 'focus'));
