/// <reference lib="webworker" />

import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();

interface FocusTimerSwState {
  kind: "focus" | "short_break" | "long_break";
  started_at: string;
  planned_seconds: number;
  paused_at: string | null;
  paused_total_seconds: number;
  taskTitle: string | null;
  timeFormat: "12h" | "24h";
  timezone: string;
}

interface ExtendedNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  actions?: Array<{ action: string; title: string }>;
}

const FOCUS_TIMER_TAG = "hariku-focus-timer";
const FOCUS_DONE_TAG = "hariku-focus-done";

let activeFocusState: FocusTimerSwState | null = null;
let focusIntervalId: ReturnType<typeof setInterval> | null = null;

function clearFocusInterval() {
  if (focusIntervalId !== null) {
    clearInterval(focusIntervalId);
    focusIntervalId = null;
  }
}

function computeSwRemaining(state: FocusTimerSwState, nowMs = Date.now()): number {
  const startedMs = new Date(state.started_at).getTime();
  const refMs = state.paused_at ? new Date(state.paused_at).getTime() : nowMs;
  const elapsedSeconds = Math.max(
    0,
    Math.floor((refMs - startedMs) / 1000) - state.paused_total_seconds,
  );
  return Math.max(0, state.planned_seconds - elapsedSeconds);
}

function formatSwClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatSwEndClock(state: FocusTimerSwState): string {
  const endMs =
    new Date(state.started_at).getTime() +
    (state.planned_seconds + state.paused_total_seconds) * 1000;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: state.timezone || "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: state.timeFormat === "12h",
    }).format(new Date(endMs));
  } catch {
    const d = new Date(endMs);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

async function closeFocusTimerNotifications() {
  const existing = await self.registration.getNotifications({
    tag: FOCUS_TIMER_TAG,
  });
  for (const n of existing) {
    n.close();
  }
}

async function renderFocusNotification() {
  if (!activeFocusState) {
    clearFocusInterval();
    await closeFocusTimerNotifications();
    return;
  }

  const remaining = computeSwRemaining(activeFocusState);
  const kindLabel =
    activeFocusState.kind === "focus"
      ? "Fokus"
      : activeFocusState.kind === "short_break"
        ? "Istirahat"
        : "Istirahat Panjang";

  if (!activeFocusState.paused_at && remaining <= 0) {
    const finishedKind = activeFocusState.kind;
    activeFocusState = null;
    clearFocusInterval();
    await closeFocusTimerNotifications();

    const doneBody =
      finishedKind === "focus"
        ? "Sesi fokus selesai! Saatnya istirahat."
        : "Waktu istirahat selesai! Siap fokus lagi.";

    const doneOptions: ExtendedNotificationOptions = {
      body: doneBody,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: FOCUS_DONE_TAG,
      renotify: true,
      silent: false,
      requireInteraction: true,
      data: { url: "/fokus" },
    };

    await self.registration.showNotification("Hariku Timer", doneOptions);
    return;
  }

  const clock = formatSwClock(remaining);
  const title = activeFocusState.paused_at
    ? `⏸ ${kindLabel} Dijeda · ${clock}`
    : `⏱ ${kindLabel} · ${clock}`;

  const statusPart = activeFocusState.paused_at
    ? "Timer dijeda — ketuk Lanjutkan"
    : `Selesai pukul ${formatSwEndClock(activeFocusState)}`;
  const body = activeFocusState.taskTitle
    ? `${statusPart} • ${activeFocusState.taskTitle}`
    : statusPart;

  const options: ExtendedNotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: FOCUS_TIMER_TAG,
    renotify: false,
    silent: true,
    requireInteraction: true,
    data: { url: "/fokus", kind: "focus-timer" },
    actions: activeFocusState.paused_at
      ? [
          { action: "resume", title: "Lanjutkan" },
          { action: "reset", title: "Reset" },
        ]
      : [
          { action: "pause", title: "Jeda" },
          { action: "open", title: "Buka" },
        ],
  };

  await self.registration.showNotification(title, options);
}

self.addEventListener("message", (event) => {
  const data = event.data as
    | { type?: string; payload?: FocusTimerSwState | null }
    | undefined;
  if (!data?.type) return;

  if (data.type === "FOCUS_TIMER_SYNC") {
    activeFocusState = data.payload ?? null;
    clearFocusInterval();
    if (activeFocusState && !activeFocusState.paused_at) {
      focusIntervalId = setInterval(() => {
        void renderFocusNotification();
      }, 1000);
    }
    event.waitUntil(renderFocusNotification());
  }
});

// Web Push Notification handler (PRD Bagian 5.4)
self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload: {
    title?: string;
    body?: string;
    url?: string;
    tag?: string;
  } = {};

  try {
    payload = event.data.json() as typeof payload;
  } catch {
    payload = { title: "Hariku", body: event.data.text() };
  }

  const title = payload.title ?? "Pengingat Hariku";
  const options: NotificationOptions = {
    body: payload.body ?? "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: payload.tag ?? "hariku-reminder",
    data: { url: payload.url ?? "/" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  const action = event.action;

  if (action === "pause" || action === "resume" || action === "reset") {
    event.waitUntil(
      (async () => {
        if (action === "pause" && activeFocusState && !activeFocusState.paused_at) {
          activeFocusState = {
            ...activeFocusState,
            paused_at: new Date().toISOString(),
          };
          clearFocusInterval();
          await renderFocusNotification();
        } else if (action === "resume" && activeFocusState?.paused_at) {
          const pausedDuration = Math.max(
            0,
            Math.floor(
              (Date.now() - new Date(activeFocusState.paused_at).getTime()) / 1000,
            ),
          );
          activeFocusState = {
            ...activeFocusState,
            paused_at: null,
            paused_total_seconds:
              activeFocusState.paused_total_seconds + pausedDuration,
          };
          clearFocusInterval();
          focusIntervalId = setInterval(() => {
            void renderFocusNotification();
          }, 1000);
          await renderFocusNotification();
        } else if (action === "reset") {
          activeFocusState = null;
          clearFocusInterval();
          event.notification.close();
          await closeFocusTimerNotifications();
        }

        const clients = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        for (const client of clients) {
          client.postMessage({ type: "FOCUS_TIMER_ACTION", action });
        }
      })(),
    );
    return;
  }

  event.notification.close();
  const targetUrl =
    (event.notification.data as { url?: string } | undefined)?.url ?? "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            void client.focus();
            if ("navigate" in client) {
              return client.navigate(targetUrl);
            }
            return client;
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
