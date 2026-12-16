"use client";

import * as React from "react";
import Link from "next/link";
import { endOfDay, startOfDay } from "date-fns";
import {
  ArrowRight,
  Calendar,
  Clock,
  Download,
  Flame,
  NotebookPen,
  Pause,
  Pin,
  Play,
  Plus,
  Timer,
  UserRound,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatClockWithSeconds,
  formatDateDisplay,
  formatDurationCompact,
  formatTimeDisplay,
  getGreetingByHour,
  getLocalDateKey,
  isTaskOverdue,
} from "@/lib/time";
import { expandEventOccurrences } from "@/lib/recurrence";
import { isHabitCompletedOnDate, isHabitScheduledOnDate } from "@/lib/streak";
import { formatTimerClock, useTimer } from "@/hooks/use-timer";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import { useAreas } from "@/lib/queries/use-areas";
import { useEvents } from "@/lib/queries/use-events";
import { useFocusSessions } from "@/lib/queries/use-focus";
import {
  useHabitLogs,
  useHabits,
  useUpsertHabitLog,
} from "@/lib/queries/use-habits";
import { getNoteDisplayTitle, useNotes } from "@/lib/queries/use-notes";
import { useProfileName, useSettings } from "@/lib/queries/use-settings";
import { useSubtasks, useTasks } from "@/lib/queries/use-tasks";
import { useAppState } from "@/components/providers/app-state-provider";
import { QuickAddInput } from "@/components/shared/quick-add-input";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import type { Task } from "@/types/database";

const PWA_BANNER_DISMISSED_KEY = "hariku_pwa_banner_dismissed_v1";
const subscribeStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

function LiveClock({
  timezone,
  timeFormat,
}: {
  timezone: string;
  timeFormat: "12h" | "24h";
}) {
  const [clockNow, setClockNow] = React.useState(() => new Date());

  React.useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span
      suppressHydrationWarning
      aria-label="Jam saat ini"
      className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground tabular-nums"
    >
      <Clock className="h-3 w-3 text-primary" aria-hidden="true" />
      {formatClockWithSeconds(clockNow, timezone, timeFormat)}
    </span>
  );
}

