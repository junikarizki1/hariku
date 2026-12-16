-- Berikan hak akses skema, tabel, dan sequence di schema public
-- untuk role Supabase (anon, authenticated, service_role).
-- RLS (Row Level Security) tetap membatasi baris hanya milik user_id = auth.uid().

grant usage on schema public to anon, authenticated, service_role;

grant select on table
  public.areas,
  public.tasks,
  public.subtasks,
  public.events,
  public.notes,
  public.note_task_links,
  public.habits,
  public.habit_logs,
  public.focus_sessions,
  public.active_timer,
  public.user_settings,
  public.push_subscriptions,
  public.reminder_deliveries
to anon;

grant select, insert, update, delete on table
  public.areas,
  public.tasks,
  public.subtasks,
  public.events,
  public.notes,
  public.note_task_links,
  public.habits,
  public.habit_logs,
  public.focus_sessions,
  public.active_timer,
  public.user_settings,
  public.push_subscriptions,
  public.reminder_deliveries
to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.set_updated_at() to authenticated, service_role;
grant execute on function public.delete_own_account() to authenticated, service_role;
