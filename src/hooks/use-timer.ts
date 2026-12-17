"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  requestNotificationPermission,
  showAppNotification,
} from "@/lib/notifications";
import {
  useActiveTimer,
  useClearActiveTimer,
  useFocusSessions,
  useLogFocusSession,
  useUpsertActiveTimer,
} from "@/lib/queries/use-focus";
import { useSettings } from "@/lib/queries/use-settings";
import { useTasks } from "@/lib/queries/use-tasks";
import { playNotificationSound, unlockAudio } from "@/lib/sound";
import type { ActiveTimer, FocusKind, FocusSession, Task } from "@/types/database";

const EMPTY_SESSIONS: FocusSession[] = [];
const EMPTY_TASKS: Task[] = [];
const completedLockKeys = new Set<string>();

export function computeRemainingSeconds(
  timer: Pick<
    ActiveTimer,
    "started_at" | "planned_seconds" | "paused_at" | "paused_total_seconds"
  > | null,
  nowMs: number = Date.now(),
): number {
  if (!timer) return 0;
  const startedMs = new Date(timer.started_at).getTime();
  const refMs = timer.paused_at ? new Date(timer.paused_at).getTime() : nowMs;
  const elapsedSeconds = Math.max(
    0,
    Math.floor((refMs - startedMs) / 1000) - timer.paused_total_seconds,
  );
  return Math.max(0, timer.planned_seconds - elapsedSeconds);
}

function computeEndMs(
  timer: Pick<
    ActiveTimer,
    "started_at" | "planned_seconds" | "paused_at" | "paused_total_seconds"
  >,
): number {
  return (
    new Date(timer.started_at).getTime() +
    (timer.planned_seconds + timer.paused_total_seconds) * 1000
  );
}

