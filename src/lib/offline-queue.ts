import { get, set } from "idb-keyval";
import { createClient } from "@/lib/supabase/client";
import { generateId } from "@/lib/utils";

export type OfflineMutationOp = "upsert" | "insert" | "update" | "delete";

export interface OfflineMutation {
  id: string;
  table: string;
  op: OfflineMutationOp;
  payload: Record<string, unknown>;
  match?: Record<string, unknown>;
  onConflict?: string;
  createdAt: number;
}

const QUEUE_KEY = "hariku_offline_mutations_v1";

type Listener = () => void;
const listeners = new Set<Listener>();
let flushing = false;
let lastError: string | null = null;

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeOfflineQueue(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function getOfflineQueue(): Promise<OfflineMutation[]> {
  if (typeof window === "undefined") return [];
  try {
    const items = await get<OfflineMutation[]>(QUEUE_KEY);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineMutation(
  mutation: Omit<OfflineMutation, "id" | "createdAt">,
): Promise<void> {
  const current = await getOfflineQueue();
  current.push({
    ...mutation,
    id: generateId(),
    createdAt: Date.now(),
  });
  await set(QUEUE_KEY, current);
  notify();
}

export function isQueueFlushing(): boolean {
  return flushing;
}

export function getQueueLastError(): string | null {
  return lastError;
}

export async function flushOfflineQueue(): Promise<{
  processed: number;
  remaining: number;
}> {
  if (typeof window === "undefined" || !navigator.onLine || flushing) {
    const remaining = (await getOfflineQueue()).length;
    return { processed: 0, remaining };
  }

  const supabase = createClient();
  if (!supabase) {
    const remaining = (await getOfflineQueue()).length;
    return { processed: 0, remaining };
  }

  flushing = true;
  lastError = null;
  notify();

  let processed = 0;
  try {
    const queue = await getOfflineQueue();
    const remainingQueue: OfflineMutation[] = [];

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      let error: { message: string } | null = null;

      if (item.op === "insert") {
        const res = await supabase.from(item.table).insert(item.payload);
        error = res.error;
      } else if (item.op === "upsert") {
        const res = await supabase
          .from(item.table)
          .upsert(
            item.payload,
            item.onConflict ? { onConflict: item.onConflict } : undefined,
          );
        error = res.error;
      } else if (item.op === "update") {
        let query = supabase.from(item.table).update(item.payload);
        if (item.match) {
          for (const [k, v] of Object.entries(item.match)) {
            query = query.eq(k, v);
          }
        }
        const res = await query;
        error = res.error;
      } else if (item.op === "delete") {
        let query = supabase.from(item.table).delete();
        if (item.match) {
          for (const [k, v] of Object.entries(item.match)) {
            query = query.eq(k, v);
          }
        }
        const res = await query;
        error = res.error;
      }

      if (error) {
        lastError = error.message;
        remainingQueue.push(...queue.slice(i));
        break;
      }
      processed++;
    }

    await set(QUEUE_KEY, remainingQueue);
    return { processed, remaining: remainingQueue.length };
  } finally {
    flushing = false;
    notify();
  }
}
