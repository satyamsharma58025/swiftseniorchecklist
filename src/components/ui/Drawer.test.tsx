import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Drawer } from "@/components/ui/Drawer";

describe("Drawer", () => {
  it("uses responsive wide sizing without changing the default drawer width", () => {
    const wideMarkup = renderToStaticMarkup(
      <Drawer open size="wide" title="Checklist" onClose={vi.fn()}>
        <p>Tasks</p>
      </Drawer>,
    );
    const defaultMarkup = renderToStaticMarkup(
      <Drawer open title="Edit employee" onClose={vi.fn()}>
        <p>Employee</p>
      </Drawer>,
    );

    expect(wideMarkup).toContain("sm:w-[85vw] sm:max-w-3xl lg:w-1/2 2xl:w-[48vw] 2xl:max-w-none");
    expect(defaultMarkup).toContain("w-full max-w-xl");
    expect(defaultMarkup).not.toContain("2xl:w-2/5");
  });
});
