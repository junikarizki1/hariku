"use client";

import * as React from "react";
import {
  getNotificationPermission,
  subscribeNotificationPermission,
  type AppNotificationPermission,
} from "@/lib/notifications";

export function useNotificationPermission(): AppNotificationPermission {
  return React.useSyncExternalStore(
    subscribeNotificationPermission,
    getNotificationPermission,
    () => "default" as AppNotificationPermission,
  );
}
