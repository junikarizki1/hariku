import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="max-w-sm space-y-3">
        <h1 className="text-2xl font-bold tracking-tight">Anda sedang offline</h1>
        <p className="text-sm text-muted-foreground">
          Halaman ini belum tersimpan di cache lokal. Kembali ke Hari Ini untuk
          tetap melihat dan mencatat tugas dari cache perangkat Anda.
        </p>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Kembali ke Hari Ini
        </Link>
      </div>
    </main>
  );
}
