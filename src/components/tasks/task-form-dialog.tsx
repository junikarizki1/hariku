"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatInTimeZone } from "date-fns-tz";
import { useAreas } from "@/lib/queries/use-areas";
import { useSettings } from "@/lib/queries/use-settings";
import {
  useCreateSubtask,
  useCreateTask,
  useDeleteSubtask,
  useDeleteTask,
  useSubtasks,
  useToggleSubtask,
  useUpdateTask,
} from "@/lib/queries/use-tasks";
import { buildRRuleString, formatRRuleIndonesian, type SimpleFreq } from "@/lib/recurrence";
import { getLocalDateKey, zonedDateTimeToUtc } from "@/lib/time";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Task, TaskPriority, TaskStatus } from "@/types/database";

const taskSchema = z.object({
  title: z.string().min(1, "Judul tugas wajib diisi"),
  description: z.string().optional(),
  area_id: z.string().optional(),
  priority: z.enum(["1", "2", "3", "4"]),
  status: z.enum(["todo", "doing", "done"]),
  dueDate: z.string().optional(),
  dueTime: z.string().optional(),
  labelsText: z.string().optional(),
  repeatFreq: z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY"]),
  reminderMinutes: z.string().optional(),
});

type TaskFormValues = z.infer<typeof taskSchema>;

function detectSimpleFreq(rrule: string | null): SimpleFreq {
  if (!rrule) return "NONE";
  if (rrule.includes("FREQ=DAILY")) return "DAILY";
  if (rrule.includes("FREQ=WEEKLY")) return "WEEKLY";
  if (rrule.includes("FREQ=MONTHLY")) return "MONTHLY";
  return "NONE";
}

