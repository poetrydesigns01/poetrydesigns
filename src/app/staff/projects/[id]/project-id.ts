/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ProjectId } from "@/lib/firm-data";
import { seedFor } from "@/lib/seed";

// Each tab page reads the project from its own address. Any id opens: a project added in this
// tab has an id the server has never seen ("p12"), so the frame (components/project/
// project-frame.tsx) reads the tab's own records and says plainly when no project has it,
// instead of a missing page.

/** The address segment as a project id, as typed. */
export function projectIdOf(segment: string): ProjectId {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** The sample's projects, for prerendering the record's pages only (never to gate a page). */
export function sampleProjectParams(): { id: ProjectId }[] {
  return seedFor("sample").projects.map((p) => ({ id: p.id }));
}
