"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";

interface AppStateContextValue {
  selectedAreaId: string | "all";
  setSelectedAreaId: (id: string | "all") => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  quickAddDefaultText: string;
  openQuickAdd: (defaultText?: string) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

const AppStateContext = React.createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [selectedAreaId, setSelectedAreaId] = React.useState<string | "all">("all");
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [quickAddDefaultText, setQuickAddDefaultText] = React.useState("");
  const [commandOpen, setCommandOpen] = React.useState(false);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const openQuickAdd = React.useCallback((defaultText = "") => {
    setQuickAddDefaultText(defaultText);
    setQuickAddOpen(true);
  }, []);

  // Langganan Supabase Realtime untuk sinkronisasi otomatis antar tab & perangkat
  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase || !user) return;

    const channel = supabase
      .channel(`hariku-realtime-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks" },
        () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "subtasks" },
        () => queryClient.invalidateQueries({ queryKey: ["subtasks"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "events" },
        () => queryClient.invalidateQueries({ queryKey: ["events"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notes" },
        () => queryClient.invalidateQueries({ queryKey: ["notes"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "habits" },
        () => queryClient.invalidateQueries({ queryKey: ["habits"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "habit_logs" },
        () => queryClient.invalidateQueries({ queryKey: ["habit_logs"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "active_timer" },
        () => queryClient.invalidateQueries({ queryKey: ["active_timer"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "areas" },
        () => queryClient.invalidateQueries({ queryKey: ["areas"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_settings" },
        () => queryClient.invalidateQueries({ queryKey: ["user_settings"] }),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, user]);

  return (
    <AppStateContext.Provider
      value={{
        selectedAreaId,
        setSelectedAreaId,
        quickAddOpen,
        setQuickAddOpen,
        quickAddDefaultText,
        openQuickAdd,
        commandOpen,
        setCommandOpen,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = React.useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState harus dipakai di dalam AppStateProvider");
  }
  return ctx;
}
