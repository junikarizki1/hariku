"use client";

import * as React from "react";
import { addDays, format, subDays } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Award, Flame, Minus, Plus, Trash2 } from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { calculateHabitStreak, isHabitCompletedOnDate } from "@/lib/streak";
import { getLocalDateKey } from "@/lib/time";
import { playNotificationSound, unlockAudio } from "@/lib/sound";
import { useAreas } from "@/lib/queries/use-areas";
import {
  useDeleteHabit,
  useHabitLogs,
  useHabits,
  useUpsertHabitLog,
} from "@/lib/queries/use-habits";
import { useSettings } from "@/lib/queries/use-settings";
import { useAppState } from "@/components/providers/app-state-provider";
import { HabitFormDialog } from "@/components/habits/habit-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

export default function HabitsPage() {
  const { data: habits = [], isLoading } = useHabits();
  const { data: logs = [] } = useHabitLogs();
  const { data: areas = [] } = useAreas();
  const { data: settings } = useSettings();
  const { selectedAreaId } = useAppState();
  const upsertLog = useUpsertHabitLog();
  const deleteHabit = useDeleteHabit();

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const todayKey = getLocalDateKey(new Date(), timezone);

  const [selectedDate, setSelectedDate] = React.useState(todayKey);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const areaMap = React.useMemo(
    () => new Map(areas.map((a) => [a.id, a])),
    [areas],
  );

  const filteredHabits = React.useMemo(
    () =>
      habits.filter(
        (h) =>
          !h.archived &&
          (selectedAreaId === "all" || h.area_id === selectedAreaId),
      ),
    [habits, selectedAreaId],
  );

  const logsByHabit = React.useMemo(() => {
    const map = new Map<string, typeof logs>();
    for (const l of logs) {
      const arr = map.get(l.habit_id) ?? [];
      arr.push(l);
      map.set(l.habit_id, arr);
    }
    return map;
  }, [logs]);

  // Heatmap 84 hari terakhir (12 minggu)
  const heatmapDays = React.useMemo(() => {
    const today = new Date();
    const days: { key: string; label: string; ratio: number }[] = [];
    for (let i = 83; i >= 0; i--) {
      const d = subDays(today, i);
      const key = getLocalDateKey(d, timezone);
      let completed = 0;
      for (const h of filteredHabits) {
        const hLogs = logsByHabit.get(h.id) ?? [];
        const log = hLogs.find((l) => l.log_date === key);
        if (isHabitCompletedOnDate(h, log?.value)) completed++;
      }
      const ratio =
        filteredHabits.length > 0 ? completed / filteredHabits.length : 0;
      days.push({
        key,
        label: format(d, "d MMM yyyy", { locale: idLocale }),
        ratio,
      });
    }
    return days;
  }, [filteredHabits, logsByHabit, timezone]);

  // Tren 14 hari terakhir untuk grafik
  const chartData = React.useMemo(() => {
    const start = subDays(new Date(), 13);
    return Array.from({ length: 14 }, (_, idx) => {
      const d = addDays(start, idx);
      const key = getLocalDateKey(d, timezone);
      let completed = 0;
      for (const h of filteredHabits) {
        const hLogs = logsByHabit.get(h.id) ?? [];
        const log = hLogs.find((l) => l.log_date === key);
        if (isHabitCompletedOnDate(h, log?.value)) completed++;
      }
      return {
        day: format(d, "d/M"),
        selesai: completed,
      };
    });
  }, [filteredHabits, logsByHabit, timezone]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kebiasaan</h1>
          <p className="text-sm text-muted-foreground">
            Jaga konsistensi harian dengan pelacak streak & heatmap aktivitas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label="Tanggal log kebiasaan"
            value={selectedDate}
            max={todayKey}
            onChange={(e) => setSelectedDate(e.target.value || todayKey)}
            className="w-auto h-9 min-h-[36px]"
          />
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            Kebiasaan Baru
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
      ) : filteredHabits.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <p className="text-sm font-medium">Belum ada kebiasaan aktif</p>
          <p className="text-xs text-muted-foreground">
            Mulai dari kebiasaan kecil, misalnya olahraga, membaca, atau minum air.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredHabits.map((habit) => {
            const hLogs = logsByHabit.get(habit.id) ?? [];
            const dayLog = hLogs.find((l) => l.log_date === selectedDate);
            const value = dayLog?.value ?? 0;
            const completed = isHabitCompletedOnDate(habit, value);
            const streak = calculateHabitStreak(habit, hLogs, todayKey);
            const area = habit.area_id ? areaMap.get(habit.area_id) : undefined;

            return (
              <Card key={habit.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {habit.kind === "check" ? (
                      <Checkbox
                        checked={completed}
                        onCheckedChange={() => {
                          unlockAudio();
                          if (!completed) playNotificationSound("habit_done");
                          upsertLog.mutate({
                            habit_id: habit.id,
                            log_date: selectedDate,
                            value: completed ? 0 : 1,
                          });
                        }}
                        aria-label={`Centang ${habit.name}`}
                      />
                    ) : (
                      <span
                        className="h-3.5 w-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: habit.color }}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{habit.name}</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {area && <span>{area.name}</span>}
                        {habit.weekly_target ? (
                          <span>• {habit.weekly_target}x/minggu</span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Hapus ${habit.name}`}
                    onClick={() =>
                      deleteHabit.mutate(habit.id, {
                        onSuccess: () => toast.success("Kebiasaan dihapus"),
                      })
                    }
                    className="text-muted-foreground hover:text-destructive p-1 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {habit.kind === "count" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">
                        {value}/{habit.target ?? 1} {habit.unit ?? "kali"}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0 min-h-0"
                          aria-label={`Kurangi ${habit.name}`}
                          onClick={() =>
                            upsertLog.mutate({
                              habit_id: habit.id,
                              log_date: selectedDate,
                              value: Math.max(0, value - 1),
                            })
                          }
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0 min-h-0"
                          aria-label={`Tambah ${habit.name}`}
                          onClick={() => {
                            unlockAudio();
                            const nextValue = value + 1;
                            if (
                              !completed &&
                              isHabitCompletedOnDate(habit, nextValue)
                            ) {
                              playNotificationSound("habit_done");
                            }
                            upsertLog.mutate({
                              habit_id: habit.id,
                              log_date: selectedDate,
                              value: nextValue,
                            });
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            (value / Math.max(1, habit.target ?? 1)) * 100,
                          )}%`,
                          backgroundColor: habit.color,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <Badge variant="secondary" className="gap-1 text-xs">
                    <Flame className="h-3 w-3 text-amber-500" />
                    Streak: {streak.current}
                  </Badge>
                  <Badge variant="outline" className="gap-1 text-xs">
                    <Award className="h-3 w-3 text-primary" />
                    Terpanjang: {streak.longest}
                  </Badge>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Heatmap Kalender */}
      <Card>
        <CardHeader>
          <CardTitle>Heatmap 12 Minggu Terakhir</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-12 sm:grid-cols-[repeat(21,minmax(0,1fr))] gap-1.5">
            {heatmapDays.map((d) => {
              const bgClass =
                d.ratio === 0
                  ? "bg-muted"
                  : d.ratio < 0.4
                    ? "bg-emerald-500/30"
                    : d.ratio < 0.8
                      ? "bg-emerald-500/65"
                      : "bg-emerald-500";
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedDate(d.key)}
                  title={`${d.label}: ${Math.round(d.ratio * 100)}% selesai`}
                  className={`aspect-square rounded-sm ${bgClass} ${
                    selectedDate === d.key ? "ring-2 ring-primary" : ""
                  } cursor-pointer`}
                />
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Grafik Tren */}
      <Card>
        <CardHeader>
          <CardTitle>Tren Penyelesaian 14 Hari</CardTitle>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="selesai" fill="#4f46e5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <HabitFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        defaultAreaId={selectedAreaId !== "all" ? selectedAreaId : null}
      />
    </div>
  );
}
