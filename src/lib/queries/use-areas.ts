"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export function useAreas() {
  const { user, userId } = useAuth();
  const queryClient = useQueryClient();
  const seededRef = React.useRef(false);

  const query = useQuery({
    queryKey: AREAS_QUERY_KEY,
    queryFn: async (): Promise<Area[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
      const { data, error } = await supabase
        .from("areas")
        .select("*")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Area[];
    },
  });

  // Fallback seed bila akun baru belum memiliki area
  React.useEffect(() => {
    if (seededRef.current || !query.isSuccess || !query.data || query.data.length > 0) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    const supabase = createClient();
    if (supabase && !user) return;

    seededRef.current = true;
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

    queryClient.setQueryData(AREAS_QUERY_KEY, seeded);
    if (supabase && user) {
      void supabase.from("areas").insert(seeded).then(() => {
        queryClient.invalidateQueries({ queryKey: AREAS_QUERY_KEY });
      });
    }
  }, [query.isSuccess, query.data, queryClient, user, userId]);

  return query;
}

export function useCreateArea() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: { name: string; color: string; icon?: string | null }) => {
      const now = new Date().toISOString();
      const existing = queryClient.getQueryData<Area[]>(AREAS_QUERY_KEY) ?? [];
      const area: Area = {
        id: generateId(),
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
      await queryClient.cancelQueries({ queryKey: AREAS_QUERY_KEY });
      const prev = queryClient.getQueryData<Area[]>(AREAS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const optimistic: Area = {
        id: `temp-${Date.now()}`,
        user_id: userId,
        name: input.name.trim(),
        color: input.color,
        icon: input.icon ?? "folder",
        sort_order: prev.length + 1,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Area[]>(AREAS_QUERY_KEY, [...prev, optimistic]);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(AREAS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: AREAS_QUERY_KEY });
    },
  });
}

export function useUpdateArea() {
  const queryClient = useQueryClient();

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
      await queryClient.cancelQueries({ queryKey: AREAS_QUERY_KEY });
      const prev = queryClient.getQueryData<Area[]>(AREAS_QUERY_KEY) ?? [];
      queryClient.setQueryData<Area[]>(
        AREAS_QUERY_KEY,
        prev.map((a) => (a.id === input.id ? { ...a, ...input } : a)),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(AREAS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: AREAS_QUERY_KEY });
    },
  });
}

export function useDeleteArea() {
  const queryClient = useQueryClient();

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
      await queryClient.cancelQueries({ queryKey: AREAS_QUERY_KEY });
      const prev = queryClient.getQueryData<Area[]>(AREAS_QUERY_KEY) ?? [];
      queryClient.setQueryData<Area[]>(
        AREAS_QUERY_KEY,
        prev.filter((a) => a.id !== id),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(AREAS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: AREAS_QUERY_KEY });
    },
  });
}
