# PRD: Hariku

> Dokumen ini ditulis untuk dipakai sebagai acuan oleh AI coding agent. Bangun aplikasi secara bertahap sesuai bagian **Fase Pengembangan**. Jangan melompat ke fase berikutnya sebelum kriteria penerimaan fase saat ini terpenuhi.

---

## 1. Ringkasan

**Hariku** adalah aplikasi produktivitas pribadi berbasis web (PWA) yang menyatukan tugas, jadwal, catatan, kebiasaan, dan timer fokus dalam satu tempat. Data tersinkron otomatis antara HP dan laptop lewat login akun.

**Pengguna:** satu orang (pemilik) dengan aktivitas campuran: kerja, kuliah/belajar, usaha/freelance, dan urusan pribadi. Aplikasi bersifat pribadi, bukan multi-tim.

**Bahasa antarmuka:** Bahasa Indonesia (siapkan struktur i18n agar bisa ditambah bahasa lain).

**Zona waktu bawaan:** `Asia/Jakarta`, dapat diubah di Pengaturan.

## 2. Tujuan & Non-Tujuan

### Tujuan
1. Dalam satu layar ("Hari Ini"), pengguna langsung tahu apa yang harus dikerjakan, jadwal hari itu, kebiasaan yang belum dicentang, dan catatan terbaru.
2. Menambah tugas atau catatan harus cepat: maksimal 2 aksi (shortcut/tombol, ketik, Enter).
3. Data sama persis di HP dan laptop, dan tetap bisa dipakai saat offline.
4. Tampilan modern, ringan, dan nyaman dengan mode **terang, gelap, dan otomatis mengikuti perangkat**.
5. Seluruh stack berjalan di paket gratis (biaya Rp0 untuk pemakaian pribadi).

### Non-Tujuan (di luar cakupan versi 1)
- Fitur AI (ditunda karena berbayar; lihat bagian 12 untuk titik sambung masa depan).
- Kolaborasi multi-pengguna, berbagi tugas, atau komentar.
- Aplikasi native (iOS/Android). Cukup PWA.
- Sinkron dengan Google Calendar atau layanan eksternal lain.
- Fitur keuangan.

## 3. Stack Teknologi

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Gunakan versi stabil terbaru |
| Styling | **Tailwind CSS** + **shadcn/ui** | Komponen aksesibel, mudah dikustom |
| Tema | **next-themes** | Mode `light`, `dark`, `system` |
| Backend/DB | **Supabase** (Auth, Postgres, Realtime) | Paket gratis |
| State & data | **TanStack Query** | Cache, optimistic update, persist ke IndexedDB |
| Offline & PWA | **Serwist** (service worker) + manifest | Dapat dipasang di HP & laptop |
| Form & validasi | **react-hook-form** + **zod** | |
| Tanggal | **date-fns** (+ `date-fns-tz`) | |
| Perulangan jadwal | **rrule** | Format RRULE standar |
| Grafik | **Recharts** | Untuk statistik kebiasaan & fokus |
| Ikon | **lucide-react** | |
| Notifikasi | **Web Push (VAPID)** | Dikirim dari Supabase Edge Function + pg_cron |
| Hosting | **Vercel** (paket gratis) | |

**Prinsip arsitektur:**
- Mobile-first, lalu responsif ke desktop.
- Semua tabel dilindungi **Row Level Security (RLS)**: pengguna hanya bisa mengakses barisnya sendiri.
- Operasi tulis memakai optimistic update; saat offline, aksi masuk antrean dan dikirim ulang saat online.
- Konflik sinkron: **last-write-wins** berdasarkan `updated_at` (cukup untuk pengguna tunggal).

## 4. Struktur Navigasi

**Mobile:** bottom tab bar dengan 5 tab + tombol aksi cepat (+) di tengah.
**Desktop:** sidebar kiri yang bisa dilipat.

| Rute | Halaman |
|---|---|
| `/login` | Masuk / daftar |
| `/` | **Hari Ini** (beranda) |
| `/tugas` | Daftar tugas |
| `/jadwal` | Kalender & pengingat |
| `/catatan` | Catatan |
| `/kebiasaan` | Habit tracker |
| `/fokus` | Timer fokus & statistik |
| `/pengaturan` | Tema, zona waktu, notifikasi, ekspor data, akun |

