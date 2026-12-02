/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { projects, type FirmEvent, type LogEntry, type ProjectId } from "./firm-data";
import { inr } from "./format";
import { PRICING_KINDS, type PricingEventKind } from "./pricing-data";
import { SPEC_SHEETS } from "./spec-sheets";

// The record log's line for the spec and revised pricing events (pricing-data.ts). Kept
// apart, like desk-log.ts, so projection.ts only hands over its name helpers.

type Words = Pick<LogEntry, "action"> & Partial<Pick<LogEntry, "projectId" | "reason" | "detail">>;

function isPricing(event: FirmEvent): event is Extract<FirmEvent, { kind: PricingEventKind }> {
  return PRICING_KINDS.has(event.kind);
}

/** The addendum a project's revised pricing became: one after the addenda it had before the demo. */
function addendumOf(projectId: ProjectId): string {
  const before = projects.find((p) => p.id === projectId)?.revisions.length ?? 0;
  return `Addendum ${before + 1}`;
}

/** The words of a spec or revised pricing event in the record, or null for another kind. */
export function pricingLogWords(event: FirmEvent, projectName: (id: ProjectId) => string): Words | null {
  if (!isPricing(event)) return null;
  const code = (id: keyof typeof SPEC_SHEETS) => SPEC_SHEETS[id].code;
  switch (event.kind) {
    case "spec.rate-set":
      return { action: `Set the ${code(event.specId)} rate to ${inr(event.to)} per sq ft, from ${inr(event.from)}.`, reason: event.reason || undefined };
    case "spec.line-edited":
      return {
        action: `Changed ${event.particular} on ${code(event.specId)}.`,
        detail: event.patch.spec ?? event.patch.particular ?? undefined,
        reason: event.reason || undefined,
      };
    case "spec.line-added":
      return { action: `Added ${event.line.particular} to ${code(event.specId)}.`, detail: event.line.spec || undefined, reason: event.reason || undefined };
    case "spec.line-removed":
      return { action: `Removed ${event.particular} from ${code(event.specId)}.`, reason: event.reason };
    case "project-spec.line-changed":
      return {
        projectId: event.projectId,
        action: `Changed ${event.particular} for ${projectName(event.projectId)}: ${event.spec}.`,
        detail: event.was ? `Was ${event.was}` : undefined,
        reason: event.reason,
      };
    case "project-spec.line-reset":
      return { projectId: event.projectId, action: `Put ${event.particular} back to the sheet for ${projectName(event.projectId)}.`, reason: event.reason };
    case "revised-pricing.saved":
      return {
        projectId: event.projectId,
        action: `Saved revised pricing for ${projectName(event.projectId)}: ${event.area.toLocaleString("en-IN")} sq ft${
          event.addOns.length > 0 ? `, ${event.addOns.length} add-on${event.addOns.length === 1 ? "" : "s"}` : ""
        }.`,
      };
    case "revised-pricing.sent":
      return {
        projectId: event.projectId,
        action: `Sent revised pricing for ${projectName(event.projectId)}, ${inr(event.value)} before GST.`,
        detail: event.note || undefined,
      };
    case "revised-pricing.withdrawn":
      return { projectId: event.projectId, action: `Took back the revised pricing for ${projectName(event.projectId)}.`, reason: event.reason || undefined };
    case "revised-pricing.returned":
      return {
        projectId: event.projectId,
        action:
          event.type === "question"
            ? `Asked about the revised pricing for ${projectName(event.projectId)}.`
            : `Sent back the revised pricing for ${projectName(event.projectId)}.`,
        detail: event.note,
      };
    case "revised-pricing.approved":
      return {
        projectId: event.projectId,
        action: `Approved the revised pricing for ${projectName(event.projectId)}, ${addendumOf(event.projectId)}${
          event.schedule ? ", and the new payment schedule" : ""
        }.`,
        detail: event.note || undefined,
      };
    case "revised-pricing.schedule-approved":
      return { projectId: event.projectId, action: `Approved the new payment schedule for ${projectName(event.projectId)}.` };
  }
}
