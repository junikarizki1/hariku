"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { addDays, format, startOfWeek, subDays } from "date-fns";
import { Bell, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { formatDurationCompact, getLocalDateKey } from "@/lib/time";
import {
  requestNotificationPermission,
  syncFocusTimerToServiceWorker,
} from "@/lib/notifications";
import { useNotificationPermission } from "@/hooks/use-notification-permission";
import { formatTimerClock, useTimer } from "@/hooks/use-timer";
import { useAreas } from "@/lib/queries/use-areas";
import { useFocusSessions } from "@/lib/queries/use-focus";
import { useSettings, useUpdateSettings } from "@/lib/queries/use-settings";
import { useTasks } from "@/lib/queries/use-tasks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import type { FocusKind } from "@/types/database";

function FocusPageContent() {
  const searchParams = useSearchParams();
  const initialTaskId = searchParams.get("taskId");

  const timer = useTimer();
  const { data: tasks = [] } = useTasks();
  const { data: areas = [] } = useAreas();
  const { data: sessions = [] } = useFocusSessions();
  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();
  const notifPermission = useNotificationPermission();

  const handleEnableTopTimerNotif = async () => {
    const res = await requestNotificationPermission();
    if (res === "granted") {
      toast.success("Timer di layar atas HP (notifikasi) diaktifkan");
      if (timer.activeTimer) {
        void syncFocusTimerToServiceWorker({
          kind: timer.activeTimer.kind,
          started_at: timer.activeTimer.started_at,
          planned_seconds: timer.activeTimer.planned_seconds,
          paused_at: timer.activeTimer.paused_at,
          paused_total_seconds: timer.activeTimer.paused_total_seconds,
          taskTitle: timer.activeTaskTitle,
          timeFormat: timer.timeFormat,
          timezone: timer.timezone,
        });
      }
    } else if (res === "denied") {
      toast.error(
        "Izin notifikasi ditolak. Aktifkan lewat pengaturan browser untuk melihat timer di atas layar.",
      );
    }
  };

  React.useEffect(() => {
    if (initialTaskId && !timer.activeTimer) {
      timer.setSelectedTaskId(initialTaskId);
    }
  }, [initialTaskId]); // eslint-disable-line react-hooks/exhaustive-deps

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const todayKey = getLocalDateKey(new Date(), timezone);
  const weekStartKey = getLocalDateKey(
    startOfWeek(new Date(), { weekStartsOn: 1 }),
    timezone,
  );

  const focusOnlySessions = React.useMemo(
    () => sessions.filter((s) => s.kind === "focus" && s.completed),
    [sessions],
  );

  const todaySeconds = React.useMemo(
    () =>
      focusOnlySessions
        .filter((s) => getLocalDateKey(s.started_at, timezone) === todayKey)
        .reduce((acc, s) => acc + s.duration_seconds, 0),
    [focusOnlySessions, timezone, todayKey],
  );

  const weekSeconds = React.useMemo(
    () =>
      focusOnlySessions
        .filter((s) => getLocalDateKey(s.started_at, timezone) >= weekStartKey)
        .reduce((acc, s) => acc + s.duration_seconds, 0),
    [focusOnlySessions, timezone, weekStartKey],
  );

  const dailyChartData = React.useMemo(() => {
    const start = subDays(new Date(), 6);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      const key = getLocalDateKey(d, timezone);
      const mins = Math.round(
        focusOnlySessions
          .filter((s) => getLocalDateKey(s.started_at, timezone) === key)
          .reduce((acc, s) => acc + s.duration_seconds, 0) / 60,
      );
      return { day: format(d, "EEE"), menit: mins };
    });
  }, [focusOnlySessions, timezone]);

  const byArea = React.useMemo(() => {
    const areaMap = new Map(areas.map((a) => [a.id, a.name]));
    const counts = new Map<string, number>();
    for (const s of focusOnlySessions) {
      const name = (s.area_id && areaMap.get(s.area_id)) || "Lainnya";
      counts.set(name, (counts.get(name) ?? 0) + s.duration_seconds);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [focusOnlySessions, areas]);

  const byTask = React.useMemo(() => {
    const taskMap = new Map(tasks.map((t) => [t.id, t.title]));
    const counts = new Map<string, number>();
    for (const s of focusOnlySessions) {
      const name = (s.task_id && taskMap.get(s.task_id)) || "Tanpa tugas";
      counts.set(name, (counts.get(name) ?? 0) + s.duration_seconds);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [focusOnlySessions, tasks]);

  const activeDaysCount = React.useMemo(() => {
    const days = new Set(
      focusOnlySessions.map((s) => getLocalDateKey(s.started_at, timezone)),
    );
    return Math.max(1, days.size);
  }, [focusOnlySessions, timezone]);

  const progressPct =
    timer.plannedSeconds > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((timer.plannedSeconds - timer.remainingSeconds) /
              timer.plannedSeconds) *
              100,
          ),
        )
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Timer Fokus</h1>
        <p className="text-sm text-muted-foreground">
          Timer Pomodoro akurat berbasis timestamp dan tersinkron lintas perangkat.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex flex-col items-center space-y-6">
          <Tabs
            value={timer.selectedKind}
            onValueChange={(v) => {
              if (timer.activeTimer) {
                toast.info(
                  "Reset atau selesaikan timer aktif terlebih dahulu untuk mengganti mode",
                );
                return;
              }
              timer.setSelectedKind(v as FocusKind);
            }}
            options={[
              { value: "focus", label: `Fokus (${timer.pomodoro.focus}m)` },
              {
                value: "short_break",
                label: `Istirahat (${timer.pomodoro.short}m)`,
              },
              {
                value: "long_break",
                label: `Panjang (${timer.pomodoro.long}m)`,
              },
            ]}
          />

          <div className="text-center space-y-2">
            <div className="font-mono text-6xl sm:text-7xl font-bold tracking-tight tabular-nums">
              {formatTimerClock(timer.remainingSeconds)}
            </div>
            <div className="h-2 w-64 max-w-full overflow-hidden rounded-full bg-muted mx-auto">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="w-full max-w-sm space-y-1.5">
            <Label htmlFor="focus-task">Kaitkan dengan Tugas (Opsional)</Label>
            <Select
              id="focus-task"
              value={timer.selectedTaskId ?? ""}
              disabled={Boolean(timer.activeTimer)}
              onChange={(e) => timer.setSelectedTaskId(e.target.value || null)}
            >
              <option value="">Fokus bebas (tanpa tugas)</option>
              {tasks
                .filter((t) => t.status !== "done")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </Select>
          </div>

          <div className="flex items-center gap-3">
            {!timer.activeTimer ? (
              <Button size="lg" onClick={() => timer.start()}>
                <Play className="h-4 w-4" />
                Mulai Fokus
              </Button>
            ) : timer.isPaused ? (
              <Button size="lg" onClick={timer.resume}>
                <Play className="h-4 w-4" />
                Lanjutkan
              </Button>
            ) : (
              <Button size="lg" variant="secondary" onClick={timer.pause}>
                <Pause className="h-4 w-4" />
                Jeda
              </Button>
            )}

            <Button
              variant="outline"
              size="icon"
              onClick={timer.skip}
              aria-label="Lewati sesi"
              title="Lewati"
            >
              <SkipForward className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={timer.reset}
              aria-label="Reset timer"
              title="Reset"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>

          {notifPermission !== "unsupported" && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <Bell className="h-3.5 w-3.5 text-primary shrink-0" />
              {notifPermission === "granted" ? (
                <span>
                  Timer layar atas HP aktif — tetap terlihat di bilah notifikasi saat keluar dari aplikasi.
                </span>
              ) : notifPermission === "denied" ? (
                <span>
                  Izin notifikasi diblokir browser. Aktifkan di pengaturan situs agar timer tampil di atas layar HP.
                </span>
              ) : (
                <>
                  <span>Tampilkan timer di atas layar HP saat keluar aplikasi:</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => void handleEnableTopTimerNotif()}
                  >
                    Aktifkan Notifikasi
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Statistik Ringkas */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Fokus Hari Ini</p>
          <p className="text-2xl font-bold mt-1">
            {formatDurationCompact(todaySeconds)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Fokus Minggu Ini</p>
          <p className="text-2xl font-bold mt-1">
            {formatDurationCompact(weekSeconds)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Rata-rata Sesi / Hari</p>
          <p className="text-2xl font-bold mt-1">
            {(focusOnlySessions.length / activeDaysCount).toFixed(1)}
          </p>
        </Card>
      </div>

      {/* Grafik 7 Hari */}
      <Card>
        <CardHeader>
          <CardTitle>Menit Fokus 7 Hari Terakhir</CardTitle>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyChartData}>
              <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="menit" fill="#4f46e5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rincian per Area</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {byArea.length === 0 ? (
              <p className="text-muted-foreground text-xs">Belum ada sesi selesai.</p>
            ) : (
              byArea.map(([name, secs]) => (
                <div key={name} className="flex justify-between">
                  <span>{name}</span>
                  <span className="font-medium">{formatDurationCompact(secs)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rincian per Tugas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {byTask.length === 0 ? (
              <p className="text-muted-foreground text-xs">Belum ada sesi selesai.</p>
            ) : (
              byTask.map(([name, secs]) => (
                <div key={name} className="flex justify-between gap-2">
                  <span className="truncate">{name}</span>
                  <span className="font-medium shrink-0">
                    {formatDurationCompact(secs)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pengaturan Durasi Pomodoro */}
      <Card>
        <CardHeader>
          <CardTitle>Durasi Pomodoro (menit)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <PomodoroNumberField
            id="pom-focus"
            label="Fokus"
            min={1}
            max={120}
            value={timer.pomodoro.focus}
            onCommit={(val) =>
              updateSettings.mutate({
                pomodoro: { ...timer.pomodoro, focus: val },
              })
            }
          />
          <PomodoroNumberField
            id="pom-short"
            label="Istirahat Pendek"
            min={1}
            max={60}
            value={timer.pomodoro.short}
            onCommit={(val) =>
              updateSettings.mutate({
                pomodoro: { ...timer.pomodoro, short: val },
              })
            }
          />
          <PomodoroNumberField
            id="pom-long"
            label="Istirahat Panjang"
            min={1}
            max={60}
            value={timer.pomodoro.long}
            onCommit={(val) =>
              updateSettings.mutate({
                pomodoro: { ...timer.pomodoro, long: val },
              })
            }
          />
          <PomodoroNumberField
            id="pom-cycles"
            label="Siklus"
            min={1}
            max={10}
            value={timer.pomodoro.cycles}
            onCommit={(val) =>
              updateSettings.mutate({
                pomodoro: { ...timer.pomodoro, cycles: val },
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

function PomodoroNumberField({
  id,
  label,
  min,
  max,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  onCommit: (nextValue: number) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(String(value));

  const commit = () => {
    setEditing(false);
    const parsed = Number(draft);
    if (!draft.trim() || Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)));
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={editing ? draft : String(value)}
        onFocus={() => {
          setDraft(String(value));
          setEditing(true);
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

export default function FocusPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-muted animate-pulse" />}>
      <FocusPageContent />
    </Suspense>
  );
}
