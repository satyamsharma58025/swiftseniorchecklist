import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ImpactDialog } from "@/components/ui/ImpactDialog";

describe("ImpactDialog", () => {
  it("shows the task description alongside the deletion confirmation", () => {
    const markup = renderToStaticMarkup(
      <ImpactDialog
        open
        title="Delete TASK-01?"
        description="Inspect the production line and verify the daily output."
        counts={[{ label: "Daily checklist items", count: 12 }]}
        confirmText="TASK-01"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(markup).toContain("Delete TASK-01?");
    expect(markup).toContain("Inspect the production line and verify the daily output.");
    expect(markup).toContain("12 Daily checklist items");
  });
});
