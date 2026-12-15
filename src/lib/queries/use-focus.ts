"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { ActiveTimer, FocusKind, FocusSession } from "@/types/database";

export const FOCUS_SESSIONS_QUERY_KEY = ["focus_sessions"] as const;
export const ACTIVE_TIMER_QUERY_KEY = ["active_timer"] as const;

export function getFocusSessionsQueryKey(userId: string) {
  return ["focus_sessions", userId] as const;
}

export function getActiveTimerQueryKey(userId: string) {
  return ["active_timer", userId] as const;
}

function shouldInvalidateRemote(isCloudMode: boolean): boolean {
  return (
    isCloudMode &&
    (typeof navigator === "undefined" || navigator.onLine)
  );
}

export function useFocusSessions() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getFocusSessionsQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<FocusSession[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<FocusSession[]>(queryKey) ?? [];
      }
      const { data, error } = await supabase
        .from("focus_sessions")
        .select("*")
        .order("started_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as FocusSession[];
    },
  });
}

export function useActiveTimer() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getActiveTimerQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<ActiveTimer | null> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<ActiveTimer | null>(queryKey) ?? null;
      }
      const { data, error } = await supabase
        .from("active_timer")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as ActiveTimer | null;
    },
  });
}

export function useUpsertActiveTimer() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getActiveTimerQueryKey(userId);

  return useMutation({
    mutationFn: async (timer: Omit<ActiveTimer, "user_id">) => {
      const full: ActiveTimer = { user_id: userId, ...timer };
      await syncWrite({
        table: "active_timer",
        op: "upsert",
        payload: full as unknown as Record<string, unknown>,
        onConflict: "user_id",
      });
      return full;
    },
    onMutate: async (timer) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<ActiveTimer | null>(queryKey);
      queryClient.setQueryData<ActiveTimer | null>(queryKey, {
        user_id: userId,
        ...timer,
      });
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(queryKey, ctx.prev);
      }
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui timer");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useClearActiveTimer() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getActiveTimerQueryKey(userId);

  return useMutation({
    mutationFn: async () => {
      await syncWrite({
        table: "active_timer",
        op: "delete",
        payload: {},
        match: { user_id: userId },
      });
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<ActiveTimer | null>(queryKey);
      queryClient.setQueryData<ActiveTimer | null>(queryKey, null);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(queryKey, ctx.prev);
      }
      toast.error(err instanceof Error ? err.message : "Gagal mereset timer");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export interface LogFocusSessionInput {
  id?: string;
  task_id: string | null;
  area_id: string | null;
  kind: FocusKind;
  started_at: string;
  duration_seconds: number;
  completed: boolean;
}

export function useLogFocusSession() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getFocusSessionsQueryKey(userId);

  const mutation = useMutation({
    mutationFn: async (input: LogFocusSessionInput & { id: string }) => {
      const existing = queryClient.getQueryData<FocusSession[]>(queryKey) ?? [];
      const session: FocusSession = existing.find((s) => s.id === input.id) ?? {
        id: input.id,
        user_id: userId,
        task_id: input.task_id,
        area_id: input.area_id,
        kind: input.kind,
        started_at: input.started_at,
        duration_seconds: input.duration_seconds,
        completed: input.completed,
        created_at: new Date().toISOString(),
      };
      await syncWrite({
        table: "focus_sessions",
        op: "insert",
        payload: session as unknown as Record<string, unknown>,
      });
      return session;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<FocusSession[]>(queryKey) ?? [];
      const optimistic: FocusSession = {
        id: input.id,
        user_id: userId,
        task_id: input.task_id,
        area_id: input.area_id,
        kind: input.kind,
        started_at: input.started_at,
        duration_seconds: input.duration_seconds,
        completed: input.completed,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData<FocusSession[]>(queryKey, [optimistic, ...prev]);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKey, ctx.prev);
      }
      toast.error(err instanceof Error ? err.message : "Gagal mencatat sesi fokus");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  return {
    ...mutation,
    mutate: (
      input: LogFocusSessionInput,
      options?: Parameters<typeof mutation.mutate>[1],
    ) => mutation.mutate({ ...input, id: input.id ?? generateId() }, options),
    mutateAsync: (
      input: LogFocusSessionInput,
      options?: Parameters<typeof mutation.mutateAsync>[1],
    ) => mutation.mutateAsync({ ...input, id: input.id ?? generateId() }, options),
  };
}
