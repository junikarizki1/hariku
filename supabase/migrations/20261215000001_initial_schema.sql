-- Hariku: Initial PostgreSQL Schema, RLS, Triggers, Realtime & Reminder Tracking
-- Sesuai PRD-Hariku.md Bagian 6

create extension if not exists pg_trgm;

-- Trigger helper untuk memperbarui updated_at otomatis
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Areas (Bidang Hidup)
create table if not exists public.areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  color text not null default '#6366f1',
  icon text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 2. Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references public.areas on delete set null,
  title text not null,
  description text,
  priority smallint not null default 4 check (priority between 1 and 4),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  due_at timestamptz,
  due_has_time boolean not null default false,
  rrule text,
  labels text[] not null default '{}',
  sort_order double precision not null default 0,
  completed_at timestamptz,
  reminder_offsets int[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists tasks_user_due_idx on public.tasks (user_id, due_at) where deleted_at is null;

-- 3. Subtasks
create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  title text not null,
  done boolean not null default false,
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists subtasks_task_idx on public.subtasks (task_id) where deleted_at is null;

-- 4. Events (Jadwal)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references public.areas on delete set null,
  title text not null,
  notes text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  rrule text,
  rrule_until timestamptz,
  exceptions timestamptz[] not null default '{}',
  reminder_offsets int[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists events_user_starts_idx on public.events (user_id, starts_at) where deleted_at is null;

-- 5. Notes
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references public.areas on delete set null,
  title text,
  body text not null default '',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists notes_search_idx on public.notes using gin ((coalesce(title, '') || ' ' || body) gin_trgm_ops);
create index if not exists notes_tags_idx on public.notes using gin (tags);

-- 6. Note-Task Links
create table if not exists public.note_task_links (
  note_id uuid not null references public.notes on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (note_id, task_id)
);

-- 7. Habits
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references public.areas on delete set null,
  name text not null,
  icon text,
  color text not null default '#22c55e',
  kind text not null default 'check' check (kind in ('check', 'count')),
  target numeric,
  unit text,
  schedule_days smallint[] not null default '{0,1,2,3,4,5,6}',
  weekly_target smallint,
  reminder_time time,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 8. Habit Logs
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id uuid not null references public.habits on delete cascade,
  log_date date not null,
  value numeric not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (habit_id, log_date)
);
create index if not exists habit_logs_habit_date_idx on public.habit_logs (habit_id, log_date);

-- 9. Focus Sessions
create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid references public.tasks on delete set null,
  area_id uuid references public.areas on delete set null,
  kind text not null default 'focus' check (kind in ('focus', 'short_break', 'long_break')),
  started_at timestamptz not null,
  duration_seconds int not null,
  completed boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists focus_sessions_user_started_idx on public.focus_sessions (user_id, started_at);

-- 10. Active Timer (sinkron lintas perangkat)
create table if not exists public.active_timer (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('focus', 'short_break', 'long_break')),
  task_id uuid references public.tasks on delete set null,
  started_at timestamptz not null,
  planned_seconds int not null,
  paused_at timestamptz,
  paused_total_seconds int not null default 0
);

-- 11. User Settings
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  timezone text not null default 'Asia/Jakarta',
  time_format text not null default '24h' check (time_format in ('12h', '24h')),
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  pomodoro jsonb not null default '{"focus":25,"short":5,"long":15,"cycles":4}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 12. Push Subscriptions
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- 13. Reminder Deliveries (deduplikasi pengiriman Web Push oleh Edge Function)
create table if not exists public.reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  entity_type text not null check (entity_type in ('event', 'task', 'habit')),
  entity_id uuid not null,
  occurrence_at timestamptz not null,
  offset_minutes int not null,
  sent_at timestamptz not null default now(),
  unique (entity_type, entity_id, occurrence_at, offset_minutes)
);

-- Triggers updated_at
create trigger set_areas_updated_at before update on public.areas for each row execute function public.set_updated_at();
create trigger set_tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger set_subtasks_updated_at before update on public.subtasks for each row execute function public.set_updated_at();
create trigger set_events_updated_at before update on public.events for each row execute function public.set_updated_at();
create trigger set_notes_updated_at before update on public.notes for each row execute function public.set_updated_at();
create trigger set_habits_updated_at before update on public.habits for each row execute function public.set_updated_at();
create trigger set_habit_logs_updated_at before update on public.habit_logs for each row execute function public.set_updated_at();
create trigger set_user_settings_updated_at before update on public.user_settings for each row execute function public.set_updated_at();

-- Row Level Security (RLS)
alter table public.areas enable row level security;
alter table public.tasks enable row level security;
alter table public.subtasks enable row level security;
alter table public.events enable row level security;
alter table public.notes enable row level security;
alter table public.note_task_links enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.active_timer enable row level security;
alter table public.user_settings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminder_deliveries enable row level security;

create policy "own rows" on public.areas for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.tasks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.subtasks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.events for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.note_task_links for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.habits for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.habit_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.focus_sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.active_timer for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.user_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.reminder_deliveries for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Seed 4 area bawaan + user_settings otomatis saat pengguna baru mendaftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.areas (user_id, name, color, icon, sort_order)
  values
    (new.id, 'Kerja', '#6366f1', 'briefcase', 1),
    (new.id, 'Kuliah', '#0ea5e9', 'graduation-cap', 2),
    (new.id, 'Usaha', '#f59e0b', 'rocket', 3),
    (new.id, 'Pribadi', '#10b981', 'heart', 4);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RPC untuk pengguna menghapus akun & seluruh datanya sendiri (cascade lewat auth.users)
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;

-- Realtime publication
alter publication supabase_realtime add table
  public.areas,
  public.tasks,
  public.subtasks,
  public.events,
  public.notes,
  public.habits,
  public.habit_logs,
  public.active_timer,
  public.user_settings;
