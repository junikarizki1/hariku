"use client";

import { useAppState } from "@/components/providers/app-state-provider";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuickAddInput } from "./quick-add-input";

export function QuickAddModal() {
  const { quickAddOpen, setQuickAddOpen, quickAddDefaultText } = useAppState();

  return (
    <Dialog open={quickAddOpen} onOpenChange={setQuickAddOpen}>
      <DialogHeader>
        <DialogTitle>Tambah Cepat</DialogTitle>
        <DialogDescription>
          Contoh: <code>kirim laporan besok jam 10 !p1 #kerja</code>,{" "}
          <code>n: ide konten</code>, atau <code>e: rapat senin jam 14</code>.
        </DialogDescription>
      </DialogHeader>
      <QuickAddInput
        key={`${quickAddOpen}-${quickAddDefaultText}`}
        defaultText={quickAddDefaultText}
        autoFocus
        onCreated={() => setQuickAddOpen(false)}
      />
    </Dialog>
  );
}
