"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { Habit, HabitKind, HabitLog } from "@/types/database";

export const HABITS_QUERY_KEY = ["habits"] as const;
export const HABIT_LOGS_QUERY_KEY = ["habit_logs"] as const;

export function useHabits() {
  const { user } = useAuth();
  return useQuery({
    queryKey: HABITS_QUERY_KEY,
    queryFn: async (): Promise<Habit[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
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
  const { user } = useAuth();
  return useQuery({
    queryKey: HABIT_LOGS_QUERY_KEY,
    queryFn: async (): Promise<HabitLog[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
      const { data, error } = await supabase
        .from("habit_logs")
        .select("*")
        .order("log_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as HabitLog[];
    },
  });
}

export function useCreateHabit() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: {
      name: string;
      area_id?: string | null;
      color?: string;
      kind?: HabitKind;
      target?: number | null;
      unit?: string | null;
      schedule_days?: number[];
      weekly_target?: number | null;
    }) => {
      const now = new Date().toISOString();
      const habit: Habit = {
        id: generateId(),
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
        reminder_time: null,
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
      await queryClient.cancelQueries({ queryKey: HABITS_QUERY_KEY });
      const prev = queryClient.getQueryData<Habit[]>(HABITS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const optimistic: Habit = {
        id: generateId(),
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
        reminder_time: null,
        archived: false,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Habit[]>(HABITS_QUERY_KEY, [...prev, optimistic]);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(HABITS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: HABITS_QUERY_KEY });
    },
  });
}

export function useDeleteHabit() {
  const queryClient = useQueryClient();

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
      await queryClient.cancelQueries({ queryKey: HABITS_QUERY_KEY });
      const prev = queryClient.getQueryData<Habit[]>(HABITS_QUERY_KEY) ?? [];
      queryClient.setQueryData<Habit[]>(
        HABITS_QUERY_KEY,
        prev.filter((h) => h.id !== id),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(HABITS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: HABITS_QUERY_KEY });
    },
  });
}

export function useUpsertHabitLog() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: {
      habit_id: string;
      log_date: string;
      value: number;
    }) => {
      const now = new Date().toISOString();
      const existing = (
        queryClient.getQueryData<HabitLog[]>(HABIT_LOGS_QUERY_KEY) ?? []
      ).find(
        (l) => l.habit_id === input.habit_id && l.log_date === input.log_date,
      );

      const log: HabitLog = {
        id: existing?.id ?? generateId(),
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
      await queryClient.cancelQueries({ queryKey: HABIT_LOGS_QUERY_KEY });
      const prev =
        queryClient.getQueryData<HabitLog[]>(HABIT_LOGS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const idx = prev.findIndex(
        (l) => l.habit_id === input.habit_id && l.log_date === input.log_date,
      );
      const next = [...prev];
      if (idx >= 0) {
        next[idx] = { ...next[idx], value: Math.max(0, input.value), updated_at: now };
      } else {
        next.unshift({
          id: generateId(),
          user_id: userId,
          habit_id: input.habit_id,
          log_date: input.log_date,
          value: Math.max(0, input.value),
          created_at: now,
          updated_at: now,
        });
      }
      queryClient.setQueryData<HabitLog[]>(HABIT_LOGS_QUERY_KEY, next);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(HABIT_LOGS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: HABIT_LOGS_QUERY_KEY });
    },
  });
}