**Global:**
- **Command palette** dengan `Ctrl/Cmd + K`: cari apa saja, buat tugas/catatan/jadwal, pindah halaman.
- **Quick add** dengan `Q`: modal tambah cepat (default membuat tugas; prefiks `n:` untuk catatan, `e:` untuk jadwal).
- Pintasan lain: `G` lalu `H/T/J/C/K/F` untuk berpindah halaman.

## 5. Spesifikasi Fitur

### 5.1 Autentikasi
- Login dengan **email + kata sandi** dan **Google OAuth** (via Supabase Auth).
- Sesi persisten. Rute selain `/login` dilindungi middleware.
- Pengaturan akun: ganti kata sandi, keluar, hapus akun beserta seluruh data.

**Kriteria penerimaan:** pengguna yang belum login selalu diarahkan ke `/login`; setelah login masuk ke `/`.

### 5.2 Bidang Hidup (Areas)
Pengelompok tugas, catatan, jadwal, dan kebiasaan, misalnya **Kerja, Kuliah, Usaha, Pribadi**.
- Setiap area punya nama, warna, dan ikon.
- Saat akun baru dibuat, otomatis dibuat 4 area bawaan di atas (dapat diubah/dihapus).
- Terdapat filter area global di header (Semua / satu area).

### 5.3 Tugas & Prioritas
**Field tugas:** judul (wajib), deskripsi, area, prioritas, tenggat (tanggal + jam opsional), status, subtugas, label, urutan manual.

**Prioritas** memakai 4 tingkat bergaya matriks Eisenhower:
- `P1` Penting & mendesak
- `P2` Penting, tidak mendesak
- `P3` Mendesak, kurang penting
- `P4` Lainnya

**Status:** `todo`, `doing`, `done`.

**Perilaku:**
- Centang cepat untuk menyelesaikan; animasi halus; bisa dibatalkan (undo toast).
- Subtugas (checklist) dengan indikator progres (mis. 2/5).
- Tugas berulang sederhana (harian, mingguan, bulanan) lewat RRULE; saat selesai, instans berikutnya dibuat otomatis.
- Tampilan: **Daftar** (dikelompokkan per tenggat: Terlambat, Hari ini, Besok, Minggu ini, Nanti, Tanpa tenggat) dan **Papan Kanban** (todo/doing/done) dengan drag & drop.
- Filter: area, prioritas, label, status. Urutkan: tenggat, prioritas, dibuat.
- Tugas bisa dihubungkan ke catatan dan ke sesi fokus.
- Tugas terlambat ditandai merah.
- Parsing bahasa alami ringan di quick add (tanpa AI, berbasis aturan): `besok`, `lusa`, `senin`, `jam 15`, `!p1`, `#kerja`. Contoh: `kirim laporan besok jam 10 !p1 #kerja`.

**Kriteria penerimaan:** menambah tugas lewat quick add dengan sintaks di atas menghasilkan tenggat, prioritas, dan area yang benar; tugas tersinkron ke perangkat lain dalam hitungan detik saat online.

### 5.4 Jadwal & Pengingat
**Field acara:** judul, area, mulai, selesai, seharian (boolean), lokasi/catatan, aturan ulang (RRULE), pengingat (daftar offset menit sebelum acara).

**Perilaku:**
- Tampilan **Bulan**, **Minggu**, dan **Agenda** (daftar). Di mobile default ke Agenda.
- Tugas dengan tenggat ditampilkan di kalender (gaya berbeda dari acara).
- Perulangan: harian, mingguan (pilih hari), bulanan, tahunan, dengan opsi berakhir.
- Mengedit acara berulang menawarkan: "hanya yang ini" atau "semua yang akan datang".
- Deteksi bentrok: beri peringatan visual bila dua acara tumpang tindih.

**Notifikasi pengingat:**
- Web Push lewat service worker. Pengguna mengaktifkan di Pengaturan (meminta izin notifikasi).
- Pengingat bisa untuk acara maupun tugas (offset menit sebelum tenggat).
- Pengiriman terjadwal dari **Supabase Edge Function** yang dipicu **pg_cron** tiap menit, mengirim ke langganan push yang tersimpan.
- Fallback: banner pengingat dalam aplikasi saat tab terbuka.
- Catatan platform: di iOS, Web Push hanya bekerja jika aplikasi sudah dipasang ke Layar Utama (iOS 16.4+). Tampilkan petunjuk pemasangan di Pengaturan.

**Kriteria penerimaan:** acara dengan pengingat 10 menit memunculkan notifikasi di perangkat yang berlangganan, bahkan saat aplikasi tertutup (selama izin diberikan).

