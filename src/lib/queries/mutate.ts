import { createClient } from "@/lib/supabase/client";
import { enqueueOfflineMutation, type OfflineMutationOp } from "@/lib/offline-queue";

export interface SyncWriteParams {
  table: string;
  op: OfflineMutationOp;
  payload: Record<string, unknown>;
  match?: Record<string, unknown>;
  onConflict?: string;
}

export async function syncWrite(params: SyncWriteParams): Promise<void> {
  const supabase = createClient();
  if (!supabase) {
    // Supabase belum dikonfigurasi: simpan di cache lokal tanpa error
    return;
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await enqueueOfflineMutation(params);
    return;
  }

  try {
    let error: { message: string } | null = null;

    if (params.op === "insert") {
      const res = await supabase.from(params.table).insert(params.payload);
      error = res.error;
    } else if (params.op === "upsert") {
      const res = await supabase
        .from(params.table)
        .upsert(
          params.payload,
          params.onConflict ? { onConflict: params.onConflict } : undefined,
        );
      error = res.error;
    } else if (params.op === "update") {
      let query = supabase.from(params.table).update(params.payload);
      if (params.match) {
        for (const [k, v] of Object.entries(params.match)) {
          query = query.eq(k, v);
        }
      }
      const res = await query;
      error = res.error;
    } else if (params.op === "delete") {
      let query = supabase.from(params.table).delete();
      if (params.match) {
        for (const [k, v] of Object.entries(params.match)) {
          query = query.eq(k, v);
        }
      }
      const res = await query;
      error = res.error;
    }

    if (error) {
      // Jika gagal karena jaringan terputus di tengah jalan, masukkan ke antrean
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation(params);
        return;
      }
      throw new Error(error.message);
    }
  } catch (err) {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await enqueueOfflineMutation(params);
      return;
    }
    throw err;
  }
}