function TaskFormBody({
  task,
  defaultAreaId,
  onClose,
}: {
  task: Task | null;
  defaultAreaId?: string | null;
  onClose: () => void;
}) {
  const { data: areas = [] } = useAreas();
  const { data: settings } = useSettings();
  const { data: allSubtasks = [] } = useSubtasks();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createSubtask = useCreateSubtask();
  const toggleSubtask = useToggleSubtask();
  const deleteSubtask = useDeleteSubtask();

  const [newSubtask, setNewSubtask] = React.useState("");
  const timezone = settings?.timezone ?? "Asia/Jakarta";

  const taskSubtasks = React.useMemo(
    () => (task ? allSubtasks.filter((s) => s.task_id === task.id) : []),
    [allSubtasks, task],
  );

  const defaults: TaskFormValues = task
    ? {
        title: task.title,
        description: task.description ?? "",
        area_id: task.area_id ?? "",
        priority: String(task.priority) as "1" | "2" | "3" | "4",
        status: task.status,
        dueDate: task.due_at ? getLocalDateKey(task.due_at, timezone) : "",
        dueTime:
          task.due_at && task.due_has_time
            ? formatInTimeZone(new Date(task.due_at), timezone, "HH:mm")
            : "",
        labelsText: (task.labels ?? []).join(", "),
        repeatFreq: detectSimpleFreq(task.rrule) as
          | "NONE"
          | "DAILY"
          | "WEEKLY"
          | "MONTHLY",
        reminderMinutes:
          (task.reminder_offsets ?? []).length > 0
            ? String(task.reminder_offsets[0])
            : "",
      }
    : {
        title: "",
        description: "",
        area_id: defaultAreaId ?? "",
        priority: "4",
        status: "todo",
        dueDate: "",
        dueTime: "",
        labelsText: "",
        repeatFreq: "NONE",
        reminderMinutes: "",
      };

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: defaults,
  });

  const onSubmit = (values: TaskFormValues) => {
    let dueAt: string | null = null;
    let dueHasTime = false;

    if (values.dueDate) {
      if (values.dueTime) {
        dueAt = zonedDateTimeToUtc(
          values.dueDate,
          values.dueTime,
          timezone,
        ).toISOString();
        dueHasTime = true;
      } else {
        dueAt = zonedDateTimeToUtc(values.dueDate, "23:59", timezone).toISOString();
      }
    }

    const labels = (values.labelsText ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const reminderNum = values.reminderMinutes ? Number(values.reminderMinutes) : NaN;
    const reminderOffsets =
      !Number.isNaN(reminderNum) && reminderNum >= 0 ? [reminderNum] : [];

    const rrule = buildRRuleString({ freq: values.repeatFreq });

    if (task) {
      updateTask.mutate(
        {
          id: task.id,
          title: values.title.trim(),
          description: values.description?.trim() || null,
          area_id: values.area_id || null,
          priority: Number(values.priority) as TaskPriority,
          status: values.status as TaskStatus,
          due_at: dueAt,
          due_has_time: dueHasTime,
          labels,
          rrule,
          reminder_offsets: reminderOffsets,
          completed_at:
            values.status === "done"
              ? task.completed_at ?? new Date().toISOString()
              : null,
        },
        {
          onSuccess: () => {
            toast.success("Tugas diperbarui");
            onClose();
          },
        },
      );
    } else {
      createTask.mutate(
        {
          title: values.title.trim(),
          description: values.description?.trim() || null,
          area_id: values.area_id || null,
          priority: Number(values.priority) as TaskPriority,
          status: values.status as TaskStatus,
          due_at: dueAt,
          due_has_time: dueHasTime,
          labels,
          rrule,
          reminder_offsets: reminderOffsets,
        },
        {
          onSuccess: () => {
            toast.success("Tugas ditambahkan");
            onClose();
          },
        },
      );
    }
  };

  const handleAddSubtask = () => {
    if (!task || !newSubtask.trim()) return;
    createSubtask.mutate({ task_id: task.id, title: newSubtask.trim() });
    setNewSubtask("");
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{task ? "Detail & Ubah Tugas" : "Tugas Baru"}</DialogTitle>
        <DialogDescription>
          {task?.rrule
            ? `Pengulangan aktif: ${formatRRuleIndonesian(task.rrule)}`
            : "Atur prioritas Eisenhower, area, tenggat, dan pengingat."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="task-title">Judul</Label>
          <Input
            id="task-title"
            placeholder="Apa yang perlu dikerjakan?"
            {...register("title")}
          />
          {errors.title && (
            <p className="text-xs text-destructive">{errors.title.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="task-desc">Deskripsi</Label>
          <Textarea
            id="task-desc"
            rows={2}
            placeholder="Catatan tambahan (opsional)"
            {...register("description")}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="task-priority">Prioritas</Label>
            <Select id="task-priority" {...register("priority")}>
              <option value="1">P1 — Penting & Mendesak</option>
              <option value="2">P2 — Penting, Tak Mendesak</option>
              <option value="3">P3 — Mendesak, Kurang Penting</option>
              <option value="4">P4 — Lainnya</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-status">Status</Label>
            <Select id="task-status" {...register("status")}>
              <option value="todo">Belum</option>
              <option value="doing">Dikerjakan</option>
              <option value="done">Selesai</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="task-area">Area</Label>
            <Select id="task-area" {...register("area_id")}>
              <option value="">Tanpa Area</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-repeat">Ulangi</Label>
            <Select id="task-repeat" {...register("repeatFreq")}>
              <option value="NONE">Tidak berulang</option>
              <option value="DAILY">Harian</option>
              <option value="WEEKLY">Mingguan</option>
              <option value="MONTHLY">Bulanan</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="task-date">Tanggal Tenggat</Label>
            <Input id="task-date" type="date" {...register("dueDate")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-time">Jam (Opsional)</Label>
            <Input id="task-time" type="time" {...register("dueTime")} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="task-labels">Label (pisah koma)</Label>
            <Input
              id="task-labels"
              placeholder="laporan, kampus"
              {...register("labelsText")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-reminder">Pengingat</Label>
            <Select id="task-reminder" {...register("reminderMinutes")}>
              <option value="">Tanpa pengingat</option>
              <option value="0">Saat tenggat</option>
              <option value="10">10 menit sebelumnya</option>
              <option value="30">30 menit sebelumnya</option>
              <option value="60">1 jam sebelumnya</option>
            </Select>
          </div>
        </div>

        {task && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>
              Subtugas ({taskSubtasks.filter((s) => s.done).length}/
              {taskSubtasks.length})
            </Label>
            <div className="space-y-1.5">
              {taskSubtasks.map((sub) => (
                <div key={sub.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={sub.done}
                    onCheckedChange={() => toggleSubtask.mutate(sub)}
                    aria-label={`Subtugas ${sub.title}`}
                  />
                  <span
                    className={
                      sub.done ? "line-through text-muted-foreground flex-1" : "flex-1"
                    }
                  >
                    {sub.title}
                  </span>
                  <button
                    type="button"
                    aria-label="Hapus subtugas"
                    onClick={() => deleteSubtask.mutate(sub.id)}
                    className="text-muted-foreground hover:text-destructive p-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <Input
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Tambah subtugas..."
                className="h-9 min-h-[36px]"
              />
              <Button type="button" size="sm" variant="secondary" onClick={handleAddSubtask}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          {task ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                deleteTask.mutate(task.id, {
                  onSuccess: () => {
                    toast.success("Tugas dihapus");
                    onClose();
                  },
                });
              }}
            >
              <Trash2 className="h-4 w-4" />
              Hapus
            </Button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit">Simpan</Button>
          </div>
        </div>
      </form>
    </>
  );
}

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  defaultAreaId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Task | null;
  defaultAreaId?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <TaskFormBody
          key={task?.id ?? "new-task"}
          task={task}
          defaultAreaId={defaultAreaId}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}
