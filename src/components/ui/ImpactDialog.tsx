"use client";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function ImpactDialog({ open, title, counts, confirmText, onConfirm, onCancel }: {
  open: boolean;
  title: string;
  counts: Array<{ label: string; count: number }>;
  confirmText: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <ConfirmDialog
      open
      title={title}
      description={`This affects ${counts.map(({ label, count }) => `${count} ${label}`).join(", ")}. Type "${confirmText}" to confirm.`}
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