export function TodayView() {
  const { data: tasks = [] } = useTasks();
  const { data: subtasks = [] } = useSubtasks();
  const { data: events = [] } = useEvents();
  const { data: habits = [] } = useHabits();
  const { data: habitLogs = [] } = useHabitLogs();
  const { data: notes = [] } = useNotes();
  const { data: areas = [] } = useAreas();
  const { data: sessions = [] } = useFocusSessions();
  const { data: settings } = useSettings();
  const displayName = useProfileName();
  const { selectedAreaId } = useAppState();

  const upsertHabitLog = useUpsertHabitLog();
  const timer = useTimer();
  const { canInstall, promptInstall } = usePwaInstall();

  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [taskDialogOpen, setTaskDialogOpen] = React.useState(false);
  const [localDismissed, setLocalDismissed] = React.useState(false);
  const [now, setNow] = React.useState(() => new Date());

  const storedDismissed = React.useSyncExternalStore(
    subscribeStorage,
    () => {
      try {
        return localStorage.getItem(PWA_BANNER_DISMISSED_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => true,
  );
  const pwaDismissed = localDismissed || storedDismissed;

  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const dismissPwaBanner = () => {
    setLocalDismissed(true);
    try {
      localStorage.setItem(PWA_BANNER_DISMISSED_KEY, "1");
    } catch {
      // Abaikan
    }
  };

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const timeFormat = settings?.time_format ?? "24h";
  const todayKey = getLocalDateKey(now, timezone);

  const areaMap = React.useMemo(
    () => new Map(areas.map((a) => [a.id, a])),
    [areas],
  );

  const subtasksByTask = React.useMemo(() => {
    const map = new Map<string, typeof subtasks>();
    for (const s of subtasks) {
      const arr = map.get(s.task_id) ?? [];
      arr.push(s);
      map.set(s.task_id, arr);
    }
    return map;
  }, [subtasks]);

  // Tugas hari ini + terlambat
  const todayTasks = React.useMemo(() => {
    return tasks
      .filter((t) => {
        if (t.status === "done") return false;
        if (selectedAreaId !== "all" && t.area_id !== selectedAreaId) return false;
        if (!t.due_at) return false;
        const dueKey = getLocalDateKey(t.due_at, timezone);
        const overdue = isTaskOverdue(t.due_at, t.due_has_time, t.status, timezone, now);
        return overdue || dueKey === todayKey;
      })
      .sort((a, b) => a.priority - b.priority);
  }, [tasks, selectedAreaId, timezone, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Jadwal hari ini
  const todayOccurrences = React.useMemo(() => {
    const dayStart = startOfDay(now);
    const dayEnd = endOfDay(now);
    const filteredEvents = events.filter(
      (e) => selectedAreaId === "all" || e.area_id === selectedAreaId,
    );
    return expandEventOccurrences(filteredEvents, dayStart, dayEnd);
  }, [events, selectedAreaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextEventKey = React.useMemo(() => {
    const nowMs = now.getTime();
    const upcoming = todayOccurrences.find(
      (occ) => occ.occurrenceEnd.getTime() >= nowMs,
    );
    return upcoming
      ? `${upcoming.event.id}:${upcoming.occurrenceStart.toISOString()}`
      : null;
  }, [todayOccurrences, now]);

  // Kebiasaan hari ini
  const todayHabits = React.useMemo(() => {
    return habits.filter((h) => {
      if (h.archived) return false;
      if (selectedAreaId !== "all" && h.area_id !== selectedAreaId) return false;
      return isHabitScheduledOnDate(h, now);
    });
  }, [habits, selectedAreaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const todayLogsByHabit = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const l of habitLogs) {
      if (l.log_date === todayKey) map.set(l.habit_id, l.value);
    }
    return map;
  }, [habitLogs, todayKey]);

  const uncheckedHabitsCount = todayHabits.filter(
    (h) => !isHabitCompletedOnDate(h, todayLogsByHabit.get(h.id)),
  ).length;

  // Catatan terbaru/tersemat (3 teratas)
  const topNotes = React.useMemo(
    () =>
      notes
        .filter(
          (n) =>
            !n.archived &&
            (selectedAreaId === "all" || n.area_id === selectedAreaId),
        )
        .slice(0, 3),
    [notes, selectedAreaId],
  );

  // Total fokus hari ini
  const todayFocusSeconds = React.useMemo(
    () =>
      sessions
        .filter(
          (s) =>
            s.kind === "focus" &&
            s.completed &&
            getLocalDateKey(s.started_at, timezone) === todayKey,
        )
        .reduce((acc, s) => acc + s.duration_seconds, 0),
    [sessions, timezone, todayKey],
  );

  return (
    <div className="space-y-6">
      {/* Sapaan + tanggal & jam + ringkasan */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {getGreetingByHour(now, timezone, displayName)}
          </h1>
          {!displayName && (
            <Link
              href="/pengaturan#profil"
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
            >
              <UserRound className="h-3 w-3 text-primary" />
              Isi nama di Profil
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span suppressHydrationWarning>{formatDateDisplay(now, timezone)}</span>
          <LiveClock timezone={timezone} timeFormat={timeFormat} />
          <span aria-hidden="true">·</span>
          <span className="font-medium text-foreground">
            {todayTasks.length} tugas, {todayOccurrences.length} acara,{" "}
            {uncheckedHabitsCount} kebiasaan belum selesai
          </span>
        </div>
      </div>

      {/* Saran pasang PWA (sekali saja, tidak mengganggu) */}
      {canInstall && !pwaDismissed && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
          <div className="flex items-center gap-2.5">
            <Download className="h-4 w-4 text-primary shrink-0" />
            <span>
              Pasang <strong>Hariku</strong> di perangkat ini agar lebih cepat
              dibuka dan siap saat offline.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button size="sm" onClick={() => void promptInstall()}>
              Pasang
            </Button>
            <button
              type="button"
              aria-label="Tutup saran pemasangan"
              onClick={dismissPwaBanner}
              className="p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Add selalu terlihat */}
      <Card className="p-3.5">
        <QuickAddInput placeholder="Tambah cepat apa saja... (contoh: kirim laporan besok jam 10 !p1 #kerja)" />
      </Card>

      {/* Grid utama: Tugas & Jadwal di kiri, Fokus + Kebiasaan + Catatan di kanan */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {/* Tugas Hari Ini */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Tugas Hari Ini</CardTitle>
              <Link
                href="/tugas"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Semua tugas
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {todayTasks.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Belum ada tugas hari ini. Tekan{" "}
                  <kbd className="rounded bg-muted px-1.5 py-0.5 text-xs">Q</kbd>{" "}
                  untuk menambah.
                </p>
              ) : (
                todayTasks.map((t) => (
                  <TaskItem
                    key={t.id}
                    task={t}
                    area={t.area_id ? areaMap.get(t.area_id) : undefined}
                    subtasks={subtasksByTask.get(t.id)}
                    timezone={timezone}
                    timeFormat={timeFormat}
                    onEdit={(task) => {
                      setEditingTask(task);
                      setTaskDialogOpen(true);
                    }}
                  />
                ))
              )}
            </CardContent>
          </Card>

          {/* Jadwal Hari Ini (Lini Masa) */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                Jadwal Hari Ini
              </CardTitle>
              <Link
                href="/jadwal"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Kalender
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {todayOccurrences.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Tidak ada jadwal acara hari ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {todayOccurrences.map((occ) => {
                    const key = `${occ.event.id}:${occ.occurrenceStart.toISOString()}`;
                    const isNext = key === nextEventKey;
                    const area = occ.event.area_id
                      ? areaMap.get(occ.event.area_id)
                      : undefined;
                    return (
                      <div
                        key={key}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm",
                          isNext
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background",
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: area?.color ?? "#6366f1" }}
                          />
                          <div className="min-w-0">
                            <p className="font-medium truncate">
                              {occ.event.title}
                            </p>
                            {occ.event.location && (
                              <p className="text-xs text-muted-foreground truncate">
                                {occ.event.location}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isNext && <Badge variant="default">Berikutnya</Badge>}
                          <span className="text-xs text-muted-foreground font-mono">
                            {occ.event.all_day
                              ? "Seharian"
                              : formatTimeDisplay(
                                  occ.occurrenceStart,
                                  timezone,
                                  timeFormat,
                                )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-5">
          {/* Mini Timer Fokus */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-primary" />
                Fokus Hari Ini
              </CardTitle>
              <Link
                href="/fokus"
                className="text-xs font-medium text-primary hover:underline"
              >
                Buka Timer
              </Link>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-2xl font-bold tabular-nums">
                  {formatTimerClock(timer.remainingSeconds)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Total hari ini: {formatDurationCompact(todayFocusSeconds)}
                </p>
              </div>
              {!timer.activeTimer ? (
                <Button size="sm" onClick={() => timer.start("focus", null)}>
                  <Play className="h-4 w-4" />
                  Mulai
                </Button>
              ) : timer.isPaused ? (
                <Button size="sm" onClick={timer.resume}>
                  <Play className="h-4 w-4" />
                  Lanjut
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={timer.pause}>
                  <Pause className="h-4 w-4" />
                  Jeda
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Kebiasaan Hari Ini */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                Kebiasaan Hari Ini
              </CardTitle>
              <Link
                href="/kebiasaan"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Semua
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {todayHabits.length === 0 ? (
                <p className="py-3 text-center text-sm text-muted-foreground">
                  Belum ada kebiasaan dijadwalkan hari ini.
                </p>
              ) : (
                todayHabits.map((h) => {
                  const val = todayLogsByHabit.get(h.id) ?? 0;
                  const done = isHabitCompletedOnDate(h, val);
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {h.kind === "check" ? (
                          <Checkbox
                            checked={done}
                            onCheckedChange={() =>
                              upsertHabitLog.mutate({
                                habit_id: h.id,
                                log_date: todayKey,
                                value: done ? 0 : 1,
                              })
                            }
                            aria-label={`Centang ${h.name}`}
                          />
                        ) : (
                          <span
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: h.color }}
                          />
                        )}
                        <span
                          className={cn(
                            "text-sm truncate",
                            done && "line-through text-muted-foreground",
                          )}
                        >
                          {h.name}
                        </span>
                      </div>
                      {h.kind === "count" && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs text-muted-foreground">
                            {val}/{h.target ?? 1}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0 min-h-0"
                            aria-label={`Tambah progres ${h.name}`}
                            onClick={() =>
                              upsertHabitLog.mutate({
                                habit_id: h.id,
                                log_date: todayKey,
                                value: val + 1,
                              })
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Catatan Terbaru / Tersemat (3 Teratas) */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <NotebookPen className="h-4 w-4 text-primary" />
                Catatan Terbaru
              </CardTitle>
              <Link
                href="/catatan"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Semua
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {topNotes.length === 0 ? (
                <p className="py-3 text-center text-sm text-muted-foreground">
                  Belum ada catatan. Ketik <code>n: isi catatan</code> di atas.
                </p>
              ) : (
                topNotes.map((n) => (
                  <Link
                    key={n.id}
                    href={`/catatan?noteId=${n.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:border-primary/40 transition-colors"
                  >
                    <span className="truncate font-medium">
                      {getNoteDisplayTitle(n)}
                    </span>
                    {n.pinned && (
                      <Pin className="h-3.5 w-3.5 text-primary shrink-0" />
                    )}
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <TaskFormDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        task={editingTask}
      />
    </div>
  );
}
