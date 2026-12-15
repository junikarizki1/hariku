"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { syncWrite } from "./mutate";
import { useAuth } from "@/hooks/use-auth";
import { generateId } from "@/lib/utils";
import { getNextTaskDueDate } from "@/lib/recurrence";
import type { Subtask, Task, TaskPriority, TaskStatus } from "@/types/database";

export const TASKS_QUERY_KEY = ["tasks"] as const;
export const SUBTASKS_QUERY_KEY = ["subtasks"] as const;

export function useTasks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: TASKS_QUERY_KEY,
    queryFn: async (): Promise<Task[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Task[];
    },
  });
}

export function useSubtasks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: SUBTASKS_QUERY_KEY,
    queryFn: async (): Promise<Subtask[]> => {
      const supabase = createClient();
      if (!supabase || !user) return [];
      const { data, error } = await supabase
        .from("subtasks")
        .select("*")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Subtask[];
    },
  });
}

export interface CreateTaskInput {
  id?: string;
  title: string;
  description?: string | null;
  area_id?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  due_at?: string | null;
  due_has_time?: boolean;
  rrule?: string | null;
  labels?: string[];
  reminder_offsets?: number[];
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: CreateTaskInput) => {
      const now = new Date().toISOString();
      const existing = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY) ?? [];
      const task: Task = {
        id: input.id ?? generateId(),
        user_id: userId,
        area_id: input.area_id ?? null,
        title: input.title.trim(),
        description: input.description ?? null,
        priority: input.priority ?? 4,
        status: input.status ?? "todo",
        due_at: input.due_at ?? null,
        due_has_time: input.due_has_time ?? false,
        rrule: input.rrule ?? null,
        labels: input.labels ?? [],
        sort_order: existing.length + 1,
        completed_at: null,
        reminder_offsets: input.reminder_offsets ?? [],
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      await syncWrite({
        table: "tasks",
        op: "insert",
        payload: task as unknown as Record<string, unknown>,
      });
      return task;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: TASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const optimistic: Task = {
        id: input.id ?? generateId(),
        user_id: userId,
        area_id: input.area_id ?? null,
        title: input.title.trim(),
        description: input.description ?? null,
        priority: input.priority ?? 4,
        status: input.status ?? "todo",
        due_at: input.due_at ?? null,
        due_has_time: input.due_has_time ?? false,
        rrule: input.rrule ?? null,
        labels: input.labels ?? [],
        sort_order: prev.length + 1,
        completed_at: null,
        reminder_offsets: input.reminder_offsets ?? [],
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Task[]>(TASKS_QUERY_KEY, [optimistic, ...prev]);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(TASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: Partial<Omit<Task, "id" | "user_id" | "created_at">> & { id: string },
    ) => {
      const { id, ...rest } = input;
      const now = new Date().toISOString();
      const patch = {
        ...rest,
        updated_at: now,
      };
      await syncWrite({
        table: "tasks",
        op: "update",
        payload: patch as Record<string, unknown>,
        match: { id },
      });
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: TASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      queryClient.setQueryData<Task[]>(
        TASKS_QUERY_KEY,
        prev.map((t) => (t.id === input.id ? { ...t, ...input, updated_at: now } : t)),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(TASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
    },
  });
}

export function useToggleTaskDone() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (task: Task) => {
      const now = new Date().toISOString();
      const nextDone = task.status !== "done";
      const patch = {
        status: nextDone ? ("done" as const) : ("todo" as const),
        completed_at: nextDone ? now : null,
        updated_at: now,
      };

      await syncWrite({
        table: "tasks",
        op: "update",
        payload: patch,
        match: { id: task.id },
      });

      let nextInstance: Task | null = null;
      if (nextDone && task.rrule) {
        const nextDue = getNextTaskDueDate(task.due_at, task.rrule);
        if (nextDue) {
          nextInstance = {
            ...task,
            id: generateId(),
            user_id: userId,
            status: "todo",
            due_at: nextDue,
            completed_at: null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          };
          await syncWrite({
            table: "tasks",
            op: "insert",
            payload: nextInstance as unknown as Record<string, unknown>,
          });
        }
      }

      return { nextDone, nextInstance };
    },
    onMutate: async (task) => {
      await queryClient.cancelQueries({ queryKey: TASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const nextDone = task.status !== "done";

      queryClient.setQueryData<Task[]>(
        TASKS_QUERY_KEY,
        prev.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: nextDone ? "done" : "todo",
                completed_at: nextDone ? now : null,
                updated_at: now,
              }
            : t,
        ),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(TASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "tasks",
        op: "update",
        payload: { deleted_at: now, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: TASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY) ?? [];
      queryClient.setQueryData<Task[]>(
        TASKS_QUERY_KEY,
        prev.filter((t) => t.id !== id),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(TASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
    },
  });
}

export function useCreateSubtask() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();

  return useMutation({
    mutationFn: async (input: { task_id: string; title: string }) => {
      const now = new Date().toISOString();
      const prev = queryClient.getQueryData<Subtask[]>(SUBTASKS_QUERY_KEY) ?? [];
      const sub: Subtask = {
        id: generateId(),
        user_id: userId,
        task_id: input.task_id,
        title: input.title.trim(),
        done: false,
        sort_order: prev.filter((s) => s.task_id === input.task_id).length + 1,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      await syncWrite({
        table: "subtasks",
        op: "insert",
        payload: sub as unknown as Record<string, unknown>,
      });
      return sub;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: SUBTASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Subtask[]>(SUBTASKS_QUERY_KEY) ?? [];
      const now = new Date().toISOString();
      const optimistic: Subtask = {
        id: generateId(),
        user_id: userId,
        task_id: input.task_id,
        title: input.title.trim(),
        done: false,
        sort_order: prev.filter((s) => s.task_id === input.task_id).length + 1,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<Subtask[]>(SUBTASKS_QUERY_KEY, [...prev, optimistic]);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(SUBTASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: SUBTASKS_QUERY_KEY });
    },
  });
}

export function useToggleSubtask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (sub: Subtask) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "subtasks",
        op: "update",
        payload: { done: !sub.done, updated_at: now },
        match: { id: sub.id },
      });
    },
    onMutate: async (sub) => {
      await queryClient.cancelQueries({ queryKey: SUBTASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Subtask[]>(SUBTASKS_QUERY_KEY) ?? [];
      queryClient.setQueryData<Subtask[]>(
        SUBTASKS_QUERY_KEY,
        prev.map((s) => (s.id === sub.id ? { ...s, done: !s.done } : s)),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(SUBTASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: SUBTASKS_QUERY_KEY });
    },
  });
}

export function useDeleteSubtask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const now = new Date().toISOString();
      await syncWrite({
        table: "subtasks",
        op: "update",
        payload: { deleted_at: now, updated_at: now },
        match: { id },
      });
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: SUBTASKS_QUERY_KEY });
      const prev = queryClient.getQueryData<Subtask[]>(SUBTASKS_QUERY_KEY) ?? [];
      queryClient.setQueryData<Subtask[]>(
        SUBTASKS_QUERY_KEY,
        prev.filter((s) => s.id !== id),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(SUBTASKS_QUERY_KEY, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: SUBTASKS_QUERY_KEY });
    },
  });
}
