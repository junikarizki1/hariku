"use client";

import * as React from "react";
import { Bell, X } from "lucide-react";
import { useEvents } from "@/lib/queries/use-events";
import { useTasks } from "@/lib/queries/use-tasks";
import { useSettings } from "@/lib/queries/use-settings";
import { expandEventOccurrences } from "@/lib/recurrence";
import { formatTimeDisplay } from "@/lib/time";
import type { CalendarEvent, Task } from "@/types/database";

interface ActiveReminder {
  key: string;
  title: string;
  subtitle: string;
}

const EMPTY_EVENTS: CalendarEvent[] = [];
const EMPTY_TASKS: Task[] = [];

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
  const { data: settings } = useSettings();
  const events = eventsQuery.data ?? EMPTY_EVENTS;
  const tasks = tasksQuery.data ?? EMPTY_TASKS;

  const [dismissed, setDismissed] = React.useState<Set<string>>(() => new Set());
  const [reminders, setReminders] = React.useState<ActiveReminder[]>([]);

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const timeFormat = settings?.time_format ?? "24h";

  React.useEffect(() => {
    const check = () => {
      const now = Date.now();
      const rangeStart = new Date(now - 60 * 60 * 1000);
      const rangeEnd = new Date(now + 24 * 60 * 60 * 1000);
      const occs = expandEventOccurrences(events, rangeStart, rangeEnd);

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
              });
            }
          }
        }
      }

      const next = dueSoon.slice(0, 2);
      setReminders((prev) => (areRemindersEqual(prev, next) ? prev : next));
    };

    check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [events, tasks, dismissed, timezone, timeFormat]);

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
