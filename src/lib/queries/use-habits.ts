"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { Habit, HabitKind, HabitLog } from "@/types/database";

export const HABITS_QUERY_KEY = ["habits"] as const;
export const HABIT_LOGS_QUERY_KEY = ["habit_logs"] as const;

export function getHabitsQueryKey(userId: string) {
  return ["habits", userId] as const;
}

export function getHabitLogsQueryKey(userId: string) {
  return ["habit_logs", userId] as const;
}

function shouldInvalidateRemote(isCloudMode: boolean): boolean {
  return (
    isCloudMode &&
    (typeof navigator === "undefined" || navigator.onLine)
  );
}

export function useHabits() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getHabitsQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<Habit[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<Habit[]>(queryKey) ?? [];
      }
      const { data, error } = await supabase
        .from("habits")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Habit[];
    },
  });
}

export function useHabitLogs() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getHabitLogsQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<HabitLog[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<HabitLog[]>(queryKey) ?? [];
      }
      const { data, error } = await supabase
        .from("habit_logs")
        .select("*")
        .order("log_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as HabitLog[];
    },
  });
}

export interface CreateHabitInput {
  id?: string;
  name: string;
  area_id?: string | null;
  color?: string;
  kind?: HabitKind;
  target?: number | null;
  unit?: string | null;
  schedule_days?: number[];
  weekly_target?: number | null;
  reminder_time?: string | null;
}

export function useCreateHabit() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getHabitsQueryKey(userId);

  const mutation = useMutation({
    mutationFn: async (input: CreateHabitInput & { id: string }) => {
      const now = new Date().toISOString();
      const existing = queryClient.getQueryData<Habit[]>(queryKey) ?? [];
      const habit: Habit = existing.find((h) => h.id === input.id) ?? {
        id: input.id,
        user_id: userId,
        area_id: input.area_id ?? null,
        name: input.name.trim(),
        icon: null,
        color: input.color ?? "#22c55e",
        kind: input.kind ?? "check",
        target: input.kind === "count" ? input.target ?? 1 : null,
        unit: input.kind === "count" ? input.unit ?? "kali" : null,
        schedule_days: input.schedule_days ?? [0, 1, 2, 3, 4, 5, 6],
        weekly_target: input.weekly_target ?? null,
        reminder_time: input.reminder_time ?? null,
        archived: false,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      await syncWrite({
        table: "habits",
        op: "insert",
        payload: habit as unknown as Record<string, unknown>,
      });
      return habit;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Habit[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      const optimistic: Habit = {
        id: input.id,
        user_id: userId,
        area_id: input.area_id ?? null,
        name: input.name.trim(),
        icon: null,
        color: input.color ?? "#22c55e",
        kind: input.kind ?? "check",
        target: input.kind === "count" ? input.target ?? 1 : null,
        unit: input.kind === "count" ? input.unit ?? "kali" : null,
        schedule_days: input.schedule_days ?? [0, 1, 2, 3, 4, 5, 6],
        weekly_target: input.weekly_target ?? null,
        reminder_time: input.reminder_time ?? null,
        archived: false,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Habit[]>(queryKey, [...prev, optimistic]);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan kebiasaan");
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
      input: CreateHabitInput,
      options?: Parameters<typeof mutation.mutate>[1],
    ) => mutation.mutate({ ...input, id: input.id ?? generateId() }, options),
    mutateAsync: (
      input: CreateHabitInput,
      options?: Parameters<typeof mutation.mutateAsync>[1],
    ) => mutation.mutateAsync({ ...input, id: input.id ?? generateId() }, options),
  };
}

export function useDeleteHabit() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getHabitsQueryKey(userId);

  return useMutation({
    mutationFn: async (id: string) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "habits",
        op: "update",
        payload: { deleted_at: now, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Habit[]>(queryKey) ?? [];
      queryClient.setQueryData<Habit[]>(
        queryKey,
        prev.filter((h) => h.id !== id),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menghapus kebiasaan");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useUpsertHabitLog() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getHabitLogsQueryKey(userId);

  const mutation = useMutation({
    mutationFn: async (input: {
      id: string;
      habit_id: string;
      log_date: string;
      value: number;
    }) => {
      const now = new Date().toISOString();
      const existing = (
        queryClient.getQueryData<HabitLog[]>(queryKey) ?? []
      ).find(
        (l) => l.habit_id === input.habit_id && l.log_date === input.log_date,
      );

      const log: HabitLog = {
        id: existing?.id ?? input.id,
        user_id: userId,
        habit_id: input.habit_id,
        log_date: input.log_date,
        value: Math.max(0, input.value),
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };

      await syncWrite({
        table: "habit_logs",
        op: "upsert",
        payload: log as unknown as Record<string, unknown>,
        onConflict: "habit_id,log_date",
      });

      return log;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<HabitLog[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      const idx = prev.findIndex(
        (l) => l.habit_id === input.habit_id && l.log_date === input.log_date,
      );
      const next = [...prev];
      if (idx >= 0) {
        next[idx] = { ...next[idx], value: Math.max(0, input.value), updated_at: now };
      } else {
        next.unshift({
          id: input.id,
          user_id: userId,
          habit_id: input.habit_id,
          log_date: input.log_date,
          value: Math.max(0, input.value),
          created_at: now,
          updated_at: now,
        });
      }
      queryClient.setQueryData<HabitLog[]>(queryKey, next);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal mencatat kebiasaan");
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
      input: { id?: string; habit_id: string; log_date: string; value: number },
      options?: Parameters<typeof mutation.mutate>[1],
    ) => mutation.mutate({ ...input, id: input.id ?? generateId() }, options),
    mutateAsync: (
      input: { id?: string; habit_id: string; log_date: string; value: number },
      options?: Parameters<typeof mutation.mutateAsync>[1],
    ) => mutation.mutateAsync({ ...input, id: input.id ?? generateId() }, options),
  };
}
