export type TaskPriority = 1 | 2 | 3 | 4;
export type TaskStatus = "todo" | "doing" | "done";
export type ThemeMode = "light" | "dark" | "system";
export type TimeFormat = "12h" | "24h";
export type HabitKind = "check" | "count";
export type FocusKind = "focus" | "short_break" | "long_break";

export interface Area {
  id: string;
  user_id: string;
  name: string;
  color: string;
  icon: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Task {
  id: string;
  user_id: string;
  area_id: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_at: string | null;
  due_has_time: boolean;
  rrule: string | null;
  labels: string[];
  sort_order: number;
  completed_at: string | null;
  reminder_offsets: number[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Subtask {
  id: string;
  user_id: string;
  task_id: string;
  title: string;
  done: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  area_id: string | null;
  title: string;
  notes: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  rrule: string | null;
  rrule_until: string | null;
  exceptions: string[];
  reminder_offsets: number[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Note {
  id: string;
  user_id: string;
  area_id: string | null;
  title: string | null;
  body: string;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface NoteTaskLink {
  note_id: string;
  task_id: string;
  user_id: string;
}

export interface Habit {
  id: string;
  user_id: string;
  area_id: string | null;
  name: string;
  icon: string | null;
  color: string;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  schedule_days: number[];
  weekly_target: number | null;
  reminder_time: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface HabitLog {
  id: string;
  user_id: string;
  habit_id: string;
  log_date: string; // YYYY-MM-DD
  value: number;
  created_at: string;
  updated_at: string;
}

export interface FocusSession {
  id: string;
  user_id: string;
  task_id: string | null;
  area_id: string | null;
  kind: FocusKind;
  started_at: string;
  duration_seconds: number;
  completed: boolean;
  created_at: string;
}

export interface ActiveTimer {
  user_id: string;
  kind: FocusKind;
  task_id: string | null;
  started_at: string;
  planned_seconds: number;
  paused_at: string | null;
  paused_total_seconds: number;
}

export interface PomodoroSettings {
  focus: number;
  short: number;
  long: number;
  cycles: number;
}

export interface UserSettings {
  user_id: string;
  display_name?: string | null;
  theme: ThemeMode;
  timezone: string;
  time_format: TimeFormat;
  week_starts_on: number;
  pomodoro: PomodoroSettings;
  updated_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}
