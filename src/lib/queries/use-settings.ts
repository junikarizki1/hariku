"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/components/providers/theme-provider";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { DEFAULT_TIMEZONE } from "@/lib/time";
import type { PomodoroSettings, ThemeMode, TimeFormat, UserSettings } from "@/types/database";

export const SETTINGS_QUERY_KEY = ["user_settings"] as const;

export function getSettingsQueryKey(userId: string) {
  return ["user_settings", userId] as const;
}

function shouldInvalidateRemote(isCloudMode: boolean): boolean {
  return (
    isCloudMode &&
    (typeof navigator === "undefined" || navigator.onLine)
  );
}

export const DEFAULT_SETTINGS: Omit<UserSettings, "user_id" | "updated_at"> = {
  theme: "system",
  timezone: DEFAULT_TIMEZONE,
  time_format: "24h",
  week_starts_on: 1,
  pomodoro: { focus: 25, short: 5, long: 15, cycles: 4 },
};

export function useSettings() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const { setTheme } = useTheme();
  const queryClient = useQueryClient();
  const syncedThemeRef = React.useRef<string | null>(null);
  const queryKey = getSettingsQueryKey(userId);

  const query = useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<UserSettings> => {
      const existing = queryClient.getQueryData<UserSettings>(queryKey);
      const fallback: UserSettings = existing ?? {
        user_id: userId,
        ...DEFAULT_SETTINGS,
        updated_at: new Date().toISOString(),
      };
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) return fallback;

      const { data, error } = await supabase
        .from("user_settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        const cloudRow: UserSettings = {
          ...fallback,
          user_id: user.id,
        };
        await supabase.from("user_settings").upsert(cloudRow);
        return cloudRow;
      }
      return data as UserSettings;
    },
  });

  // Sinkronkan tema tersimpan dari server ke next-themes saat dimuat/diperbarui
  React.useEffect(() => {
    if (query.data?.theme && syncedThemeRef.current !== query.data.theme) {
      syncedThemeRef.current = query.data.theme;
      setTheme(query.data.theme);
    }
  }, [query.data?.theme, setTheme]);

  return query;
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const { setTheme } = useTheme();
  const queryKey = getSettingsQueryKey(userId);

  return useMutation({
    mutationFn: async (patch: {
      theme?: ThemeMode;
      timezone?: string;
      time_format?: TimeFormat;
      week_starts_on?: number;
      pomodoro?: PomodoroSettings;
    }) => {
      const current = queryClient.getQueryData<UserSettings>(queryKey);
      const next: UserSettings = {
        user_id: userId,
        theme: patch.theme ?? current?.theme ?? "system",
        timezone: patch.timezone ?? current?.timezone ?? DEFAULT_TIMEZONE,
        time_format: patch.time_format ?? current?.time_format ?? "24h",
        week_starts_on: patch.week_starts_on ?? current?.week_starts_on ?? 1,
        pomodoro: patch.pomodoro ?? current?.pomodoro ?? DEFAULT_SETTINGS.pomodoro,
        updated_at: new Date().toISOString(),
      };
      if (patch.theme) {
        setTheme(patch.theme);
      }
      await syncWrite({
        table: "user_settings",
        op: "upsert",
        payload: next as unknown as Record<string, unknown>,
        onConflict: "user_id",
      });
      return next;
    },
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<UserSettings>(queryKey);
      if (patch.theme) {
        setTheme(patch.theme);
      }
      const next: UserSettings = {
        user_id: userId,
        theme: patch.theme ?? prev?.theme ?? "system",
        timezone: patch.timezone ?? prev?.timezone ?? DEFAULT_TIMEZONE,
        time_format: patch.time_format ?? prev?.time_format ?? "24h",
        week_starts_on: patch.week_starts_on ?? prev?.week_starts_on ?? 1,
        pomodoro: patch.pomodoro ?? prev?.pomodoro ?? DEFAULT_SETTINGS.pomodoro,
        updated_at: new Date().toISOString(),
      };
      queryClient.setQueryData<UserSettings>(queryKey, next);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKey, ctx.prev);
        setTheme(ctx.prev.theme);
      }
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan pengaturan");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
