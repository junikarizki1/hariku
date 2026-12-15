"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { addDays, format, startOfWeek, subDays } from "date-fns";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDurationCompact, getLocalDateKey } from "@/lib/time";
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
              if (!timer.activeTimer) {
                timer.setSelectedKind(v as FocusKind);
              }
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
          <div className="space-y-1">
            <Label htmlFor="pom-focus">Fokus</Label>
            <Input
              id="pom-focus"
              type="number"
              min={1}
              max={120}
              value={timer.pomodoro.focus}
              onChange={(e) =>
                updateSettings.mutate({
                  pomodoro: {
                    ...timer.pomodoro,
                    focus: Math.max(1, Number(e.target.value) || 25),
                  },
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pom-short">Istirahat Pendek</Label>
            <Input
              id="pom-short"
              type="number"
              min={1}
              max={60}
              value={timer.pomodoro.short}
              onChange={(e) =>
                updateSettings.mutate({
                  pomodoro: {
                    ...timer.pomodoro,
                    short: Math.max(1, Number(e.target.value) || 5),
                  },
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pom-long">Istirahat Panjang</Label>
            <Input
              id="pom-long"
              type="number"
              min={1}
              max={60}
              value={timer.pomodoro.long}
              onChange={(e) =>
                updateSettings.mutate({
                  pomodoro: {
                    ...timer.pomodoro,
                    long: Math.max(1, Number(e.target.value) || 15),
                  },
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pom-cycles">Siklus</Label>
            <Input
              id="pom-cycles"
              type="number"
              min={1}
              max={10}
              value={timer.pomodoro.cycles}
              onChange={(e) =>
                updateSettings.mutate({
                  pomodoro: {
                    ...timer.pomodoro,
                    cycles: Math.max(1, Number(e.target.value) || 4),
                  },
                })
              }
            />
          </div>
        </CardContent>
      </Card>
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
