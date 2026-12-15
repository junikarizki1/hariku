"use client";

import * as React from "react";
import {
  getOfflineQueue,
  isQueueFlushing,
  subscribeOfflineQueue,
} from "@/lib/offline-queue";

export type SyncState = "offline" | "syncing" | "synced";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
    ? navigator.onLine
    : true;
}

export function useOnlineStatus() {
  const isOnline = React.useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    () => true,
  );
  const [pendingCount, setPendingCount] = React.useState<number>(0);
  const [flushing, setFlushing] = React.useState<boolean>(false);

  React.useEffect(() => {
    let mounted = true;
    const updateQueue = async () => {
      const items = await getOfflineQueue();
      if (!mounted) return;
      setPendingCount(items.length);
      setFlushing(isQueueFlushing());
    };

    void updateQueue();

    const unsub = subscribeOfflineQueue(() => {
      void updateQueue();
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const syncState: SyncState = !isOnline
    ? "offline"
    : flushing || pendingCount > 0
      ? "syncing"
      : "synced";

  return { isOnline, pendingCount, flushing, syncState };
}
