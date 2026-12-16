"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pause, PictureInPicture2, Play, Timer, X } from "lucide-react";
import { formatTimerClock, useTimer } from "@/hooks/use-timer";
import {
  getNotificationPermission,
  syncFocusTimerToServiceWorker,
} from "@/lib/notifications";
import { cn } from "@/lib/utils";

interface DocumentPictureInPictureApi {
  requestWindow: (options?: {
    width?: number;
    height?: number;
  }) => Promise<Window>;
}

function getKindLabel(kind: "focus" | "short_break" | "long_break") {
  if (kind === "short_break") return "Istirahat";
  if (kind === "long_break") return "Istirahat Panjang";
  return "Fokus";
}

export function FocusTopBar() {
  const pathname = usePathname();
  const timer = useTimer();
  const pipWindowRef = React.useRef<Window | null>(null);
  const timerRef = React.useRef(timer);
  React.useEffect(() => {
    timerRef.current = timer;
  });

  const supportsPip = React.useSyncExternalStore(
    () => () => {},
    () =>
      typeof window !== "undefined" &&
      "documentPictureInPicture" in window,
    () => false,
  );

  // Sinkronkan timer aktif ke Service Worker agar tampil di atas layar HP (notifikasi)
  React.useEffect(() => {
    const pushSync = () => {
      if (getNotificationPermission() !== "granted") return;
      if (!timer.activeTimer) {
        void syncFocusTimerToServiceWorker(null);
        return;
      }
      void syncFocusTimerToServiceWorker({
        kind: timer.activeTimer.kind,
        started_at: timer.activeTimer.started_at,
        planned_seconds: timer.activeTimer.planned_seconds,
        paused_at: timer.activeTimer.paused_at,
        paused_total_seconds: timer.activeTimer.paused_total_seconds,
        taskTitle: timer.activeTaskTitle,
        timeFormat: timer.timeFormat,
        timezone: timer.timezone,
      });
    };

    pushSync();

    const onVisibility = () => {
      pushSync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [
    timer.activeTimer,
    timer.activeTaskTitle,
    timer.timeFormat,
    timer.timezone,
  ]);

  // Terima aksi Jeda / Lanjutkan / Reset dari tombol notifikasi di atas layar HP
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; action?: string } | undefined;
      if (data?.type !== "FOCUS_TIMER_ACTION") return;
      if (data.action === "pause") timerRef.current.pause();
      else if (data.action === "resume") timerRef.current.resume();
      else if (data.action === "reset") timerRef.current.reset();
    };

    navigator.serviceWorker.addEventListener("message", onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onSwMessage);
    };
  }, []);

  // Perbarui isi jendela Picture-in-Picture (jika sedang dibuka)
  React.useEffect(() => {
    const pipWin = pipWindowRef.current;
    if (!pipWin || pipWin.closed) return;
    if (!timer.activeTimer) {
      pipWin.close();
      pipWindowRef.current = null;
      return;
    }
    const clockEl = pipWin.document.getElementById("hariku-pip-clock");
    const statusEl = pipWin.document.getElementById("hariku-pip-status");
    if (clockEl) {
      clockEl.textContent = formatTimerClock(timer.remainingSeconds);
    }
    if (statusEl) {
      const label = getKindLabel(timer.activeTimer.kind);
      statusEl.textContent = timer.isPaused ? `${label} (Dijeda)` : label;
    }
  }, [timer.activeTimer, timer.remainingSeconds, timer.isPaused]);

  const handleOpenPip = async () => {
    const api = (
      window as unknown as {
        documentPictureInPicture?: DocumentPictureInPictureApi;
      }
    ).documentPictureInPicture;
    if (!api || !timer.activeTimer) return;

    try {
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.focus();
        return;
      }
      const pipWin = await api.requestWindow({ width: 260, height: 110 });
      pipWindowRef.current = pipWin;
      pipWin.document.title = "Timer Fokus — Hariku";
      pipWin.document.body.style.cssText =
        "margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#0f172a;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;gap:4px;";
      const status = pipWin.document.createElement("div");
      status.id = "hariku-pip-status";
      status.style.cssText = "font-size:12px;color:#94a3b8;font-weight:600;";
      status.textContent = timer.isPaused
        ? `${getKindLabel(timer.activeTimer.kind)} (Dijeda)`
        : getKindLabel(timer.activeTimer.kind);

      const clock = pipWin.document.createElement("div");
      clock.id = "hariku-pip-clock";
      clock.style.cssText =
        "font-size:36px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:0.04em;";
      clock.textContent = formatTimerClock(timer.remainingSeconds);

      pipWin.document.body.replaceChildren(status, clock);
    } catch {
      // Abaikan jika PiP dibatalkan/tidak diizinkan
    }
  };

  if (!timer.activeTimer) return null;

  const label = getKindLabel(timer.activeTimer.kind);
  const onFocusPage = pathname.startsWith("/fokus");

  return (
    <div
      role="status"
      aria-label="Timer fokus aktif"
      className={cn(
        "flex items-center justify-between gap-2 border-b border-primary/20 bg-primary/10 px-3 py-1.5 text-xs sm:px-6",
        onFocusPage && "hidden md:flex",
      )}
    >
      <Link
        href="/fokus"
        className="flex items-center gap-2 min-w-0 font-medium text-foreground hover:opacity-80"
      >
        <span
          className={cn(
            "h-2 w-2 rounded-full shrink-0",
            timer.isPaused ? "bg-amber-500" : "bg-emerald-500 animate-pulse",
          )}
        />
        <Timer className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="font-mono text-sm font-bold tabular-nums text-primary shrink-0">
          {formatTimerClock(timer.remainingSeconds)}
        </span>
        <span className="truncate text-muted-foreground">
          {label}
          {timer.isPaused ? " (Dijeda)" : ""}
          {timer.activeTaskTitle ? ` · ${timer.activeTaskTitle}` : ""}
        </span>
      </Link>

      <div className="flex items-center gap-1 shrink-0">
        {timer.isPaused ? (
          <button
            type="button"
            onClick={timer.resume}
            aria-label="Lanjutkan timer"
            className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-[11px] font-medium text-primary-foreground cursor-pointer"
          >
            <Play className="h-3 w-3" />
            <span>Lanjut</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={timer.pause}
            aria-label="Jeda timer"
            className="inline-flex h-7 items-center gap-1 rounded-md bg-secondary px-2 text-[11px] font-medium text-secondary-foreground cursor-pointer"
          >
            <Pause className="h-3 w-3" />
            <span>Jeda</span>
          </button>
        )}

        {supportsPip && (
          <button
            type="button"
            onClick={() => void handleOpenPip()}
            aria-label="Buka timer mengambang"
            title="Jendela Mini Mengambang"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={timer.reset}
          aria-label="Hentikan timer"
          title="Reset timer"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-destructive cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
