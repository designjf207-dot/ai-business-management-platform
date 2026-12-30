"use client";

import { useState } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import type { ResourceName } from "@/lib/types";
import { useWorkspace, type AnyRecord } from "./workspace-context";

export function RecordActions({ resource, record, compact = false }: { resource: ResourceName; record: AnyRecord; compact?: boolean }) {
  const { openForm, remove } = useWorkspace();
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  async function confirmDelete() {
    setDeleting(true);
    try { await remove(resource, record.id); setConfirm(false); } finally { setDeleting(false); }
  }
  return <>
    <div className="flex items-center justify-end gap-1">
      <button onClick={(event) => { event.stopPropagation(); openForm(resource, record); }} className="rounded-lg p-2 text-muted transition hover:bg-[var(--success-bg)] hover:text-emerald" aria-label="تعديل"><Pencil size={compact ? 14 : 15} /></button>
      <button onClick={(event) => { event.stopPropagation(); setConfirm(true); }} className="rounded-lg p-2 text-muted transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]" aria-label="حذف"><Trash2 size={compact ? 14 : 15} /></button>
    </div>
    <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={confirmDelete} loading={deleting} title="حذف هذا السجل؟" description="سيُحذف السجل نهائياً من مساحة العمل. لا يمكن التراجع عن هذا الإجراء، وقد تبقى السجلات المرتبطة من دون مرجع." />
  </>;
}

export function MobileActionsButton({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="rounded-lg p-2 text-muted hover:bg-[var(--surface-subtle)] hover:text-ink"><MoreHorizontal size={17} /></button>;
}
