"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  LayoutGrid,
  List,
  Pin,
  Plus,
  Search,
} from "lucide-react";
import { useAreas } from "@/lib/queries/use-areas";
import {
  getNoteDisplayTitle,
  useCreateNote,
  useNotes,
  useUpdateNote,
} from "@/lib/queries/use-notes";
import { useAppState } from "@/components/providers/app-state-provider";
import {
  MarkdownPreview,
  toggleChecklistInMarkdown,
} from "@/components/notes/markdown-preview";
import { NoteEditorDialog } from "@/components/notes/note-editor-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import type { Note } from "@/types/database";

function NotesPageContent() {
  const searchParams = useSearchParams();
  const initialNoteId = searchParams.get("noteId");

  const { data: notes = [], isLoading } = useNotes();
  const { data: areas = [] } = useAreas();
  const { selectedAreaId } = useAppState();
  const createNote = useCreateNote();
  const updateNote = useUpdateNote();

  const [search, setSearch] = React.useState("");
  const [tagFilter, setTagFilter] = React.useState("all");
  const [showArchived, setShowArchived] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid");
  const [activeNoteId, setActiveNoteId] = React.useState<string | null>(initialNoteId);

  const areaMap = React.useMemo(
    () => new Map(areas.map((a) => [a.id, a])),
    [areas],
  );

  const allTags = React.useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (n.archived !== showArchived) return false;
      if (selectedAreaId !== "all" && n.area_id !== selectedAreaId) return false;
      if (tagFilter !== "all" && !n.tags.includes(tagFilter)) return false;
      if (q) {
        const titleMatch = (n.title ?? "").toLowerCase().includes(q);
        const bodyMatch = n.body.toLowerCase().includes(q);
        const tagMatch = n.tags.some((t) => t.toLowerCase().includes(q));
        if (!titleMatch && !bodyMatch && !tagMatch) return false;
      }
      return true;
    });
  }, [notes, showArchived, selectedAreaId, tagFilter, search]);

  const activeNote = React.useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId],
  );

  const handleCreateNote = () => {
    createNote.mutate(
      {
        title: null,
        body: "",
        area_id: selectedAreaId !== "all" ? selectedAreaId : null,
      },
      {
        onSuccess: (created) => {
          setActiveNoteId(created.id);
        },
      },
    );
  };

  const pinnedNotes = filteredNotes.filter((n) => n.pinned);
  const regularNotes = filteredNotes.filter((n) => !n.pinned);

  const renderNoteCard = (note: Note) => {
    const area = note.area_id ? areaMap.get(note.area_id) : undefined;
    const displayTitle = getNoteDisplayTitle(note);

    return (
      <Card
        key={note.id}
        onClick={() => setActiveNoteId(note.id)}
        className="cursor-pointer transition-all duration-150 hover:border-primary/40 flex flex-col justify-between"
      >
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-sm font-semibold line-clamp-1">
              {displayTitle}
            </CardTitle>
            {note.pinned && (
              <Pin className="h-3.5 w-3.5 shrink-0 text-primary" />
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="max-h-32 overflow-hidden text-xs text-muted-foreground">
            {note.body.trim() ? (
              <MarkdownPreview
                content={note.body.split(/\r?\n/).slice(0, 6).join("\n")}
                compact
                onToggleChecklistLine={(idx) => {
                  const nextBody = toggleChecklistInMarkdown(note.body, idx);
                  updateNote.mutate({ id: note.id, body: nextBody });
                }}
              />
            ) : (
              <p className="italic">Catatan kosong</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {area && (
              <Badge variant="secondary" className="text-[11px] gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: area.color }}
                />
                {area.name}
              </Badge>
            )}
            {note.tags.map((t) => (
              <Badge key={t} variant="outline" className="text-[11px]">
                #{t}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Catatan</h1>
          <p className="text-sm text-muted-foreground">
            Catat cepat dalam Markdown, checklist interaktif, dan tautkan ke tugas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Tabs
            value={viewMode}
            onValueChange={(v) => setViewMode(v as "grid" | "list")}
            options={[
              {
                value: "grid",
                label: "Grid",
                icon: <LayoutGrid className="h-4 w-4" />,
              },
              { value: "list", label: "Daftar", icon: <List className="h-4 w-4" /> },
            ]}
          />
          <Button onClick={handleCreateNote}>
            <Plus className="h-4 w-4" />
            Catatan Baru
          </Button>
        </div>
      </div>

      {/* Pencarian instan & filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, isi catatan, atau tag..."
            className="pl-9"
            aria-label="Pencarian instan catatan"
          />
        </div>

        {allTags.length > 0 && (
          <Select
            aria-label="Filter tag"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="w-auto min-w-[130px]"
          >
            <option value="all">Semua Tag</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </Select>
        )}

        <Button
          variant={showArchived ? "default" : "outline"}
          size="sm"
          onClick={() => setShowArchived((s) => !s)}
        >
          <Archive className="h-4 w-4" />
          {showArchived ? "Arsip" : "Lihat Arsip"}
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
      ) : filteredNotes.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <p className="text-sm font-medium">
            {showArchived ? "Belum ada catatan di arsip" : "Belum ada catatan"}
          </p>
          <p className="text-xs text-muted-foreground">
            Klik &ldquo;Catatan Baru&rdquo; atau ketik <code>n: ...</code> pada Tambah Cepat (Q).
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {pinnedNotes.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Disematkan ({pinnedNotes.length})
              </h2>
              <div
                className={
                  viewMode === "grid"
                    ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                    : "space-y-2"
                }
              >
                {pinnedNotes.map(renderNoteCard)}
              </div>
            </section>
          )}

          {regularNotes.length > 0 && (
            <section className="space-y-2">
              {pinnedNotes.length > 0 && (
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Lainnya ({regularNotes.length})
                </h2>
              )}
              <div
                className={
                  viewMode === "grid"
                    ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                    : "space-y-2"
                }
              >
                {regularNotes.map(renderNoteCard)}
              </div>
            </section>
          )}
        </div>
      )}

      <NoteEditorDialog
        open={Boolean(activeNote)}
        onOpenChange={(open) => {
          if (!open) setActiveNoteId(null);
        }}
        note={activeNote}
        allTags={allTags}
      />
    </div>
  );
}

export default function NotesPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-muted animate-pulse" />}>
      <NotesPageContent />
    </Suspense>
  );
}
