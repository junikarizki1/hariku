import { getActiveServiceWorkerRegistration } from "@/lib/push-client";
import type { ActiveTimer, TimeFormat } from "@/types/database";

export type AppNotificationPermission =
  | NotificationPermission
  | "unsupported";

export interface AppNotificationAction {
  action: string;
  title: string;
}

export interface ShowAppNotificationOptions {
  body?: string;
  tag?: string;
  url?: string;
  silent?: boolean;
  renotify?: boolean;
  requireInteraction?: boolean;
  actions?: AppNotificationAction[];
}

export interface FocusTimerSwPayload {
  kind: ActiveTimer["kind"];
  started_at: string;
  planned_seconds: number;
  paused_at: string | null;
  paused_total_seconds: number;
  taskTitle: string | null;
  timeFormat: TimeFormat;
  timezone: string;
}

export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission(): AppNotificationPermission {
  if (!isNotificationSupported()) return "unsupported";
  return Notification.permission;
}

const permissionListeners = new Set<() => void>();

export function notifyPermissionListeners() {
  for (const listener of permissionListeners) {
    listener();
  }
}

export function subscribeNotificationPermission(listener: () => void): () => void {
  permissionListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      permissionListeners.delete(listener);
    };
  }
  const onFocus = () => listener();
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
  return () => {
    permissionListeners.delete(listener);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onFocus);
  };
}

export async function requestNotificationPermission(): Promise<AppNotificationPermission> {
  if (!isNotificationSupported()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    const res = await Notification.requestPermission();
    notifyPermissionListeners();
    return res;
  } catch {
    return Notification.permission;
  }
}

async function getServiceWorkerTarget(): Promise<ServiceWorker | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  if (navigator.serviceWorker.controller) {
    return navigator.serviceWorker.controller;
  }
  try {
    const reg = await getActiveServiceWorkerRegistration(1200);
    return reg?.active ?? reg?.waiting ?? reg?.installing ?? null;
  } catch {
    return null;
  }
}

export async function postMessageToServiceWorker(
  message: unknown,
): Promise<boolean> {
  const target = await getServiceWorkerTarget();
  if (!target) return false;
  try {
    target.postMessage(message);
    return true;
  } catch {
    return false;
  }
}

export async function showAppNotification(
  title: string,
  options: ShowAppNotificationOptions = {},
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return false;
  }

  const notifOptions: NotificationOptions & {
    renotify?: boolean;
    actions?: AppNotificationAction[];
  } = {
    body: options.body ?? "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: options.tag ?? "hariku-notification",
    silent: options.silent ?? false,
    renotify: options.renotify ?? false,
    requireInteraction: options.requireInteraction ?? false,
    data: { url: options.url ?? "/" },
    ...(options.actions ? { actions: options.actions } : {}),
  };

  try {
    const reg = await getActiveServiceWorkerRegistration(1000);
    if (reg) {
      await reg.showNotification(title, notifOptions);
      return true;
    }
  } catch {
    // Lanjutkan ke fallback Notification API standar
  }

  try {
    const notif = new Notification(title, {
      body: notifOptions.body,
      icon: notifOptions.icon,
      tag: notifOptions.tag,
      silent: notifOptions.silent,
    });
    if (options.url) {
      notif.onclick = () => {
        window.focus();
        window.location.assign(options.url!);
        notif.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncFocusTimerToServiceWorker(
  payload: FocusTimerSwPayload | null,
): Promise<void> {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return;
  }
  await postMessageToServiceWorker({
    type: "FOCUS_TIMER_SYNC",
    payload,
  });
}
