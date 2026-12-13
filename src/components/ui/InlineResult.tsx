export function InlineResult({ message, tone = "success" }: { message: string; tone?: "success" | "error" }) {
  return <div role="status" aria-live="polite" className={`border-[3px] border-ink px-3 py-2 text-sm font-semibold ${tone === "success" ? "bg-brand-green" : "bg-hot-pink"}`}>{message}</div>;
}