export function formatTimerClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function useTimer() {
  const { data: activeTimer } = useActiveTimer();
  const { data: settings } = useSettings();
  const sessionsQuery = useFocusSessions();
  const tasksQuery = useTasks();
  const sessions = sessionsQuery.data ?? EMPTY_SESSIONS;
  const tasks = tasksQuery.data ?? EMPTY_TASKS;

  const upsertTimer = useUpsertActiveTimer();
  const clearTimer = useClearActiveTimer();
  const logSession = useLogFocusSession();

  const pomodoro = settings?.pomodoro ?? {
    focus: 25,
    short: 5,
    long: 15,
    cycles: 4,
  };

  const [localKind, setLocalKind] = React.useState<FocusKind>("focus");
  const [localTaskId, setLocalTaskId] = React.useState<string | null>(null);
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const selectedKind = activeTimer ? activeTimer.kind : localKind;
  const selectedTaskId = activeTimer ? activeTimer.task_id : localTaskId;
  const activeTaskTitle = React.useMemo(
    () => tasks.find((t) => t.id === selectedTaskId)?.title ?? null,
    [tasks, selectedTaskId],
  );

  const getPlannedForKind = React.useCallback(
    (kind: FocusKind) => {
      if (kind === "short_break") return pomodoro.short * 60;
      if (kind === "long_break") return pomodoro.long * 60;
      return pomodoro.focus * 60;
    },
    [pomodoro.focus, pomodoro.long, pomodoro.short],
  );

  const isRunning = Boolean(activeTimer && !activeTimer.paused_at);
  const isPaused = Boolean(activeTimer && activeTimer.paused_at);

  const remainingSeconds = activeTimer
    ? computeRemainingSeconds(activeTimer, nowMs)
    : getPlannedForKind(selectedKind);

  // Interval 250ms + timeout tepat di detik akhir + visibilitychange
  // agar notifikasi selesai tepat waktu walau tab di latar belakang.
  React.useEffect(() => {
    if (!activeTimer || activeTimer.paused_at) return;

    const tick = () => setNowMs(Date.now());
    const initId = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Jadwalkan pembaruan tepat saat sisa waktu mencapai 0.
    const endMs = computeEndMs(activeTimer);
    const delay = Math.max(0, endMs - Date.now());
    const endTimeoutId = window.setTimeout(() => {
      tick();
      // Cadangan beberapa ms setelahnya untuk memastikan state terbaru.
      window.setTimeout(tick, 50);
    }, delay);

    return () => {
      window.clearTimeout(initId);
      window.clearInterval(interval);
      window.clearTimeout(endTimeoutId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeTimer]);

  // Tampilkan sisa waktu di judul tab saat timer berjalan
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    if (activeTimer && !activeTimer.paused_at) {
      const label =
        activeTimer.kind === "focus"
          ? "Fokus"
          : activeTimer.kind === "short_break"
            ? "Istirahat"
            : "Istirahat Panjang";
      document.title = `${formatTimerClock(remainingSeconds)} · ${label} — Hariku`;
    } else {
      document.title = "Hariku — Produktivitas Pribadi";
    }
  }, [activeTimer, remainingSeconds]);

  // Selesaikan sesi otomatis saat waktu habis
  React.useEffect(() => {
    if (!activeTimer || activeTimer.paused_at) return;
    if (remainingSeconds > 0) return;

    const lockKey = `${activeTimer.started_at}-${activeTimer.kind}`;
    if (completedLockKeys.has(lockKey)) return;
    completedLockKeys.add(lockKey);

    const linkedTask = tasks.find((t) => t.id === activeTimer.task_id);
    const finishedKind = activeTimer.kind;

    logSession.mutate({
      task_id: activeTimer.task_id,
      area_id: linkedTask?.area_id ?? null,
      kind: finishedKind,
      started_at: activeTimer.started_at,
      duration_seconds: activeTimer.planned_seconds,
      completed: true,
    });

    const todayCompletedFocus =
      sessions.filter((s) => s.kind === "focus" && s.completed).length + 1;
    const nextKind: FocusKind =
      finishedKind === "focus"
        ? todayCompletedFocus % pomodoro.cycles === 0
          ? "long_break"
          : "short_break"
        : "focus";

    clearTimer.mutate(undefined, {
      onSuccess: () => {
        setLocalKind(nextKind);
      },
    });
    playNotificationSound(
      finishedKind === "focus" ? "focus_done" : "break_done",
    );

    const message =
      finishedKind === "focus"
        ? "Sesi fokus selesai! Saatnya istirahat."
        : "Waktu istirahat selesai! Siap fokus lagi.";
    toast.success(message);

    void showAppNotification("Hariku Timer", {
      body: message,
      tag: "hariku-focus-done",
      url: "/fokus",
      renotify: true,
      requireInteraction: true,
    });
  }, [
    activeTimer,
    remainingSeconds,
    tasks,
    sessions,
    pomodoro.cycles,
    logSession,
    clearTimer,
  ]);

  const start = (kind: FocusKind = selectedKind, taskId: string | null = selectedTaskId) => {
    completedLockKeys.clear();
    const now = new Date();
    setNowMs(now.getTime());
    // Unlock audio di dalam gesture klik agar alarm tetap bisa berbunyi nanti.
    unlockAudio();
    void requestNotificationPermission();
    upsertTimer.mutate({
      kind,
      task_id: taskId,
      started_at: now.toISOString(),
      planned_seconds: getPlannedForKind(kind),
      paused_at: null,
      paused_total_seconds: 0,
    });
  };

  const pause = () => {
    if (!activeTimer || activeTimer.paused_at) return;
    const now = new Date();
    setNowMs(now.getTime());
    upsertTimer.mutate({
      kind: activeTimer.kind,
      task_id: activeTimer.task_id,
      started_at: activeTimer.started_at,
      planned_seconds: activeTimer.planned_seconds,
      paused_at: now.toISOString(),
      paused_total_seconds: activeTimer.paused_total_seconds,
    });
  };

  const resume = () => {
    if (!activeTimer || !activeTimer.paused_at) return;
    const now = new Date();
    const pausedDuration = Math.max(
      0,
      Math.floor(
        (now.getTime() - new Date(activeTimer.paused_at).getTime()) / 1000,
      ),
    );
    setNowMs(now.getTime());
    upsertTimer.mutate({
      kind: activeTimer.kind,
      task_id: activeTimer.task_id,
      started_at: activeTimer.started_at,
      planned_seconds: activeTimer.planned_seconds,
      paused_at: null,
      paused_total_seconds: activeTimer.paused_total_seconds + pausedDuration,
    });
  };

  const reset = () => {
    completedLockKeys.clear();
    if (!activeTimer) return;
    clearTimer.mutate();
  };

  const skip = () => {
    completedLockKeys.clear();
    const next: FocusKind = selectedKind === "focus" ? "short_break" : "focus";
    setLocalKind(next);
    if (!activeTimer) return;
    clearTimer.mutate();
  };

  return {
    activeTimer,
    activeTaskTitle,
    selectedKind,
    setSelectedKind: setLocalKind,
    selectedTaskId,
    setSelectedTaskId: setLocalTaskId,
    remainingSeconds,
    plannedSeconds: activeTimer?.planned_seconds ?? getPlannedForKind(selectedKind),
    isRunning,
    isPaused,
    pomodoro,
    timezone: settings?.timezone ?? "Asia/Jakarta",
    timeFormat: settings?.time_format ?? "24h",
    start,
    pause,
    resume,
    reset,
    skip,
  };
}
