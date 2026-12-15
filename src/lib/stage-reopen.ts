/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { FirmEvent } from "./firm-data";

// Reopening a stage (audit F39): a stage marked complete by slip is reopened by its Project
// Manager until the next demand letter is raised. The record keeps both facts; every reading of
// the record (the firm and the client's projection) takes out each stage.done that a later
// stage.reopened of the same stage undoes, so the stage reads open again everywhere at once.

/** The events with every stage completion that was reopened afterwards taken out. The same array when nothing was reopened. */
export function withoutReopenedStages<E extends Pick<FirmEvent, "kind">>(events: E[]): E[] {
  if (!events.some((e) => e.kind === "stage.reopened")) return events;
  const out: E[] = [];
  for (const e of events) {
    if (e.kind === "stage.reopened") {
      const r = e as unknown as Extract<FirmEvent, { kind: "stage.reopened" }>;
      for (let i = out.length - 1; i >= 0; i--) {
        const d = out[i] as unknown as FirmEvent;
        if (d.kind === "stage.done" && d.projectId === r.projectId && d.n === r.n) {
          out.splice(i, 1);
          break;
        }
      }
    }
    out.push(e);
  }
  return out;
}