### 5.5 Catatan Cepat
**Field catatan:** judul (opsional, otomatis dari baris pertama), isi (Markdown), tag, area, sematkan (pin), arsip, tautan ke tugas.

**Perilaku:**
- Editor Markdown ringan dengan pratinjau; simpan otomatis (debounce).
- Tag dengan autocomplete; satu catatan bisa banyak tag.
- **Pencarian instan** (judul, isi, tag) memakai Postgres `pg_trgm`/full-text; hasil muncul saat mengetik.
- Pin di bagian atas; arsip menyembunyikan dari daftar utama.
- Tombol **"Jadikan tugas"**: dari baris/seleksi teks di catatan, buat tugas manual dengan tautan balik ke catatan. (Versi tanpa AI; pengguna memilih teksnya sendiri.)
- Daftar checklist `- [ ]` di dalam catatan bisa dicentang langsung.
- Tampilan: grid kartu (mobile: satu kolom) atau daftar.

**Kriteria penerimaan:** mengetik di kolom pencarian menampilkan hasil relevan < 300 ms untuk 1.000 catatan.

### 5.6 Habit Tracker
**Field kebiasaan:** nama, area, ikon, warna, frekuensi (harian atau hari tertentu dalam seminggu, atau X kali per minggu), target harian (centang atau angka dengan satuan, mis. 8 gelas), pengingat opsional, diarsipkan.

**Perilaku:**
- Centang cepat dari halaman Hari Ini maupun halaman Kebiasaan.
- **Streak** saat ini dan terpanjang; hari yang memang tidak dijadwalkan tidak memutus streak.
- Tampilan **heatmap kalender** (gaya kontribusi) dan grafik tren mingguan/bulanan.
- Kebiasaan bertipe angka punya progres harian (mis. 5/8).
- Bisa mengisi/mengoreksi hari-hari sebelumnya.

**Kriteria penerimaan:** streak dihitung benar untuk kebiasaan harian dan kebiasaan hari tertentu, dengan pengujian unit pada fungsi penghitung.

### 5.7 Timer Fokus (Pomodoro)
- Mode: **Fokus** (bawaan 25 mnt), **Istirahat pendek** (5), **Istirahat panjang** (15 setelah 4 sesi). Semua dapat diatur.
- Timer boleh dikaitkan ke satu tugas (opsional).
- Timer **berbasis timestamp** (bukan `setInterval` murni) agar tetap akurat saat tab di background atau perangkat tidur; jika tab dibuka lagi, sisa waktu dihitung ulang.
- Status timer aktif disinkronkan sehingga sesi yang dimulai di laptop terlihat di HP.
- Notifikasi + suara lembut saat sesi berakhir; tombol jeda, lewati, reset.
- Judul tab menampilkan sisa waktu.
- Setiap sesi fokus selesai tercatat di `focus_sessions`.
- **Statistik:** total jam fokus hari ini/minggu ini, grafik per hari, rincian per tugas dan per area, serta rata-rata sesi per hari.

**Kriteria penerimaan:** timer tetap akurat (selisih < 1 detik) setelah tab di-background 10 menit.

### 5.8 Halaman "Hari Ini" (Beranda)
Satu layar ringkas yang menjadi pusat harian:
1. **Sapaan + tanggal** dan ringkasan singkat ("3 tugas, 2 acara, 4 kebiasaan").
2. **Tugas hari ini** (termasuk yang terlambat), diurutkan prioritas, dengan centang cepat.
3. **Jadwal hari ini** dalam bentuk lini masa; acara berikutnya disorot.
4. **Kebiasaan hari ini** dengan centang cepat.
5. **Fokus**: mini timer + total fokus hari ini.
6. **Catatan terbaru/tersemat** (3 teratas).
7. Input **quick add** di bagian atas yang selalu terlihat.

**Kriteria penerimaan:** halaman memuat bermakna (konten utama) < 1,5 dtk pada koneksi 4G, dan data berasal dari cache lokal saat offline.

### 5.9 Pengaturan
- **Tema:** pilihan **Terang / Gelap / Otomatis (ikuti perangkat)**; bawaan Otomatis; pilihan tersimpan dan tersinkron antar perangkat. Tidak boleh ada kedipan tema salah saat memuat halaman.
- Zona waktu, format jam (12/24), hari pertama minggu.
- Notifikasi: aktif/nonaktif, uji notifikasi, petunjuk pemasangan PWA.
- Kelola area dan tag.
- **Ekspor data** (JSON, plus CSV untuk tugas) dan **impor JSON**.
- Akun: ganti kata sandi, hapus akun.

