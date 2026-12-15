"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import type { Note, NoteTaskLink } from "@/types/database";

export const NOTES_QUERY_KEY = ["notes"] as const;
export const NOTE_TASK_LINKS_QUERY_KEY = ["note_task_links"] as const;

export function getNotesQueryKey(userId: string) {
  return ["notes", userId] as const;
}

export function getNoteTaskLinksQueryKey(userId: string) {
  return ["note_task_links", userId] as const;
}

function shouldInvalidateRemote(isCloudMode: boolean): boolean {
  return (
    isCloudMode &&
    (typeof navigator === "undefined" || navigator.onLine)
  );
}

export function getNoteDisplayTitle(note: Pick<Note, "title" | "body">): string {
  if (note.title && note.title.trim()) return note.title.trim();
  const firstLine = note.body
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 80) : "Catatan tanpa judul";
}

export function useNotes() {
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getNotesQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<Note[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<Note[]>(queryKey) ?? [];
      }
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
  const { user, userId, loading, isCloudMode } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = getNoteTaskLinksQueryKey(userId);

  return useQuery({
    queryKey,
    enabled: !loading,
    queryFn: async (): Promise<NoteTaskLink[]> => {
      const supabase = createClient();
      if (!isCloudMode || !supabase || !user) {
        return queryClient.getQueryData<NoteTaskLink[]>(queryKey) ?? [];
      }
      const { data, error } = await supabase.from("note_task_links").select("*");
      if (error) throw error;
      return (data ?? []) as NoteTaskLink[];
    },
  });
}

export interface CreateNoteInput {
  id?: string;
  title?: string | null;
  body?: string;
  area_id?: string | null;
  tags?: string[];
  pinned?: boolean;
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getNotesQueryKey(userId);

  const mutation = useMutation({
    mutationFn: async (input: CreateNoteInput & { id: string }) => {
      const now = new Date().toISOString();
      const existing = queryClient.getQueryData<Note[]>(queryKey) ?? [];
      const note: Note = existing.find((n) => n.id === input.id) ?? {
        id: input.id,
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
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Note[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      const optimistic: Note = {
        id: input.id,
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
      queryClient.setQueryData<Note[]>(queryKey, [optimistic, ...prev]);
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal membuat catatan");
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
      input: CreateNoteInput,
      options?: Parameters<typeof mutation.mutate>[1],
    ) => mutation.mutate({ ...input, id: input.id ?? generateId() }, options),
    mutateAsync: (
      input: CreateNoteInput,
      options?: Parameters<typeof mutation.mutateAsync>[1],
    ) => mutation.mutateAsync({ ...input, id: input.id ?? generateId() }, options),
  };
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getNotesQueryKey(userId);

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
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Note[]>(queryKey) ?? [];
      const now = new Date().toISOString();
      queryClient.setQueryData<Note[]>(
        queryKey,
        prev.map((n) => (n.id === input.id ? { ...n, ...input, updated_at: now } : n)),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui catatan");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getNotesQueryKey(userId);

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
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<Note[]>(queryKey) ?? [];
      queryClient.setQueryData<Note[]>(
        queryKey,
        prev.filter((n) => n.id !== id),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menghapus catatan");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useLinkNoteToTask() {
  const queryClient = useQueryClient();
  const { userId, isCloudMode } = useAuth();
  const queryKey = getNoteTaskLinksQueryKey(userId);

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
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<NoteTaskLink[]>(queryKey) ?? [];
      if (!prev.some((l) => l.note_id === input.note_id && l.task_id === input.task_id)) {
        queryClient.setQueryData<NoteTaskLink[]>(queryKey, [
          ...prev,
          { note_id: input.note_id, task_id: input.task_id, user_id: userId },
        ]);
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Gagal menautkan catatan");
    },
    onSettled: () => {
      if (shouldInvalidateRemote(isCloudMode)) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
