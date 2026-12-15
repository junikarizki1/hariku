"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Columns3,
  List,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { getDueBucket } from "@/lib/time";
import { useAreas } from "@/lib/queries/use-areas";
import { useSettings } from "@/lib/queries/use-settings";
import {
  useSubtasks,
  useTasks,
  useUpdateTask,
} from "@/lib/queries/use-tasks";
import { useAppState } from "@/components/providers/app-state-provider";
import { QuickAddInput } from "@/components/shared/quick-add-input";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import type { Task, TaskStatus } from "@/types/database";

const BUCKET_ORDER: Array<{
  key: ReturnType<typeof getDueBucket>;
  label: string;
}> = [
  { key: "overdue", label: "Terlambat" },
  { key: "today", label: "Hari ini" },
  { key: "tomorrow", label: "Besok" },
  { key: "this_week", label: "Minggu ini" },
  { key: "later", label: "Nanti" },
  { key: "none", label: "Tanpa tenggat" },
];

const KANBAN_COLS: Array<{ status: TaskStatus; label: string }> = [
  { status: "todo", label: "Belum" },
  { status: "doing", label: "Dikerjakan" },
  { status: "done", label: "Selesai" },
];

export default function TasksPage() {
  const { data: tasks = [], isLoading } = useTasks();
  const { data: subtasks = [] } = useSubtasks();
  const { data: areas = [] } = useAreas();
  const { data: settings } = useSettings();
  const { selectedAreaId } = useAppState();
  const updateTask = useUpdateTask();

  const [viewMode, setViewMode] = React.useState<"list" | "kanban">("list");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("active");
  const [labelFilter, setLabelFilter] = React.useState<string>("all");
  const [sortBy, setSortBy] = React.useState<"due" | "priority" | "created">("due");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [draggedTaskId, setDraggedTaskId] = React.useState<string | null>(null);

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const timeFormat = settings?.time_format ?? "24h";

  const areaMap = React.useMemo(
    () => new Map(areas.map((a) => [a.id, a])),
    [areas],
  );

  const subtasksByTask = React.useMemo(() => {
    const map = new Map<string, typeof subtasks>();
    for (const s of subtasks) {
      const arr = map.get(s.task_id) ?? [];
      arr.push(s);
      map.set(s.task_id, arr);
    }
    return map;
  }, [subtasks]);

  const allLabels = React.useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      for (const l of t.labels) set.add(l);
    }
    return Array.from(set).sort();
  }, [tasks]);

  const filteredTasks = React.useMemo(() => {
    const list = tasks.filter((t) => {
      if (selectedAreaId !== "all" && t.area_id !== selectedAreaId) return false;
      if (priorityFilter !== "all" && String(t.priority) !== priorityFilter)
        return false;
      if (labelFilter !== "all" && !t.labels.includes(labelFilter)) return false;
      if (viewMode === "list") {
        if (statusFilter === "active" && t.status === "done") return false;
        if (
          statusFilter !== "all" &&
          statusFilter !== "active" &&
          t.status !== statusFilter
        ) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "priority") {
        if (a.priority !== b.priority) return a.priority - b.priority;
      } else if (sortBy === "created") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      } else {
        if (a.due_at && b.due_at) {
          return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
        }
        if (a.due_at) return -1;
        if (b.due_at) return 1;
      }
      return a.priority - b.priority;
    });
  }, [
    tasks,
    selectedAreaId,
    priorityFilter,
    labelFilter,
    statusFilter,
    sortBy,
    viewMode,
  ]);

  const groupedByDue = React.useMemo(() => {
    const groups = new Map<string, Task[]>();
    for (const b of BUCKET_ORDER) groups.set(b.key, []);

    for (const t of filteredTasks) {
      const bucket = t.status === "done" ? "none" : getDueBucket(t.due_at, timezone);
      const arr = groups.get(bucket) ?? [];
      arr.push(t);
      groups.set(bucket, arr);
    }
    return groups;
  }, [filteredTasks, timezone]);

  const openCreate = () => {
    setEditingTask(null);
    setDialogOpen(true);
  };

  const openEdit = (task: Task) => {
    setEditingTask(task);
    setDialogOpen(true);
  };

  const moveStatus = (taskId: string, nextStatus: TaskStatus) => {
    updateTask.mutate(
      {
        id: taskId,
        status: nextStatus,
        completed_at: nextStatus === "done" ? new Date().toISOString() : null,
      },
      {
        onSuccess: () => toast.success("Status tugas diperbarui"),
      },
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tugas</h1>
          <p className="text-sm text-muted-foreground">
            Kelola prioritas P1–P4, subtugas, dan alur kerja Anda.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tabs
            value={viewMode}
            onValueChange={(v) => setViewMode(v as "list" | "kanban")}
            options={[
              { value: "list", label: "Daftar", icon: <List className="h-4 w-4" /> },
              {
                value: "kanban",
                label: "Kanban",
                icon: <Columns3 className="h-4 w-4" />,
              },
            ]}
          />
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Tugas Baru</span>
          </Button>
        </div>
      </div>

      <Card className="p-3">
        <QuickAddInput placeholder="Tambah cepat: mis. kirim laporan besok jam 10 !p1 #kerja" />
      </Card>

      {/* Filter & Urutan */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Filter prioritas"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="w-auto min-w-[130px] h-9 min-h-[36px] text-xs sm:text-sm"
        >
          <option value="all">Semua Prioritas</option>
          <option value="1">P1</option>
          <option value="2">P2</option>
          <option value="3">P3</option>
          <option value="4">P4</option>
        </Select>

        {viewMode === "list" && (
          <Select
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-auto min-w-[130px] h-9 min-h-[36px] text-xs sm:text-sm"
          >
            <option value="active">Aktif (Belum & Dikerjakan)</option>
            <option value="todo">Belum</option>
            <option value="doing">Dikerjakan</option>
            <option value="done">Selesai</option>
            <option value="all">Semua Status</option>
          </Select>
        )}

        {allLabels.length > 0 && (
          <Select
            aria-label="Filter label"
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            className="w-auto min-w-[120px] h-9 min-h-[36px] text-xs sm:text-sm"
          >
            <option value="all">Semua Label</option>
            {allLabels.map((l) => (
              <option key={l} value={l}>
                #{l}
              </option>
            ))}
          </Select>
        )}

        <Select
          aria-label="Urutkan tugas"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "due" | "priority" | "created")}
          className="w-auto min-w-[140px] h-9 min-h-[36px] text-xs sm:text-sm ml-auto"
        >
          <option value="due">Urut: Tenggat</option>
          <option value="priority">Urut: Prioritas</option>
          <option value="created">Urut: Terbaru</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
      ) : viewMode === "list" ? (
        filteredTasks.length === 0 ? (
          <Card className="p-8 text-center space-y-2">
            <p className="text-sm font-medium">Tidak ada tugas yang cocok</p>
            <p className="text-xs text-muted-foreground">
              Tekan <kbd className="rounded bg-muted px-1.5 py-0.5">Q</kbd> atau
              gunakan kotak di atas untuk menambah tugas pertama.
            </p>
          </Card>
        ) : (
          <div className="space-y-6">
            {BUCKET_ORDER.map((bucket) => {
              const items = groupedByDue.get(bucket.key) ?? [];
              if (items.length === 0) return null;
              return (
                <section key={bucket.key} className="space-y-2">
                  <h2
                    className={`text-xs font-semibold uppercase tracking-wider ${
                      bucket.key === "overdue"
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }`}
                  >
                    {bucket.label} ({items.length})
                  </h2>
                  <div className="space-y-2">
                    {items.map((t) => (
                      <TaskItem
                        key={t.id}
                        task={t}
                        area={t.area_id ? areaMap.get(t.area_id) : undefined}
                        subtasks={subtasksByTask.get(t.id)}
                        timezone={timezone}
                        timeFormat={timeFormat}
                        onEdit={openEdit}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : (
        /* Papan Kanban dengan Drag & Drop + tombol pindah aksesibel */
        <div className="grid gap-4 md:grid-cols-3">
          {KANBAN_COLS.map((col, colIdx) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = draggedTaskId || e.dataTransfer.getData("text/plain");
                  if (id) moveStatus(id, col.status);
                  setDraggedTaskId(null);
                }}
                className="flex flex-col rounded-xl border border-border bg-muted/40 p-3 min-h-[300px] space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-semibold">{col.label}</h2>
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2 flex-1">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(t.id);
                        e.dataTransfer.setData("text/plain", t.id);
                      }}
                      className="space-y-1"
                    >
                      <TaskItem
                        task={t}
                        area={t.area_id ? areaMap.get(t.area_id) : undefined}
                        subtasks={subtasksByTask.get(t.id)}
                        timezone={timezone}
                        timeFormat={timeFormat}
                        onEdit={openEdit}
                      />
                      <div className="flex justify-end gap-1 px-1">
                        {colIdx > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              moveStatus(t.id, KANBAN_COLS[colIdx - 1].status)
                            }
                            aria-label={`Pindah ke ${KANBAN_COLS[colIdx - 1].label}`}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
                          >
                            <ArrowLeft className="h-3 w-3" />
                            {KANBAN_COLS[colIdx - 1].label}
                          </button>
                        )}
                        {colIdx < KANBAN_COLS.length - 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              moveStatus(t.id, KANBAN_COLS[colIdx + 1].status)
                            }
                            aria-label={`Pindah ke ${KANBAN_COLS[colIdx + 1].label}`}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
                          >
                            {KANBAN_COLS[colIdx + 1].label}
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TaskFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        task={editingTask}
        defaultAreaId={selectedAreaId !== "all" ? selectedAreaId : null}
      />
    </div>
  );
}
