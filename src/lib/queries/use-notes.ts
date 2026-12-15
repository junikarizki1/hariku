"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { Note, NoteTaskLink } from "@/types/database";

export const NOTES_QUERY_KEY = ["notes"] as const;
export const NOTE_TASK_LINKS_QUERY_KEY = ["note_task_links"] as const;

export function getNoteDisplayTitle(note: Pick<Note, "title" | "body">): string {
  if (note.title && note.title.trim()) return note.title.trim();
  const firstLine = note.body
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 80) : "Catatan tanpa judul";
}

export function useNotes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: NOTES_QUERY_KEY,
    queryFn: async (): Promise<Note[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
      const { data, error } = await supabase
        .from("notes")
        .select("*")
        .is("deleted_at", null)
        .order("pinned", { ascending: false })
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Note[];
    },
  });
}

export function useNoteTaskLinks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: NOTE_TASK_LINKS_QUERY_KEY,
    queryFn: async (): Promise<NoteTaskLink[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
      const { data, error } = await supabase.from("note_task_links").select("*");
      if (error) throw error;
      return (data ?? []) as NoteTaskLink[];
    },
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: {
      id?: string;
      title?: string | null;
      body?: string;
      area_id?: string | null;
      tags?: string[];
      pinned?: boolean;
    }) => {
      const now = new Date().toISOString();
      const note: Note = {
        id: input.id ?? generateId(),
        user_id: userId,
        area_id: input.area_id ?? null,
        title: input.title ?? null,
        body: input.body ?? "",
        tags: input.tags ?? [],
        pinned: input.pinned ?? false,
        archived: false,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      await syncWrite({
        table: "notes",
        op: "insert",
        payload: note as unknown as Record<string, unknown>,
      });
      return note;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: NOTES_QUERY_KEY });
      const prev = queryClient.getQueryData<Note[]>(NOTES_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const optimistic: Note = {
        id: input.id ?? generateId(),
        user_id: userId,
        area_id: input.area_id ?? null,
        title: input.title ?? null,
        body: input.body ?? "",
        tags: input.tags ?? [],
        pinned: input.pinned ?? false,
        archived: false,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Note[]>(NOTES_QUERY_KEY, [optimistic, ...prev]);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(NOTES_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTES_QUERY_KEY });
    },
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: Partial<Omit<Note, "id" | "user_id" | "created_at">> & { id: string },
    ) => {
      const { id, ...rest } = input;
      const now = new Date().toISOString();
      await syncWrite({
        table: "notes",
        op: "update",
        payload: { ...rest, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: NOTES_QUERY_KEY });
      const prev = queryClient.getQueryData<Note[]>(NOTES_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      queryClient.setQueryData<Note[]>(
        NOTES_QUERY_KEY,
        prev.map((n) => (n.id === input.id ? { ...n, ...input, updated_at: now } : n)),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(NOTES_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTES_QUERY_KEY });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "notes",
        op: "update",
        payload: { deleted_at: now, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: NOTES_QUERY_KEY });
      const prev = queryClient.getQueryData<Note[]>(NOTES_QUERY_KEY) ?? [];
      queryClient.setQueryData<Note[]>(
        NOTES_QUERY_KEY,
        prev.filter((n) => n.id !== id),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(NOTES_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTES_QUERY_KEY });
    },
  });
}

export function useLinkNoteToTask() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: { note_id: string; task_id: string }) => {
      const row: NoteTaskLink = {
        note_id: input.note_id,
        task_id: input.task_id,
        user_id: userId,
      };
      await syncWrite({
        table: "note_task_links",
        op: "upsert",
        payload: row as unknown as Record<string, unknown>,
        onConflict: "note_id,task_id",
      });
      return row;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: NOTE_TASK_LINKS_QUERY_KEY });
      const prev =
        queryClient.getQueryData<NoteTaskLink[]>(NOTE_TASK_LINKS_QUERY_KEY) ?? [];
      if (!prev.some((l) => l.note_id === input.note_id && l.task_id === input.task_id)) {
        queryClient.setQueryData<NoteTaskLink[]>(NOTE_TASK_LINKS_QUERY_KEY, [
          ...prev,
          { note_id: input.note_id, task_id: input.task_id, user_id: userId },
        ]);
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(NOTE_TASK_LINKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTE_TASK_LINKS_QUERY_KEY });
    },
  });
}
