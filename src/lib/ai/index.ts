/**
 * Titik sambung untuk fitur AI masa depan (PRD-Hariku.md Bagian 12).
 * Tidak diimplementasikan pada versi 1.
 * Jika kelak diaktifkan melalui NEXT_PUBLIC_ENABLE_AI=true,
 * pemanggilan AI wajib dilakukan melalui Route Handler server.
 */

export interface AIResult<T> {
  enabled: boolean;
  data?: T;
  message: string;
}

export const isAIEnabled = (): boolean =>
  process.env.NEXT_PUBLIC_ENABLE_AI === "true";

export async function summarizeNote(text: string): Promise<AIResult<string>> {
  void text;
  return {
    enabled: false,
    message: "fitur belum aktif",
  };
}

export async function extractTasks(text: string): Promise<AIResult<string[]>> {
  void text;
  return {
    enabled: false,
    message: "fitur belum aktif",
  };
}
