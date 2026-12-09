/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { FirmEvent, LogEntry, ProjectId } from "./firm-data";
import { SITE_KINDS, type SiteEventKind } from "./site-data";
import { milestoneStage } from "./workflow-template";

// The record log's line for the site events (site-data.ts). Kept apart, like drawing-log.ts,
// so projection.ts only hands over its name helper.

type Words = Pick<LogEntry, "action"> & Partial<Pick<LogEntry, "projectId" | "reason" | "detail">>;

function isSite(event: FirmEvent): event is Extract<FirmEvent, { kind: SiteEventKind }> {
  return SITE_KINDS.has(event.kind);
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The words of a site event in the record, or null for another kind. */
export function siteLogWords(event: FirmEvent, projectName: (id: ProjectId) => string): Words | null {
  if (!isSite(event)) return null;
  switch (event.kind) {
    case "progress.posted": {
      const photos = event.photos.length + (event.images?.length ?? 0);
      const videos = event.videos?.length ?? 0;
      const work = milestoneStage(event.stage)?.short;
      return {
        projectId: event.projectId,
        action: `Posted the week's photos for ${projectName(event.projectId)}: stage ${event.stage}${work ? `, ${work.charAt(0).toLowerCase()}${work.slice(1)}` : ""}, ${
          event.percent
        }% done, ${count(photos, "photo", "photos")}${videos > 0 ? ` and ${count(videos, "video", "videos")}` : ""}.`,
        detail: event.remarks || undefined,
      };
    }
  }
}
