# Catatan Keputusan Arsitektur (DECISIONS.md)

1. **Next.js 16 `proxy.ts` menggantikan `middleware.ts`**:
   - Next.js 16.5.1 mengganti konvensi `middleware.ts` menjadi `src/proxy.ts` (fungsi ekspor `proxy`). Proteksi rute dan penyegaran cookie Supabase SSR ditempatkan di `src/proxy.ts`.

2. **Serwist + Next.js 16 (`next build --webpack`)**:
   - `@serwist/next` mengandalkan plugin Webpack untuk menghasilkan `public/sw.js` beserta manifest precache. Script `build` memakai `next build --webpack`, sementara `dev` memakai `next dev` (Turbopack) dengan Serwist dinonaktifkan di mode pengembangan agar HMR tetap cepat.

3. **`cacheComponents` dinonaktifkan pada `next.config.ts`**:
   - Aplikasi pribadi ini melakukan autentikasi SSR per-permintaan di `proxy.ts` dan mengandalkan TanStack Query + persistensi IndexedDB (`idb-keyval`) di sisi klien agar konten utama tampil instan saat online maupun offline.

4. **Fallback konfigurasi Supabase saat `.env.local` belum diisi**:
   - Helper `isSupabaseConfigured()` memastikan aplikasi tidak crash saat build atau pratinjau awal sebelum pengguna mengisi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Saat kredensial belum diisi, halaman login menampilkan panduan penyiapan, dan seluruh mutasi lokal tetap aman.

5. **Penghapusan akun tanpa service key di klien**:
   - Pengaturan "Hapus Akun" memanggil Route Handler `/api/account/delete` yang memanggil fungsi RPC PostgreSQL `delete_own_account()` (`security definer`) milik pengguna yang sedang login (`auth.uid()`), sehingga tidak memerlukan `SUPABASE_SERVICE_ROLE_KEY` di klien maupun di server standar.

6. **Deduplikasi pengingat Web Push**:
   - Ditambahkan tabel `reminder_deliveries` dengan constraint unik `(entity_type, entity_id, occurrence_at, offset_minutes)` agar `pg_cron` yang menjalankan Edge Function `send-reminders` setiap menit tidak mengirim notifikasi ganda.

7. **Drag & drop papan Kanban**:
   - Menggunakan HTML5 Drag & Drop yang ringan plus tombol pindah status yang aksesibel via keyboard (tanpa menambah bobot dependensi eksternal).
