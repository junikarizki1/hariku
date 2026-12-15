import { createClient } from "@/lib/supabase/client";
import { enqueueOfflineMutation, type OfflineMutationOp } from "@/lib/offline-queue";

export interface SyncWriteParams {
  table: string;
  op: OfflineMutationOp;
  payload: Record<string, unknown>;
  match?: Record<string, unknown>;
  onConflict?: string;
}

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message)) {
    return true;
  }
  return false;
}

export async function syncWrite(params: SyncWriteParams): Promise<void> {
  const supabase = createClient();
  if (!supabase) {
    // Supabase belum dikonfigurasi: simpan di cache lokal tanpa error
    return;
  }

  // Pastikan payload/match tidak mengirim "local-user" ke kolom uuid Supabase
  let payload = params.payload;
  let match = params.match;

  if (payload.user_id === "local-user" || match?.user_id === "local-user") {
    const { data } = await supabase.auth.getSession();
    const realUserId = data.session?.user?.id;
    if (!realUserId) {
      // Pengguna dalam mode pratinjau lokal tanpa sesi Supabase
      return;
    }
    if (payload.user_id === "local-user") {
      payload = { ...payload, user_id: realUserId };
    }
    if (match?.user_id === "local-user") {
      match = { ...match, user_id: realUserId };
    }
  } else {
    // Cek apakah sesi tersedia; jika Supabase dikonfigurasi tapi user tidak login (pratinjau lokal), lewati remote write
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user) {
      return;
    }
  }

  const normalizedParams: SyncWriteParams = { ...params, payload, match };

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    await enqueueOfflineMutation(normalizedParams);
    return;
  }

  try {
    let error: { message: string } | null = null;

    if (params.op === "insert") {
      const res = await supabase.from(params.table).insert(payload);
      error = res.error;
    } else if (params.op === "upsert") {
      const res = await supabase
        .from(params.table)
        .upsert(
          payload,
          params.onConflict ? { onConflict: params.onConflict } : undefined,
        );
      error = res.error;
    } else if (params.op === "update") {
      let query = supabase.from(params.table).update(payload);
      if (match) {
        for (const [k, v] of Object.entries(match)) {
          query = query.eq(k, v);
        }
      }
      const res = await query;
      error = res.error;
    } else if (params.op === "delete") {
      let query = supabase.from(params.table).delete();
      if (match) {
        for (const [k, v] of Object.entries(match)) {
          query = query.eq(k, v);
        }
      }
      const res = await query;
      error = res.error;
    }

    if (error) {
      if (isNetworkFailure(new Error(error.message))) {
        await enqueueOfflineMutation(normalizedParams);
        return;
      }
      throw new Error(error.message);
    }
  } catch (err) {
    if (isNetworkFailure(err)) {
      await enqueueOfflineMutation(normalizedParams);
      return;
    }
    throw err;
  }
}
