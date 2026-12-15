"use client";

import * as React from "react";
import {
  getOfflineQueue,
  isQueueFlushing,
  subscribeOfflineQueue,
} from "@/lib/offline-queue";

export type SyncState = "offline" | "syncing" | "synced";

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = React.useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [pendingCount, setPendingCount] = React.useState<number>(0);
  const [flushing, setFlushing] = React.useState<boolean>(false);

  React.useEffect(() => {
    const updateOnline = () => setIsOnline(navigator.onLine);
    const updateQueue = async () => {
      const items = await getOfflineQueue();
      setPendingCount(items.length);
      setFlushing(isQueueFlushing());
    };

    updateOnline();
    void updateQueue();

    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    const unsub = subscribeOfflineQueue(() => {
      void updateQueue();
    });

    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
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
