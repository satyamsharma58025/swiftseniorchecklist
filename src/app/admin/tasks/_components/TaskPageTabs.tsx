"use client";

import type { ReactNode } from "react";
import { useState } from "react";

import { Tabs } from "@/components/ui/Tabs";

export function TaskPageTabs({ initialTab, master, schedules }: { initialTab: string; master: ReactNode; schedules: ReactNode }) {
  const [active, setActive] = useState(initialTab === "schedules" ? "schedules" : "master");
  return (
    <div className="space-y-5">
      <Tabs active={active} onChange={setActive} tabs={[{ key: "master", label: "Master list" }, { key: "schedules", label: "Schedules" }]} />
      {active === "master" ? master : schedules}
    </div>
  );
}
