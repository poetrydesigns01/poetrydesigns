/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { DRAWING_KINDS, FLAG_WORDS, type DrawingEventKind } from "./drawing-data";
import { DEFAULT_LEAD_DAYS, dayWords, drawingStage, PLOT_BANDS, type PlotBandId } from "./drawing-schedule";
import { drawingWords } from "./drawings";
import type { CategoryId, FirmEvent, LogEntry, PersonId, ProjectId } from "./firm-data";

// The record log's line for the drawing events (drawing-data.ts). Kept apart, like
// pricing-log.ts, so projection.ts only hands over its name helpers.

type Words = Pick<LogEntry, "action"> & Partial<Pick<LogEntry, "projectId" | "reason" | "detail">>;

const CATEGORY_WORDS: Record<CategoryId, string> = {
  "city-villa": "city villas",
  farmhouse: "farmhouses",
  eco: "eco homes",
  "cement-blocks": "cement block homes",
};

function isDrawing(event: FirmEvent): event is Extract<FirmEvent, { kind: DrawingEventKind }> {
  return DRAWING_KINDS.has(event.kind);
}

/** The words of a drawing event in the record, or null for another kind. */
export function drawingLogWords(
  event: FirmEvent,
  events: FirmEvent[],
  projectName: (id: ProjectId) => string,
  name: (id: PersonId) => string,
): Words | null {
  if (!isDrawing(event)) return null;
  const sheet = (id: string) => drawingWords(id, events);
  const flagOf = (flagId: string) => events.find((e): e is Extract<FirmEvent, { kind: "drawing.flagged" }> => e.kind === "drawing.flagged" && e.flagId === flagId);
  const list = (c: CategoryId) => `the drawing list for ${CATEGORY_WORDS[c]}`;
  switch (event.kind) {
    case "drawing.uploaded":
      return { projectId: event.projectId, action: `Uploaded ${sheet(event.drawingId)}, revision ${event.rev}, for ${projectName(event.projectId)}.`, detail: event.note || undefined };
    case "drawing.received":
      return { projectId: event.projectId, action: `Accepted ${sheet(event.drawingId)}, revision ${event.rev}, for site.` };
    case "drawing.flagged":
      return {
        projectId: event.projectId,
        action: `Flagged ${sheet(event.drawingId)} back to the architect: ${FLAG_WORDS[event.flag].toLowerCase()}.`,
        detail: event.note,
      };
    case "drawing.flag-replied": {
      const flag = flagOf(event.flagId);
      return {
        projectId: event.projectId,
        action: `Replied to the flag on ${sheet(event.drawingId)}${flag ? ` from ${name(flag.by)}` : ""}.`,
        detail: event.note,
      };
    }
    case "drawing.comment":
      return {
        projectId: event.projectId,
        action:
          event.type === "chase"
            ? `Chased ${sheet(event.drawingId)}, not uploaded yet.`
            : event.type === "reply"
              ? `Replied on ${sheet(event.drawingId)}.`
              : `Asked about ${sheet(event.drawingId)}.`,
        detail: event.text || undefined,
      };
    // A marker (the asker read the reply): never in the record.
    case "drawing.seen":
      return null;
    case "drawing.flag-answered": {
      const flag = flagOf(event.flagId);
      const who = flag ? ` from ${name(flag.by)}` : "";
      return {
        projectId: event.projectId,
        action:
          event.answer === "accept"
            ? `Accepted the flag on ${sheet(event.drawingId)}${who}; asked for a corrected revision.`
            : `Closed the flag on ${sheet(event.drawingId)}${who} as not an error.`,
        // An accept's note is the instruction to the architect; a close's is the reason.
        ...(event.answer === "accept" ? { detail: event.note || undefined } : { reason: event.note || undefined }),
      };
    }
    case "drawing.rectified":
      return { projectId: event.projectId, action: `Uploaded corrected ${sheet(event.drawingId)}, revision ${event.rev}.`, detail: event.note || undefined };
    case "drawing-template.added":
      return { action: `Added ${event.item.title} to ${list(event.category)}, ${drawingStage(event.item.stage).name.toLowerCase()} stage.`, reason: event.reason || undefined };
    case "drawing-template.edited":
      return { action: `Changed ${event.title} on ${list(event.category)}.`, detail: event.patch.title ?? event.patch.when ?? undefined, reason: event.reason || undefined };
    case "drawing-template.removed":
      return { action: `Removed ${event.title} from ${list(event.category)}.`, reason: event.reason };
    case "drawing-template.moved":
      return { action: `Moved ${event.title} to place ${event.to + 1} on ${list(event.category)}.` };
    case "drawing-template.lead-set":
      return {
        action: event.itemId
          ? `Set ${event.title ?? "a drawing"} on ${list(event.category)} to ${event.to === null ? "the list's site warning" : `warn ${dayWords(event.to)} before its site work`}.`
          : `Set ${list(event.category)} to warn ${dayWords(event.to ?? DEFAULT_LEAD_DAYS)} before the site work.`,
      };
    case "drawing-template.days-set": {
      // "5 days for plots up to 2,000 sq ft, 7 days for plots of 2,001 to 3,000 sq ft".
      const plots: Record<PlotBandId, string> = {
        "up-to-2000": "plots up to 2,000 sq ft",
        "2001-3000": "plots of 2,001 to 3,000 sq ft",
        "3001-5000": "plots of 3,001 to 5,000 sq ft",
        "above-5000": "plots above 5,000 sq ft",
      };
      const set = PLOT_BANDS.filter((b) => typeof event.to[b.id] === "number").map((b) => `${dayWords(event.to[b.id] as number)} for ${plots[b.id]}`);
      return { action: `Set ${event.title} on ${list(event.category)} to ${set.join(", ") || "its days"}.`, reason: event.reason || undefined };
    }
  }
}
