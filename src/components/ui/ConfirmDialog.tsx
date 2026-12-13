"use client";

export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", onConfirm, onCancel }: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div role="presentation" className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4">
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-md border-[3px] border-ink bg-white p-5 neo-shadow-lg">
        <h2 className="brand-display text-2xl">{title}</h2>
        <p className="mt-3 text-sm text-ink/75">{description}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="neo-border bg-paper px-4 py-2 font-bold">Cancel</button>
          <button type="button" onClick={onConfirm} className="neo-border bg-hot-pink px-4 py-2 font-bold">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