## 6. Model Data (Supabase / PostgreSQL)

Semua tabel punya `user_id uuid references auth.users not null default auth.uid()`, `created_at`, `updated_at`, dan RLS aktif. Gunakan trigger untuk memperbarui `updated_at`. Penghapusan memakai **soft delete** (`deleted_at`) agar sinkron offline aman.

```sql
-- Ekstensi
create extension if not exists pg_trgm;

create table areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  color text not null default '#6366f1',
  icon text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references areas on delete set null,
  title text not null,
  description text,
  priority smallint not null default 4 check (priority between 1 and 4),
  status text not null default 'todo' check (status in ('todo','doing','done')),
  due_at timestamptz,
  due_has_time boolean not null default false,
  rrule text,                       -- tugas berulang (opsional)
  labels text[] not null default '{}',
  sort_order double precision not null default 0,
  completed_at timestamptz,
  reminder_offsets int[] not null default '{}',  -- menit sebelum due_at
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null references tasks on delete cascade,
  title text not null,
  done boolean not null default false,
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references areas on delete set null,
  title text not null,
  notes text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  rrule text,
  rrule_until timestamptz,
  exceptions timestamptz[] not null default '{}',  -- instans yang dikecualikan/diubah
  reminder_offsets int[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references areas on delete set null,
  title text,
  body text not null default '',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index notes_search_idx on notes using gin ((coalesce(title,'') || ' ' || body) gin_trgm_ops);

create table note_task_links (
  note_id uuid not null references notes on delete cascade,
  task_id uuid not null references tasks on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (note_id, task_id)
);

create table habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area_id uuid references areas on delete set null,
  name text not null,
  icon text,
  color text not null default '#22c55e',
  kind text not null default 'check' check (kind in ('check','count')),
  target numeric,                    -- untuk kind = 'count'
  unit text,
  schedule_days smallint[] not null default '{0,1,2,3,4,5,6}', -- 0=Min..6=Sab
  weekly_target smallint,            -- alternatif: X kali per minggu
  reminder_time time,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id uuid not null references habits on delete cascade,
  log_date date not null,            -- tanggal lokal pengguna
  value numeric not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (habit_id, log_date)
);

create table focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid references tasks on delete set null,
  area_id uuid references areas on delete set null,
  kind text not null default 'focus' check (kind in ('focus','short_break','long_break')),
  started_at timestamptz not null,
  duration_seconds int not null,
  completed boolean not null default true,
  created_at timestamptz not null default now()
);

-- Status timer aktif (satu baris per pengguna) agar sinkron lintas perangkat
create table active_timer (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  kind text not null,
  task_id uuid,
  started_at timestamptz not null,
  planned_seconds int not null,
  paused_at timestamptz,
  paused_total_seconds int not null default 0
);

create table user_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  theme text not null default 'system' check (theme in ('light','dark','system')),
  timezone text not null default 'Asia/Jakarta',
  time_format text not null default '24h',
  week_starts_on smallint not null default 1,
  pomodoro jsonb not null default '{"focus":25,"short":5,"long":15,"cycles":4}',
  updated_at timestamptz not null default now()
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- RLS: terapkan pola yang sama ke SEMUA tabel di atas
-- alter table <tabel> enable row level security;
-- create policy "own rows" on <tabel> for all
--   using (user_id = auth.uid()) with check (user_id = auth.uid());
```

> **Wajib:** aktifkan RLS dan buat policy "own rows" di setiap tabel. Aktifkan Realtime untuk `tasks`, `events`, `notes`, `habit_logs`, `active_timer`.

## 7. Desain & UX

### Prinsip
- **Cepat dulu:** tidak ada layar kosong berkepanjangan; gunakan skeleton dan data cache.
- **Tenang & fokus:** banyak ruang kosong, tipografi jelas, tidak ramai.
- **Satu tangan di HP:** aksi utama di jangkauan jempol (bottom bar, tombol +).
- **Aksesibel:** kontras memenuhi WCAG AA, area sentuh minimal 44 px, navigasi keyboard penuh, label ARIA, dukung `prefers-reduced-motion`.

