"use client";

import * as React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { Button } from "@/components/ui/button";
import { useUpdateSettings } from "@/lib/queries/use-settings";
import type { ThemeMode } from "@/types/database";

const emptySubscribe = () => () => {};

export function ThemeToggle() {
  const { theme } = useTheme();
  const updateSettings = useUpdateSettings();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const current: ThemeMode =
    mounted && (theme === "light" || theme === "dark" || theme === "system")
      ? theme
      : "system";

  const cycleTheme = () => {
    const order: ThemeMode[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(current) + 1) % order.length];
    updateSettings.mutate({ theme: next });
  };

  const label =
    current === "light"
      ? "Tema: Terang"
      : current === "dark"
        ? "Tema: Gelap"
        : "Tema: Otomatis";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={cycleTheme}
      aria-label={label}
      title={label}
    >
      {!mounted || current === "system" ? (
        <Monitor className="h-4 w-4" />
      ) : current === "light" ? (
        <Sun className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </Button>
  );
}
