"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  Eye,
  Pencil,
  Pin,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { extractTasks, isAIEnabled, summarizeNote } from "@/lib/ai";
import { generateId } from "@/lib/utils";
import { useAreas } from "@/lib/queries/use-areas";
import {
  useDeleteNote,
  useLinkNoteToTask,
  useNoteTaskLinks,
  useUpdateNote,
} from "@/lib/queries/use-notes";
import { useCreateTask, useTasks } from "@/lib/queries/use-tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  MarkdownPreview,
  toggleChecklistInMarkdown,
} from "./markdown-preview";
import type { Note } from "@/types/database";

function NoteEditorBody({
  note,
  allTags,
  onClose,
}: {
  note: Note;
  allTags: string[];
  onClose: () => void;
}) {
  const { data: areas = [] } = useAreas();
  const { data: tasks = [] } = useTasks();
  const { data: links = [] } = useNoteTaskLinks();
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();
  const createTask = useCreateTask();
  const linkNoteToTask = useLinkNoteToTask();

  const [title, setTitle] = React.useState(note.title ?? "");
  const [body, setBody] = React.useState(note.body);
  const [areaId, setAreaId] = React.useState<string>(note.area_id ?? "");
  const [tags, setTags] = React.useState<string[]>(note.tags);
  const [tagInput, setTagInput] = React.useState("");
  const [mode, setMode] = React.useState<"edit" | "preview">("edit");
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const isDirty =
    title !== (note.title ?? "") ||
    body !== note.body ||
    areaId !== (note.area_id ?? "") ||
    JSON.stringify(tags) !== JSON.stringify(note.tags);

  const mutateNoteRef = React.useRef(updateNote.mutate);
  React.useEffect(() => {
    mutateNoteRef.current = updateNote.mutate;
  }, [updateNote.mutate]);

  const flushIfDirty = React.useCallback(() => {
    if (!isDirty) return;
    mutateNoteRef.current({
      id: note.id,
      title: title.trim() || null,
      body,
      area_id: areaId || null,
      tags,
    });
  }, [isDirty, note.id, title, body, areaId, tags]);

  // Autosave dengan debounce 500ms (tanpa bergantung pada objek updateNote yang berubah-ubah)
  React.useEffect(() => {
    if (!isDirty) return;

    const timer = window.setTimeout(() => {
      mutateNoteRef.current({
        id: note.id,
        title: title.trim() || null,
        body,
        area_id: areaId || null,
        tags,
      });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [isDirty, title, body, areaId, tags, note.id]);

  // Pastikan perubahan terakhir tersimpan saat dialog ditutup/unmount
  const latestFlushRef = React.useRef(flushIfDirty);
  React.useEffect(() => {
    latestFlushRef.current = flushIfDirty;
  }, [flushIfDirty]);
  React.useEffect(() => {
    return () => {
      latestFlushRef.current();
    };
  }, []);

  const linkedTaskIds = new Set(
    links.filter((l) => l.note_id === note.id).map((l) => l.task_id),
  );
  const linkedTasks = tasks.filter((t) => linkedTaskIds.has(t.id));

  const tagSuggestions = allTags
    .filter(
      (t) =>
        !tags.includes(t) &&
        tagInput.trim() &&
        t.toLowerCase().includes(tagInput.trim().toLowerCase()),
    )
    .slice(0, 5);

  const addTag = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^#/, "");
    if (clean && !tags.includes(clean)) {
      setTags([...tags, clean]);
    }
    setTagInput("");
  };

  const handleConvertToTask = () => {
    const el = textareaRef.current;
    let candidate = "";
    if (el && el.selectionStart !== el.selectionEnd) {
      candidate = body.slice(el.selectionStart, el.selectionEnd).trim();
    } else if (el) {
      const beforeCursor = body.slice(0, el.selectionStart);
      const lineIdx = beforeCursor.split(/\r?\n/).length - 1;
      candidate = (body.split(/\r?\n/)[lineIdx] ?? "").trim();
    }
    if (!candidate) {
      candidate = title.trim() || body.split(/\r?\n/).find(Boolean)?.trim() || "";
    }
    candidate = candidate
      .replace(/^-\s\[[ xX]\]\s*/, "")
      .replace(/^[-*#]+\s*/, "")
      .trim();

    if (!candidate) {
      toast.error("Pilih teks atau tulis baris terlebih dahulu");
      return;
    }

    const newTaskId = generateId();
    createTask.mutate(
      {
        id: newTaskId,
        title: candidate.slice(0, 140),
        area_id: areaId || null,
      },
      {
        onSuccess: () => {
          linkNoteToTask.mutate({ note_id: note.id, task_id: newTaskId });
          toast.success(`Tugas "${candidate.slice(0, 40)}" dibuat & ditautkan`);
        },
      },
    );
  };

  const aiActive = isAIEnabled();

  return (
    <>
      <DialogHeader className="mb-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
          <DialogTitle className="text-base">Editor Catatan</DialogTitle>
          <span className="text-xs text-muted-foreground">
            {isDirty ? "Menyimpan..." : "Tersimpan otomatis"}
          </span>
        </div>
      </DialogHeader>

      <div className="space-y-3">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Judul (opsional, otomatis dari baris pertama)"
          className="font-semibold"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            value={mode}
            onValueChange={(v) => setMode(v as "edit" | "preview")}
            options={[
              { value: "edit", label: "Tulis", icon: <Pencil className="h-3.5 w-3.5" /> },
              {
                value: "preview",
                label: "Pratinjau",
                icon: <Eye className="h-3.5 w-3.5" />,
              },
            ]}
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleConvertToTask}
            title="Ubah teks terpilih atau baris aktif menjadi tugas"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            Jadikan tugas
          </Button>
        </div>

        {mode === "edit" ? (
          <Textarea
            ref={textareaRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={10}
            placeholder="Tulis catatan dalam Markdown... Gunakan `- [ ] tugas` untuk checklist."
            className="font-mono text-xs sm:text-sm leading-relaxed"
          />
        ) : (
          <div className="min-h-[220px] rounded-lg border border-border bg-background p-3">
            {body.trim() ? (
              <MarkdownPreview
                content={body}
                onToggleChecklistLine={(idx) =>
                  setBody((prev) => toggleChecklistInMarkdown(prev, idx))
                }
              />
            ) : (
              <p className="text-sm text-muted-foreground">Catatan masih kosong.</p>
            )}
          </div>
        )}

        {aiActive && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={async () => {
                const res = await summarizeNote(body);
                toast.info(res.message);
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ringkas
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={async () => {
                const res = await extractTasks(body);
                toast.info(res.message);
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ubah jadi tugas (AI)
            </Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            aria-label="Area catatan"
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
            className="h-9 min-h-[36px]"
          >
            <option value="">Tanpa Area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <div className="relative">
            <Input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTag(tagInput);
                }
              }}
              placeholder="Tambah tag (Enter)..."
              className="h-9 min-h-[36px]"
            />
            {tagSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-10 z-20 rounded-lg border border-border bg-popover p-1 shadow-md">
                {tagSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addTag(s)}
                    className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-accent cursor-pointer"
                  >
                    #{s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <Badge key={t} variant="secondary" className="gap-1">
                #{t}
                <button
                  type="button"
                  aria-label={`Hapus tag ${t}`}
                  onClick={() => setTags(tags.filter((x) => x !== t))}
                  className="hover:text-destructive cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        {linkedTasks.length > 0 && (
          <div className="rounded-lg border border-border p-2.5 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Tugas tertaut ({linkedTasks.length})
            </p>
            {linkedTasks.map((t) => (
              <div key={t.id} className="text-xs flex items-center gap-1.5">
                <CheckSquare className="h-3 w-3 text-primary" />
                <span
                  className={
                    t.status === "done" ? "line-through text-muted-foreground" : ""
                  }
                >
                  {t.title}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant={note.pinned ? "default" : "outline"}
              size="sm"
              onClick={() =>
                updateNote.mutate({ id: note.id, pinned: !note.pinned })
              }
            >
              <Pin className="h-3.5 w-3.5" />
              {note.pinned ? "Tersemat" : "Sematkan"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                updateNote.mutate(
                  { id: note.id, archived: !note.archived },
                  {
                    onSuccess: () => {
                      toast.success(
                        note.archived ? "Dikeluarkan dari arsip" : "Diarsipkan",
                      );
                      onClose();
                    },
                  },
                );
              }}
            >
              {note.archived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
              {note.archived ? "Pulihkan" : "Arsipkan"}
            </Button>
          </div>

          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              deleteNote.mutate(note.id, {
                onSuccess: () => {
                  toast.success("Catatan dihapus");
                  onClose();
                },
              });
            }}
          >
            <Trash2 className="h-4 w-4" />
            Hapus
          </Button>
        </div>
      </div>
    </>
  );
}

export function NoteEditorDialog({
  open,
  onOpenChange,
  note,
  allTags,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  note: Note | null;
  allTags: string[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && note && (
        <NoteEditorBody
          key={note.id}
          note={note}
          allTags={allTags}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}
