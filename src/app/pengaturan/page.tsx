"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { del } from "idb-keyval";
import {
  Bell,
  BellOff,
  Download,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import {
  notifyPermissionListeners,
  requestNotificationPermission,
  showAppNotification,
} from "@/lib/notifications";
import { useNotificationPermission } from "@/hooks/use-notification-permission";
import {
  getActiveServiceWorkerRegistration,
  isIOSStandaloneNeeded,
  isPushSupported,
  subscribePush,
  unsubscribePush,
} from "@/lib/push-client";
import {
  getAreasQueryKey,
  useAreas,
  useCreateArea,
  useDeleteArea,
  useUpdateArea,
} from "@/lib/queries/use-areas";
import { getEventsQueryKey, useEvents } from "@/lib/queries/use-events";
import { useFocusSessions } from "@/lib/queries/use-focus";
import {
  getHabitLogsQueryKey,
  getHabitsQueryKey,
  useHabitLogs,
  useHabits,
} from "@/lib/queries/use-habits";
import { getNotesQueryKey, useNotes } from "@/lib/queries/use-notes";
import {
  useProfileName,
  useSettings,
  useUpdateProfileName,
  useUpdateSettings,
} from "@/lib/queries/use-settings";
import {
  getSubtasksQueryKey,
  getTasksQueryKey,
  useSubtasks,
  useTasks,
} from "@/lib/queries/use-tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { ThemeMode, TimeFormat } from "@/types/database";

const AREA_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#f59e0b",
  "#10b981",
  "#ec4899",
  "#8b5cf6",
  "#ef4444",
];