### Sistem tema
- Gunakan CSS variables (token semantik: `--background`, `--foreground`, `--card`, `--primary`, `--muted`, `--border`, `--destructive`, dst.) sesuai konvensi shadcn/ui.
- Tiga mode: `light`, `dark`, `system` (via `next-themes`, `attribute="class"`, `defaultTheme="system"`, `enableSystem`).
- Cegah flash tema salah dengan skrip inline bawaan `next-themes` dan `suppressHydrationWarning` pada `<html>`.
- Warna aksen utama: indigo/biru lembut; setiap area punya warna sendiri yang tetap terbaca di kedua tema.
- Meta `theme-color` mengikuti tema aktif.

### Tipografi & komponen
- Font: **Inter** (atau Geist) via `next/font`.
- Sudut membulat sedang, bayangan halus, transisi singkat (150-200 ms).
- Kosong-state yang ramah dengan ajakan aksi (mis. "Belum ada tugas hari ini. Tekan Q untuk menambah.").
- Toast untuk umpan balik dan Undo.

## 8. PWA & Offline

- `manifest.webmanifest`: nama "Hariku", ikon 192/512 + maskable, `display: standalone`, warna tema, dan `shortcuts` (Tambah Tugas, Tambah Catatan, Mulai Fokus).
- Service worker (Serwist): precache aset aplikasi; strategi stale-while-revalidate untuk data API.
- Data utama disimpan ke **IndexedDB** (persist TanStack Query) sehingga aplikasi dapat dibuka dan dipakai saat offline.
- Mutasi saat offline masuk **antrean**, dikirim ulang berurutan saat online; tampilkan indikator "Offline / Menyinkronkan / Tersinkron".
- Halaman fallback `/offline` untuk rute yang belum ter-cache.
- Prompt "Pasang aplikasi" yang tidak mengganggu (di Pengaturan dan satu kali saran di beranda).

## 9. Persyaratan Non-Fungsional

| Aspek | Target |
|---|---|
| Performa | Lighthouse Performance ≥ 90 (mobile); LCP < 2,5 dtk |
| PWA | Lighthouse PWA/installable lolos |
| Aksesibilitas | Lighthouse Accessibility ≥ 95 |
| Keamanan | RLS di semua tabel; tidak ada service key di klien; validasi zod di klien & server |
| Privasi | Data hanya milik pengguna; tanpa pelacak pihak ketiga |
| Ketahanan | Tidak ada data hilang saat offline→online; soft delete |
| Biaya | Berjalan di paket gratis Vercel + Supabase |
| Browser | Chrome, Edge, Safari, Firefox versi terbaru; iOS Safari & Android Chrome |

## 10. Struktur Proyek yang Disarankan

```
hariku/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login/
│  │  ├─ (app)/
│  │  │  ├─ page.tsx            # Hari Ini
│  │  │  ├─ tugas/ jadwal/ catatan/ kebiasaan/ fokus/ pengaturan/
│  │  │  └─ layout.tsx          # shell: sidebar / bottom bar
│  │  ├─ offline/
│  │  └─ api/push/              # subscribe/unsubscribe
│  ├─ components/
│  │  ├─ ui/                    # shadcn
│  │  ├─ tasks/ calendar/ notes/ habits/ focus/ shared/
│  ├─ lib/
│  │  ├─ supabase/ (client.ts, server.ts, middleware.ts)
│  │  ├─ queries/               # hook TanStack Query per entitas
│  │  ├─ parse-quick-add.ts     # parser bahasa alami berbasis aturan
│  │  ├─ recurrence.ts          # util rrule
│  │  ├─ streak.ts              # hitung streak (WAJIB diuji)
│  │  ├─ time.ts                # util zona waktu
│  │  └─ offline-queue.ts
│  ├─ hooks/                    # useHotkeys, useTimer, useOnlineStatus
│  ├─ styles/globals.css
│  └─ sw.ts                     # service worker
├─ supabase/
│  ├─ migrations/               # SQL dari bagian 6
│  └─ functions/send-reminders/ # Edge Function pengirim push
├─ public/ (ikon, manifest)
└─ .env.local
```

