"use client";

import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { cn } from "@/lib/utils";

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { syncState, pendingCount } = useOnlineStatus();

  return (
    <div
      role="status"
      aria-live="polite"
      title={
        syncState === "offline"
          ? `Offline${pendingCount > 0 ? ` (${pendingCount} antrean)` : ""}`
          : syncState === "syncing"
            ? `Menyinkronkan ${pendingCount} perubahan...`
            : "Tersinkron"
      }
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        syncState === "offline" &&
          "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
        syncState === "syncing" &&
          "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300",
        syncState === "synced" &&
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      )}
    >
      {syncState === "offline" && <CloudOff className="h-3.5 w-3.5" />}
      {syncState === "syncing" && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
      {syncState === "synced" && <Cloud className="h-3.5 w-3.5" />}
      {!compact && (
        <span>
          {syncState === "offline"
            ? `Offline${pendingCount > 0 ? ` (${pendingCount})` : ""}`
            : syncState === "syncing"
              ? "Menyinkronkan"
              : "Tersinkron"}
        </span>
      )}
    </div>
  );
}