function downloadBlob(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, userId, isCloudMode } = useAuth();
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();
  const profileName = useProfileName();
  const updateProfileName = useUpdateProfileName();
  const [profileNameOverride, setProfileNameOverride] = React.useState<string | null>(null);
  const profileNameValue = profileNameOverride ?? profileName;
  const { data: areas = [] } = useAreas();
  const createArea = useCreateArea();
  const updateArea = useUpdateArea();
  const deleteArea = useDeleteArea();

  const { data: tasks = [] } = useTasks();
  const { data: subtasks = [] } = useSubtasks();
  const { data: events = [] } = useEvents();
  const { data: notes = [] } = useNotes();
  const { data: habits = [] } = useHabits();
  const { data: habitLogs = [] } = useHabitLogs();
  const { data: focusSessions = [] } = useFocusSessions();

  const [newAreaName, setNewAreaName] = React.useState("");
  const [newAreaColor, setNewAreaColor] = React.useState(AREA_COLORS[0]);
  const [pushActive, setPushActive] = React.useState(false);
  const [pushLoading, setPushLoading] = React.useState(false);
  const [testingPush, setTestingPush] = React.useState(false);
  const notifPermission = useNotificationPermission();
  const iosGuide = React.useSyncExternalStore(
    () => () => {},
    () => isIOSStandaloneNeeded(),
    () => false,
  );

  const [newPassword, setNewPassword] = React.useState("");
  const [confirmDelete, setConfirmDelete] = React.useState("");
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (isPushSupported()) {
      getActiveServiceWorkerRegistration(1500)
        .then((reg) => reg?.pushManager.getSubscription() ?? null)
        .then((sub) => setPushActive(Boolean(sub)))
        .catch(() => setPushActive(false));
    }
  }, []);

  const handleSaveProfileName = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfileName.mutate(profileNameValue, {
      onSuccess: (saved) => {
        setProfileNameOverride(null);
        toast.success(
          saved ? `Nama profil disimpan sebagai "${saved}"` : "Nama profil dihapus",
        );
      },
    });
  };

  const allNoteTags = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const handleAddArea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAreaName.trim()) return;
    createArea.mutate(
      { name: newAreaName.trim(), color: newAreaColor },
      {
        onSuccess: () => {
          setNewAreaName("");
          toast.success("Area ditambahkan");
        },
      },
    );
  };

  const handleEnableLocalNotification = async () => {
    const res = await requestNotificationPermission();
    if (res === "granted") {
      toast.success("Izin notifikasi perangkat diaktifkan");
      await showAppNotification("Notifikasi Hariku Aktif", {
        body: "Pengingat jadwal, tugas, kebiasaan, dan timer fokus siap tampil di perangkat ini.",
        tag: "hariku-local-ready",
        url: "/pengaturan",
      });
    } else if (res === "denied") {
      toast.error(
        "Izin notifikasi diblokir browser. Buka pengaturan situs di browser untuk mengizinkan.",
      );
    } else if (res === "unsupported") {
      toast.error("Browser ini belum mendukung Notification API.");
    }
  };

  const handleTestLocalNotification = async () => {
    const ok = await showAppNotification("Uji Notifikasi Hariku", {
      body: "Notifikasi perangkat berfungsi! Timer fokus & pengingat akan muncul seperti ini.",
      tag: "hariku-local-test",
      url: "/fokus",
      renotify: true,
    });
    if (ok) {
      toast.success("Notifikasi uji dikirim ke perangkat ini");
    } else {
      toast.error("Pastikan izin notifikasi sudah diaktifkan terlebih dahulu");
    }
  };

  const handleTogglePush = async () => {
    setPushLoading(true);
    try {
      if (pushActive) {
        await unsubscribePush();
        setPushActive(false);
        toast.success("Notifikasi Web Push dinonaktifkan");
      } else {
        const res = await subscribePush();
        notifyPermissionListeners();
        if (res.ok) {
          setPushActive(true);
          toast.success("Notifikasi Web Push diaktifkan");
        } else {
          toast.error(res.reason ?? "Gagal mengaktifkan notifikasi");
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses notifikasi");
    } finally {
      setPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string; sent?: number };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal mengirim uji notifikasi");
      } else {
        toast.success(`Uji notifikasi terkirim (${data.sent ?? 1} perangkat)`);
      }
    } catch {
      toast.error("Gagal terhubung ke server untuk menguji notifikasi");
    } finally {
      setTestingPush(false);
    }
  };

  const handleExportJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      areas,
      tasks,
      subtasks,
      events,
      notes,
      habits,
      habit_logs: habitLogs,
      focus_sessions: focusSessions,
      user_settings: settings,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      `hariku-backup-${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
    toast.success("Data diekspor ke JSON");
  };

  const handleExportTasksCSV = () => {
    const escape = (val: unknown) => {
      const s = String(val ?? "");
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = ["id", "title", "status", "priority", "due_at", "labels", "created_at"];
    const rows = tasks.map((t) =>
      [
        t.id,
        t.title,
        t.status,
        `P${t.priority}`,
        t.due_at ?? "",
        t.labels.join(";"),
        t.created_at,
      ]
        .map(escape)
        .join(","),
    );
    const csv = [header.join(","), ...rows].join("\n");
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadBlob(`hariku-tugas-${dateStamp}.csv`, csv, "text/csv;charset=utf-8");
    toast.success("Tugas diekspor ke CSV");
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const data = JSON.parse(raw) as Record<string, unknown[]>;
      const supabase = createClient();

      const tables = ["areas", "tasks", "subtasks", "events", "notes", "habits", "habit_logs"] as const;
      let importedCount = 0;

      for (const table of tables) {
        const rows = data[table];
        if (!Array.isArray(rows) || rows.length === 0) continue;
        const normalized = rows.map((row) => ({
          ...(row as Record<string, unknown>),
          user_id: userId,
        }));
        if (isCloudMode && supabase && user) {
          const { error } = await supabase
            .from(table)
            .upsert(normalized, { onConflict: "id" });
          if (error) throw error;
        } else {
          const keyByTable: Record<(typeof tables)[number], readonly unknown[]> = {
            areas: getAreasQueryKey(userId),
            tasks: getTasksQueryKey(userId),
            subtasks: getSubtasksQueryKey(userId),
            events: getEventsQueryKey(userId),
            notes: getNotesQueryKey(userId),
            habits: getHabitsQueryKey(userId),
            habit_logs: getHabitLogsQueryKey(userId),
          };
          queryClient.setQueryData(keyByTable[table], normalized);
        }
        importedCount += normalized.length;
      }

      if (isCloudMode) {
        await queryClient.invalidateQueries();
      }
      toast.success(`Impor selesai (${importedCount} item diproses)`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Format file JSON tidak valid",
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Kata sandi minimal 6 karakter");
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      toast.error(error.message);
      return;
    }
    setNewPassword("");
    toast.success("Kata sandi berhasil diperbarui");
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) await supabase.auth.signOut();
    queryClient.clear();
    try {
      await del("hariku_rq_cache_v1");
    } catch {
      // Abaikan
    }
    router.replace("/login");
    router.refresh();
  };

  const handleDeleteAccount = async () => {
    if (confirmDelete.trim().toUpperCase() !== "HAPUS") {
      toast.error('Ketik "HAPUS" untuk mengonfirmasi penghapusan akun');
      return;
    }
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/account/delete", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus akun");
        return;
      }
      queryClient.clear();
      toast.success("Akun dan seluruh data berhasil dihapus");
      router.replace("/login");
      router.refresh();
    } finally {
      setDeletingAccount(false);
    }
  };

  const themeOptions: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { value: "light", label: "Terang", icon: <Sun className="h-4 w-4" /> },
    { value: "dark", label: "Gelap", icon: <Moon className="h-4 w-4" /> },
    { value: "system", label: "Otomatis", icon: <Monitor className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan & Profil</h1>
        <p className="text-sm text-muted-foreground">
          Profil pengguna, tema, zona waktu, notifikasi, ekspor/impor data, dan akun.
        </p>
      </div>

      {/* Profil Pengguna */}
      <Card id="profil">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-primary" />
            Profil Pengguna
          </CardTitle>
          <CardDescription>
            Nama Anda akan ditampilkan di sapaan halaman Hari Ini.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfileName} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Nama Panggilan / Nama Lengkap</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="profile-name"
                  value={profileNameValue}
                  onChange={(e) => setProfileNameOverride(e.target.value)}
                  placeholder="Contoh: Budi, Sari..."
                  maxLength={60}
                  className="flex-1 min-w-[200px]"
                />
                <Button type="submit" disabled={updateProfileName.isPending}>
                  {updateProfileName.isPending ? "Menyimpan..." : "Simpan Profil"}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {user
                ? `Email akun: ${user.email}`
                : "Mode pratinjau lokal — nama tersimpan di perangkat ini."}
            </p>
          </form>
        </CardContent>
      </Card>

      {/* Tema */}
      <Card>
        <CardHeader>
          <CardTitle>Tema Tampilan</CardTitle>
          <CardDescription>
            Tersimpan & tersinkron ke semua perangkat Anda.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {themeOptions.map((opt) => {
              const active = (settings?.theme ?? "system") === opt.value;
              return (
                <Button
                  key={opt.value}
                  variant={active ? "default" : "outline"}
                  onClick={() => updateSettings.mutate({ theme: opt.value })}
                  className="justify-center"
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Zona Waktu & Kalender */}
      <Card>
        <CardHeader>
          <CardTitle>Zona Waktu & Format</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="tz-select">Zona Waktu</Label>
            <Select
              id="tz-select"
              value={settings?.timezone ?? "Asia/Jakarta"}
              onChange={(e) => updateSettings.mutate({ timezone: e.target.value })}
            >
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
              <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
              <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
              <option value="Asia/Singapore">Asia/Singapore</option>
              <option value="UTC">UTC</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="timefmt-select">Format Jam</Label>
            <Select
              id="timefmt-select"
              value={settings?.time_format ?? "24h"}
              onChange={(e) =>
                updateSettings.mutate({ time_format: e.target.value as TimeFormat })
              }
            >
              <option value="24h">24 Jam (14:30)</option>
              <option value="12h">12 Jam (02:30 PM)</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="weekstart-select">Awal Minggu</Label>
            <Select
              id="weekstart-select"
              value={String(settings?.week_starts_on ?? 1)}
              onChange={(e) =>
                updateSettings.mutate({ week_starts_on: Number(e.target.value) })
              }
            >
              <option value="1">Senin</option>
              <option value="0">Minggu</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Notifikasi & Pasang PWA */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Notifikasi Pengingat & Aplikasi (PWA)</CardTitle>
            <Badge
              variant={
                notifPermission === "granted"
                  ? "default"
                  : notifPermission === "denied"
                    ? "destructive"
                    : "secondary"
              }
            >
              {notifPermission === "granted"
                ? "Izin Notifikasi Aktif"
                : notifPermission === "denied"
                  ? "Notifikasi Diblokir"
                  : notifPermission === "unsupported"
                    ? "Tidak Didukung"
                    : "Belum Diizinkan"}
            </Badge>
          </div>
          <CardDescription>
            Aktifkan notifikasi untuk pengingat acara, tugas, kebiasaan, dan timer fokus di atas layar HP.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {notifPermission !== "granted" ? (
              <Button onClick={() => void handleEnableLocalNotification()}>
                <Bell className="h-4 w-4" />
                Izinkan Notifikasi Perangkat
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => void handleTestLocalNotification()}
              >
                <Bell className="h-4 w-4" />
                Uji Notifikasi Perangkat
              </Button>
            )}

            <Button
              variant={pushActive ? "outline" : "default"}
              onClick={handleTogglePush}
              disabled={pushLoading}
            >
              {pushActive ? (
                <BellOff className="h-4 w-4" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              {pushActive ? "Nonaktifkan Notifikasi" : "Aktifkan Notifikasi Push"}
            </Button>

            {pushActive && (
              <Button variant="secondary" onClick={handleTestPush} disabled={testingPush}>
                Uji Notifikasi Server
              </Button>
            )}

            {canInstall && (
              <Button variant="outline" onClick={() => void promptInstall()}>
                <Download className="h-4 w-4" />
                Pasang Aplikasi
              </Button>
            )}
            {isInstalled && (
              <Badge variant="secondary">Aplikasi sudah terpasang</Badge>
            )}
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-foreground flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" />
              Petunjuk Pemasangan PWA {iosGuide ? "(iOS Safari terdeteksi)" : ""}
            </p>
            <p>
              <strong>iOS (Safari 16.4+):</strong> Ketuk ikon <em>Bagikan</em> (kotak
              panah ke atas) lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
              Web Push di iOS hanya aktif setelah aplikasi dipasang ke Layar Utama.
            </p>
            <p>
              <strong>Android / Desktop Chrome / Edge:</strong> Gunakan tombol{" "}
              <em>Pasang Aplikasi</em> di atas atau menu browser{" "}
              <em>Install Hariku</em>.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Kelola Area & Tag */}
      <Card>
        <CardHeader>
          <CardTitle>Bidang Hidup (Area) & Tag</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {areas.map((area) => (
              <div
                key={area.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
              >
                <div className="flex items-center gap-2.5 flex-1">
                  <span
                    className="h-3.5 w-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: area.color }}
                  />
                  <input
                    aria-label={`Ubah nama area ${area.name}`}
                    defaultValue={area.name}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      }
                    }}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== area.name) {
                        updateArea.mutate(
                          { id: area.id, name: val },
                          { onSuccess: () => toast.success("Nama area diperbarui") },
                        );
                      }
                    }}
                    className="bg-transparent text-sm font-medium outline-none focus:underline w-full"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Hapus area ${area.name}`}
                  onClick={() =>
                    deleteArea.mutate(area.id, {
                      onSuccess: () => toast.success(`Area "${area.name}" dihapus`),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                </Button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddArea} className="flex flex-wrap items-center gap-2">
            <Input
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              placeholder="Nama area baru..."
              className="flex-1 min-w-[160px]"
            />
            <div className="flex items-center gap-1">
              {AREA_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Pilih warna ${c}`}
                  onClick={() => setNewAreaColor(c)}
                  className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                    newAreaColor === c
                      ? "border-foreground scale-110"
                      : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
          </form>

          {allNoteTags.length > 0 && (
            <div className="pt-2 border-t border-border space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Tag Catatan Aktif
              </p>
              <div className="flex flex-wrap gap-1.5">
                {allNoteTags.map(([tag, count]) => (
                  <Badge key={tag} variant="secondary">
                    #{tag} ({count})
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ekspor & Impor Data */}
      <Card>
        <CardHeader>
          <CardTitle>Ekspor & Impor Data</CardTitle>
          <CardDescription>
            Cadangkan seluruh data ke JSON, ekspor daftar tugas ke CSV, atau pulihkan dari file JSON.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExportJSON}>
            <FileJson className="h-4 w-4" />
            Ekspor JSON Lengkap
          </Button>
          <Button variant="outline" onClick={handleExportTasksCSV}>
            <FileSpreadsheet className="h-4 w-4" />
            Ekspor Tugas (CSV)
          </Button>
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            Impor JSON
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJSON}
            className="hidden"
          />
        </CardContent>
      </Card>

      {/* Akun & Keamanan */}
      <Card>
        <CardHeader>
          <CardTitle>Akun & Keamanan</CardTitle>
          <CardDescription>
            {user ? `Masuk sebagai ${user.email}` : "Belum masuk ke akun Supabase"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {user && (
            <form onSubmit={handleChangePassword} className="flex flex-wrap gap-2">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Kata sandi baru (min. 6 karakter)"
                className="flex-1 min-w-[200px]"
              />
              <Button type="submit" variant="secondary">
                <KeyRound className="h-4 w-4" />
                Ganti Kata Sandi
              </Button>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              Keluar
            </Button>
          </div>

          {user && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 space-y-2">
              <p className="text-xs font-semibold text-destructive">
                Zona Berbahaya — Hapus Akun Permanen
              </p>
              <p className="text-xs text-muted-foreground">
                Menghapus akun akan menghapus seluruh tugas, jadwal, catatan,
                kebiasaan, dan riwayat fokus secara permanen.
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  value={confirmDelete}
                  onChange={(e) => setConfirmDelete(e.target.value)}
                  placeholder='Ketik "HAPUS" untuk konfirmasi'
                  className="flex-1 min-w-[180px]"
                />
                <Button
                  variant="destructive"
                  disabled={deletingAccount}
                  onClick={handleDeleteAccount}
                >
                  Hapus Akun Saya
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
