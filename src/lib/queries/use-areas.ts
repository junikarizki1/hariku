"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { Area } from "@/types/database";

const DEFAULT_AREAS: Array<{ name: string; color: string; icon: string; sort_order: number }> = [
  { name: "Kerja", color: "#6366f1", icon: "briefcase", sort_order: 1 },
  { name: "Kuliah", color: "#0ea5e9", icon: "graduation-cap", sort_order: 2 },
  { name: "Usaha", color: "#f59e0b", icon: "rocket", sort_order: 3 },
  { name: "Pribadi", color: "#10b981", icon: "heart", sort_order: 4 },
];

export const AREAS_QUERY_KEY = ["areas"] as const;

export function getAreasQueryKey(userId: string) {
  return ["areas", userId] as const;
}

function shouldInvalidateRemote(isCloudMode: boolean): boolean {
  return (
    isCloudMode &&
    (typeof navigator === "undefined" || navigator.onLine)
  );
}

export function useAreas() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const seededRef = React.useRef<string | null>(null);
  const queryKey = getAreasQueryKey(userId);

  const query = useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<Area[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<Area[]>(queryKey) ?? [];
      }
      const { data, error } = await supabase
        .from("areas")
        .select("*")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Area[];
    },
  });

  // Fallback seed bila akun baru atau pratinjau lokal belum memiliki area
  React.useEffect(() => {
    if (loading || !query.isSuccess || !query.data || query.data.length > 0) return;
    if (seededRef.current === userId) return;

    const supabase = createClient();
    if (isCloudMode && typeof navigator !== "undefined" && !navigator.onLine) return;

    seededRef.current = userId;
    const now = new Date().toISOString();
    const seeded: Area[] = DEFAULT_AREAS.map((a) => ({
      id: generateId(),
      user_id: userId,
      name: a.name,
      color: a.color,
      icon: a.icon,
      sort_order: a.sort_order,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }));

    queryClient.setQueryData(queryKey, seeded);
    if (isCloudMode && supabase && user) {
      void supabase.from("areas").insert(seeded).then(({ error }) => {
        if (!error) {
          queryClient.invalidateQueries({ queryKey });
        }
      });
    }
  }, [loading, query.isSuccess, query.data, queryClient, queryKey, user, userId, isCloudMode]);

  return query;
}

export function useCreateArea() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getAreasQueryKey(userId);

  const mutation = useMutation({
    mutationFn: async (input: { id: string; name: string; color: string; icon?: string | null }) => {
      const now = new Date().toISOString();
      const existing = queryClient.getQueryData<Area[]>(queryKey) ?? [];
      const area: Area = existing.find((a) => a.id === input.id) ?? {
        id: input.id,
        user_id: userId,
        name: input.name.trim(),
        color: input.color,
        icon: input.icon ?? "folder",
        sort_order: existing.length + 1,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      await syncWrite({
        table: "areas",
        op: "insert",
        payload: area as unknown as Record<string, unknown>,
      });
      return area;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Area[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      const optimistic: Area = {
        id: input.id,
        user_id: userId,
        name: input.name.trim(),
        color: input.color,
        icon: input.icon ?? "folder",
        sort_order: prev.length + 1,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Area[]>(queryKey, [...prev, optimistic]);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menambah area");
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
      input: { id?: string; name: string; color: string; icon?: string | null },
      options?: Parameters<typeof mutation.mutate>[1],
    ) => mutation.mutate({ ...input, id: input.id ?? generateId() }, options),
    mutateAsync: (
      input: { id?: string; name: string; color: string; icon?: string | null },
      options?: Parameters<typeof mutation.mutateAsync>[1],
    ) => mutation.mutateAsync({ ...input, id: input.id ?? generateId() }, options),
  };
}

export function useUpdateArea() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getAreasQueryKey(userId);

  return useMutation({
    mutationFn: async (input: {
      id: string;
      name?: string;
      color?: string;
      icon?: string | null;
    }) => {
      const now = new Date().toISOString();
      const patch = {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        updated_at: now,
      };
      await syncWrite({
        table: "areas",
        op: "update",
        payload: patch,
        match: { id: input.id },
      });
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Area[]>(queryKey) ?? [];
      queryClient.setQueryData<Area[]>(
        queryKey,
        prev.map((a) => (a.id === input.id ? { ...a, ...input } : a)),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui area");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useDeleteArea() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getAreasQueryKey(userId);

  return useMutation({
    mutationFn: async (id: string) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "areas",
        op: "update",
        payload: { deleted_at: now, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Area[]>(queryKey) ?? [];
      queryClient.setQueryData<Area[]>(
        queryKey,
        prev.filter((a) => a.id !== id),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menghapus area");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
