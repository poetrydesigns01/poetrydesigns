/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { Panel } from "@/components/admin/glass-kit";
import { useStaffRole } from "@/components/register/staff-shell";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { withProjectCodes } from "@/lib/project-label";
import { LogRows } from "./log-rows";

// This project's entries in the record, newest first. Nothing here can be edited or
// deleted, by anyone. Business development reads project codes in place of names
// (Poetry, 4 Dec); the record itself keeps the words as written.

export function ProjectLog({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const role = useStaffRole();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const coded = (text: string | undefined) => (text ? withProjectCodes(text, firm.projects, role) : text);
  const entries = firm.log
    .filter((entry) => entry.projectId === projectId)
    .map((entry) => ({ ...entry, action: coded(entry.action) ?? entry.action, detail: coded(entry.detail), reason: coded(entry.reason) }));
  return (
    <Panel
      title="Record"
      strong
      aside={
        <span className="glass-chip chip-locked">
          Read only · {entries.length}
        </span>
      }
    >
      <LogRows entries={entries} showProject={false} empty="Nothing recorded yet." />
    </Panel>
  );
}
