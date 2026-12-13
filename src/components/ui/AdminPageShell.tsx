import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { PageHeader } from "@/components/ui/PageHeader";

export function AdminPageShell({
  eyebrow,
  title,
  description,
  accent,
  icon: Icon,
  primaryAction,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  accent: string;
  icon: LucideIcon;
  primaryAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen py-4 text-ink md:py-6">
      <div className="mx-auto max-w-6xl space-y-6 px-3 sm:px-5">
        <PageHeader>
          <header className={`border-[3px] border-ink ${accent} p-6 text-ink neo-shadow-lg`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center border-[3px] border-ink bg-white">
                  <Icon aria-hidden="true" size={24} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[0.28em]">{eyebrow}</p>
                  <h1 className="brand-display mt-2 break-words text-4xl">{title}</h1>
                  {description ? <p className="mt-2 max-w-2xl text-sm font-semibold text-ink/75">{description}</p> : null}
                </div>
              </div>
              {primaryAction}
            </div>
          </header>
        </PageHeader>
        {children}
      </div>
    </div>
  );
}
