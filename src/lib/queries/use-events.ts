"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { CalendarEvent } from "@/types/database";

export const EVENTS_QUERY_KEY = ["events"] as const;

export function getEventsQueryKey(userId: string) {
  return ["events", userId] as const;
}

function shouldInvalidateRemote(isCloudMode: boolean): boolean {
  return (
    isCloudMode &&
    (typeof navigator === "undefined" || navigator.onLine)
  );
}

export function useEvents() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getEventsQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<CalendarEvent[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];
      }
      const { data, error } = await supabase
        .from("events")
        .select("*")
        .is("deleted_at", null)
        .order("starts_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as CalendarEvent[];
    },
  });
}

export interface CreateEventInput {
  id?: string;
  title: string;
  area_id?: string | null;
  notes?: string | null;
  location?: string | null;
  starts_at: string;
  ends_at?: string | null;
  all_day?: boolean;
  rrule?: string | null;
  rrule_until?: string | null;
  reminder_offsets?: number[];
}

export function useCreateEvent() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getEventsQueryKey(userId);

  const mutation = useMutation({
    mutationFn: async (input: CreateEventInput & { id: string }) => {
      const now = new Date().toISOString();
      const existing = queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];
      const ev: CalendarEvent = existing.find((e) => e.id === input.id) ?? {
        id: input.id,
        user_id: userId,
        area_id: input.area_id ?? null,
        title: input.title.trim(),
        notes: input.notes ?? null,
        location: input.location ?? null,
        starts_at: input.starts_at,
        ends_at:
          input.ends_at ??
          new Date(new Date(input.starts_at).getTime() + 60 * 60 * 1000).toISOString(),
        all_day: input.all_day ?? false,
        rrule: input.rrule ?? null,
        rrule_until: input.rrule_until ?? null,
        exceptions: [],
        reminder_offsets: input.reminder_offsets ?? [10],
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      await syncWrite({
        table: "events",
        op: "insert",
        payload: ev as unknown as Record<string, unknown>,
      });
      return ev;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      const optimistic: CalendarEvent = {
        id: input.id,
        user_id: userId,
        area_id: input.area_id ?? null,
        title: input.title.trim(),
        notes: input.notes ?? null,
        location: input.location ?? null,
        starts_at: input.starts_at,
        ends_at:
          input.ends_at ??
          new Date(new Date(input.starts_at).getTime() + 60 * 60 * 1000).toISOString(),
        all_day: input.all_day ?? false,
        rrule: input.rrule ?? null,
        rrule_until: input.rrule_until ?? null,
        exceptions: [],
        reminder_offsets: input.reminder_offsets ?? [10],
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<CalendarEvent[]>(queryKey, [...prev, optimistic]);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan jadwal");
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
      input: CreateEventInput,
      options?: Parameters<typeof mutation.mutate>[1],
    ) => mutation.mutate({ ...input, id: input.id ?? generateId() }, options),
    mutateAsync: (
      input: CreateEventInput,
      options?: Parameters<typeof mutation.mutateAsync>[1],
    ) => mutation.mutateAsync({ ...input, id: input.id ?? generateId() }, options),
  };
}

export function useUpdateEvent() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getEventsQueryKey(userId);

  return useMutation({
    mutationFn: async (
      input: Partial<Omit<CalendarEvent, "id" | "user_id" | "created_at">> & {
        id: string;
      },
    ) => {
      const { id, ...rest } = input;
      const now = new Date().toISOString();
      await syncWrite({
        table: "events",
        op: "update",
        payload: { ...rest, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      queryClient.setQueryData<CalendarEvent[]>(
        queryKey,
        prev.map((e) => (e.id === input.id ? { ...e, ...input, updated_at: now } : e)),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui jadwal");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getEventsQueryKey(userId);

  return useMutation({
    mutationFn: async (id: string) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "events",
        op: "update",
        payload: { deleted_at: now, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];
      queryClient.setQueryData<CalendarEvent[]>(
        queryKey,
        prev.filter((e) => e.id !== id),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menghapus jadwal");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
