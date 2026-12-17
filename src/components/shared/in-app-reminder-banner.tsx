"use client";

import * as React from "react";
import { Bell, X } from "lucide-react";
import { showAppNotification } from "@/lib/notifications";
import { playNotificationSound } from "@/lib/sound";
import { useEvents } from "@/lib/queries/use-events";
import { useHabits } from "@/lib/queries/use-habits";
import { useTasks } from "@/lib/queries/use-tasks";
import { useSettings } from "@/lib/queries/use-settings";
import { expandEventOccurrences } from "@/lib/recurrence";
import { isHabitScheduledOnDate } from "@/lib/streak";
import { formatTimeDisplay, getLocalDateKey, zonedDateTimeToUtc } from "@/lib/time";
import type { CalendarEvent, Habit, Task } from "@/types/database";

interface ActiveReminder {
  key: string;
  title: string;
  subtitle: string;
  url: string;
}

const EMPTY_EVENTS: CalendarEvent[] = [];
const EMPTY_TASKS: Task[] = [];
const EMPTY_HABITS: Habit[] = [];
const NOTIFIED_STORAGE_KEY = "hariku_notified_keys_v1";

function loadNotifiedKeys(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedKeys(keys: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      NOTIFIED_STORAGE_KEY,
      JSON.stringify(Array.from(keys).slice(-50)),
    );
  } catch {
    // Abaikan
  }
}

function areRemindersEqual(a: ActiveReminder[], b: ActiveReminder[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].key !== b[i].key ||
      a[i].title !== b[i].title ||
      a[i].subtitle !== b[i].subtitle
    ) {
      return false;
    }
  }
  return true;
}

export function InAppReminderBanner() {
  const eventsQuery = useEvents();
  const tasksQuery = useTasks();
  const habitsQuery = useHabits();
  const { data: settings } = useSettings();
  const events = eventsQuery.data ?? EMPTY_EVENTS;
  const tasks = tasksQuery.data ?? EMPTY_TASKS;
  const habits = habitsQuery.data ?? EMPTY_HABITS;

  const [dismissed, setDismissed] = React.useState<Set<string>>(() => new Set());
  const [reminders, setReminders] = React.useState<ActiveReminder[]>([]);
  const notifiedKeysRef = React.useRef<Set<string> | null>(null);

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const timeFormat = settings?.time_format ?? "24h";

  React.useEffect(() => {
    if (!notifiedKeysRef.current) {
      notifiedKeysRef.current = loadNotifiedKeys();
    }

    const check = () => {
      const nowDate = new Date();
      const now = nowDate.getTime();
      const rangeStart = new Date(now - 60 * 60 * 1000);
      const rangeEnd = new Date(now + 24 * 60 * 60 * 1000);
      const occs = expandEventOccurrences(events, rangeStart, rangeEnd);
      const todayKey = getLocalDateKey(nowDate, timezone);

      const dueSoon: ActiveReminder[] = [];

      for (const occ of occs) {
        const offsets = occ.event.reminder_offsets ?? [];
        for (const offset of offsets) {
          const triggerMs = occ.occurrenceStart.getTime() - offset * 60 * 1000;
          if (now >= triggerMs && now <= occ.occurrenceStart.getTime() + 5 * 60 * 1000) {
            const key = `ev-${occ.event.id}-${occ.occurrenceStart.toISOString()}-${offset}`;
            if (!dismissed.has(key)) {
              dueSoon.push({
                key,
                title: occ.event.title,
                subtitle: `Jadwal pukul ${formatTimeDisplay(
                  occ.occurrenceStart,
                  timezone,
                  timeFormat,
                )}`,
                url: "/jadwal",
              });
            }
          }
        }
      }

      for (const task of tasks) {
        if (
          task.status === "done" ||
          !task.due_at ||
          !task.reminder_offsets ||
          task.reminder_offsets.length === 0
        ) {
          continue;
        }
        const dueMs = new Date(task.due_at).getTime();
        for (const offset of task.reminder_offsets) {
          const triggerMs = dueMs - offset * 60 * 1000;
          if (now >= triggerMs && now <= dueMs + 5 * 60 * 1000) {
            const key = `task-${task.id}-${offset}`;
            if (!dismissed.has(key)) {
              dueSoon.push({
                key,
                title: task.title,
                subtitle: "Pengingat tenggat tugas",
                url: "/tugas",
              });
            }
          }
        }
      }

      for (const habit of habits) {
        if (habit.archived || !habit.reminder_time) continue;
        if (!isHabitScheduledOnDate(habit, nowDate)) continue;
        const hhmm = habit.reminder_time.slice(0, 5);
        if (!/^\d{2}:\d{2}$/.test(hhmm)) continue;
        const triggerMs = zonedDateTimeToUtc(todayKey, hhmm, timezone).getTime();
        if (now >= triggerMs && now <= triggerMs + 5 * 60 * 1000) {
          const key = `habit-${habit.id}-${todayKey}-${hhmm}`;
          if (!dismissed.has(key)) {
            dueSoon.push({
              key,
              title: habit.name,
              subtitle: `Pengingat kebiasaan pukul ${hhmm}`,
              url: "/kebiasaan",
            });
          }
        }
      }

      const notified = notifiedKeysRef.current!;
      let added = false;
      for (const item of dueSoon) {
        if (!notified.has(item.key)) {
          notified.add(item.key);
          added = true;
          void showAppNotification(item.title, {
            body: item.subtitle,
            tag: item.key,
            url: item.url,
          });
        }
      }
      if (added) {
        playNotificationSound("reminder");
        saveNotifiedKeys(notified);
      }

      const next = dueSoon.slice(0, 2);
      setReminders((prev) => (areRemindersEqual(prev, next) ? prev : next));
    };

    check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [events, tasks, habits, dismissed, timezone, timeFormat]);

  if (reminders.length === 0) return null;

  return (
    <div className="space-y-2 mb-4" role="region" aria-label="Pengingat aktif">
      {reminders.map((r) => (
        <div
          key={r.key}
          className="flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="font-medium truncate">{r.title}</p>
              <p className="text-xs text-muted-foreground">{r.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup pengingat"
            onClick={() =>
              setDismissed((prev) => new Set([...prev, r.key]))
            }
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-background cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
