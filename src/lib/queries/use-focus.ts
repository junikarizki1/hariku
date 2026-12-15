"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { ActiveTimer, FocusKind, FocusSession } from "@/types/database";

export const FOCUS_SESSIONS_QUERY_KEY = ["focus_sessions"] as const;
export const ACTIVE_TIMER_QUERY_KEY = ["active_timer"] as const;

export function useFocusSessions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: FOCUS_SESSIONS_QUERY_KEY,
    queryFn: async (): Promise<FocusSession[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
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
  const { user } = useAuth();
  return useQuery({
    queryKey: ACTIVE_TIMER_QUERY_KEY,
    queryFn: async (): Promise<ActiveTimer | null> => {
      const supabase = createClient();
      if (!supabase || !user) return null;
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
  const { userId } = useAuth();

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
      await queryClient.cancelQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
      const prev = queryClient.getQueryData<ActiveTimer | null>(
        ACTIVE_TIMER_QUERY_KEY,
      );
      queryClient.setQueryData<ActiveTimer | null>(ACTIVE_TIMER_QUERY_KEY, {
        user_id: userId,
        ...timer,
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(ACTIVE_TIMER_QUERY_KEY, ctx.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
    },
  });
}

export function useClearActiveTimer() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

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
      await queryClient.cancelQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
      const prev = queryClient.getQueryData<ActiveTimer | null>(
        ACTIVE_TIMER_QUERY_KEY,
      );
      queryClient.setQueryData<ActiveTimer | null>(ACTIVE_TIMER_QUERY_KEY, null);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(ACTIVE_TIMER_QUERY_KEY, ctx.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ACTIVE_TIMER_QUERY_KEY });
    },
  });
}

export function useLogFocusSession() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: {
      task_id: string | null;
      area_id: string | null;
      kind: FocusKind;
      started_at: string;
      duration_seconds: number;
      completed: boolean;
    }) => {
      const session: FocusSession = {
        id: generateId(),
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
      await queryClient.cancelQueries({ queryKey: FOCUS_SESSIONS_QUERY_KEY });
      const prev =
        queryClient.getQueryData<FocusSession[]>(FOCUS_SESSIONS_QUERY_KEY) ?? [];
      const optimistic: FocusSession = {
        id: generateId(),
        user_id: userId,
        task_id: input.task_id,
        area_id: input.area_id,
        kind: input.kind,
        started_at: input.started_at,
        duration_seconds: input.duration_seconds,
        completed: input.completed,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData<FocusSession[]>(FOCUS_SESSIONS_QUERY_KEY, [
        optimistic,
        ...prev,
      ]);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(FOCUS_SESSIONS_QUERY_KEY, ctx.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: FOCUS_SESSIONS_QUERY_KEY });
    },
  });
}