**Variabel lingkungan:**
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=            # hanya di server / Edge Function
VAPID_SUBJECT=mailto:you@example.com
```

## 11. Fase Pengembangan

Kerjakan berurutan. Di akhir tiap fase, aplikasi harus bisa dijalankan dan diuji.

### Fase 1: Fondasi
- Inisialisasi Next.js + TS + Tailwind + shadcn/ui; konfigurasi next-themes (terang/gelap/otomatis).
- Setup Supabase: migrasi skema, RLS, auth (email + Google), middleware proteksi rute.
- Shell aplikasi (sidebar desktop, bottom bar mobile), halaman login, halaman Pengaturan dasar (tema), seed area bawaan.
- **Selesai bila:** bisa daftar/masuk, berpindah halaman, dan mengganti tema (3 mode) tanpa kedipan.

### Fase 2: Tugas & Catatan
- CRUD tugas, subtugas, prioritas, tenggat, label; tampilan Daftar & Kanban; filter & urutan.
- Parser quick add; command palette; shortcut keyboard.
- CRUD catatan, tag, pin, arsip, pencarian instan, "Jadikan tugas".
- TanStack Query + optimistic update + realtime.
- **Selesai bila:** semua kriteria penerimaan 5.3 dan 5.5 terpenuhi dan data tersinkron antar dua perangkat/tab.

### Fase 3: Jadwal & Pengingat
- Kalender (Bulan/Minggu/Agenda), acara berulang & pengecualian, deteksi bentrok.
- Web Push: langganan, Edge Function + pg_cron, pengingat acara & tugas.
- **Selesai bila:** kriteria 5.4 terpenuhi, termasuk notifikasi saat aplikasi tertutup.

### Fase 4: Kebiasaan & Fokus
- Habit tracker (centang/angka, streak, heatmap, grafik) + pengujian unit `streak.ts`.
- Timer Pomodoro berbasis timestamp, sinkron lintas perangkat, statistik fokus.
- **Selesai bila:** kriteria 5.6 dan 5.7 terpenuhi.

### Fase 5: Hari Ini & Penyempurnaan
- Halaman Hari Ini yang merangkum semua modul.
- PWA penuh (manifest, service worker, antrean offline, indikator sinkron).
- Ekspor/impor data, hapus akun, polesan UI, aksesibilitas, dan optimasi performa.
- **Selesai bila:** target di bagian 9 tercapai dan kriteria 5.8 terpenuhi.

## 12. Titik Sambung untuk AI (Masa Depan, Tidak Dikerjakan Sekarang)

Agar fitur AI mudah ditambahkan nanti tanpa merombak struktur:
- Siapkan **antarmuka** `lib/ai/index.ts` dengan fungsi `summarizeNote(text)` dan `extractTasks(text)` yang saat ini **tidak diimplementasi** (mengembalikan "fitur belum aktif").
- Tombol "Ringkas" dan "Ubah jadi tugas" pada editor catatan disembunyikan di balik feature flag `NEXT_PUBLIC_ENABLE_AI=false`.
- Jika kelak diaktifkan, panggilan ke API AI harus lewat **route handler server**, tidak pernah dari klien, dan kunci API disimpan di variabel lingkungan server.

## 13. Pengujian

- **Unit (Vitest):** `parse-quick-add`, `streak`, `recurrence`, util zona waktu.
- **Komponen:** form tugas, quick add, timer.
- **E2E (Playwright):** alur login → tambah tugas → muncul di Hari Ini; offline → tambah tugas → online → tersinkron.
- Uji manual: pasang PWA di Android & iOS, notifikasi, pergantian tema otomatis saat tema perangkat berubah.

## 14. Metrik Keberhasilan (Personal)

- Menambah tugas atau catatan rata-rata < 5 detik.
- Dipakai setiap hari selama 4 minggu berturut-turut.
- Tidak ada kejadian data hilang atau berbeda antara HP dan laptop.
- Pengguna merasa tidak perlu aplikasi catatan/tugas lain lagi.

## 15. Instruksi untuk AI Agent

1. Baca seluruh dokumen ini sebelum menulis kode; ikuti urutan **Fase Pengembangan**.
2. Gunakan versi stabil terbaru tiap pustaka dan periksa dokumentasi resmi untuk API terbaru (khususnya Next.js, Supabase SSR, dan Serwist), karena API-nya sering berubah.
3. Tulis kode TypeScript yang ketat (`strict: true`), komponen kecil, dan pisahkan logika dari tampilan.
4. Jangan menambah fitur di luar dokumen ini tanpa konfirmasi, terutama fitur AI.
5. Setiap akhir fase: jalankan lint, type-check, dan tes; ringkas apa yang selesai dan apa yang belum.
6. Jika ada ambiguitas, pilih opsi paling sederhana yang memenuhi kriteria penerimaan, lalu catat asumsinya di `DECISIONS.md`.
