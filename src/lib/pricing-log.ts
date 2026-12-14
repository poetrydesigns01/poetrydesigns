/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import {
  isBusinessHead,
  type DraftId,
  type FirmEvent,
  type LogEntry,
  type PersonId,
  type ProjectId,
} from "./firm-data";
import { inr } from "./format";
import {
  PRICING_KINDS,
  SEED_RACK_RATES,
  type PricingEventKind,
  type RackRateField,
  type RackRateId,
} from "./pricing-data";
import { SPEC_SHEETS } from "./spec-sheets";
import { seedRecords } from "./seed";

// The record log's line for the spec and revised pricing events (pricing-data.ts). Kept
// apart, like desk-log.ts, so projection.ts only hands over its name helpers. A revised
// pricing's figure is its Net cost; the contract stays as signed.

type Words = Pick<LogEntry, "action"> & Partial<Pick<LogEntry, "projectId" | "reason" | "detail">>;

/** The Net cost as a revised pricing line says it: ": net cost ₹63,06,000 before GST". */
const NET_COST_CLAUSE = /: net cost ₹[\d,]+ before GST/g;

/**
 * A record line without its Net cost, for those who may not see it (everyone but the admin,
 * business development and finance; lib/visibility.ts canSeeNetCost). "Approved revised
 * pricing for Sharma Villa and sent it to the client: net cost ₹63,06,000 before GST." reads
 * "Approved revised pricing for Sharma Villa and sent it to the client."
 */
export function withoutNetCost(text: string): string {
  return text.replace(NET_COST_CLAUSE, "");
}

function isPricing(event: FirmEvent): event is Extract<FirmEvent, { kind: PricingEventKind }> {
  return PRICING_KINDS.has(event.kind);
}

/** The addendum a project's revised pricing became: one after the addenda it had before the demo. */
function addendumOf(projectId: ProjectId): string {
  const before = seedRecords().projects.find((p) => p.id === projectId)?.revisions.length ?? 0;
  return `Addendum ${before + 1}`;
}

/** A draft as the record names it: its client, or Kulkarni Eco Home. */
function draftWords(id: DraftId): string {
  if (id === "kulkarni") return "Kulkarni Eco Home";
  const client = seedRecords().drafts.find((d) => d.id === id)?.step1?.clients[0];
  return client ? `${client}’s draft` : "the new draft";
}

/** "the main gate (eco)", "the compound wall's fixed sum", "windows and doors". */
function rackWords(id: RackRateId, field: RackRateField): string {
  const name = (SEED_RACK_RATES.find((r) => r.id === id)?.name ?? id).toLowerCase();
  return field === "eco" ? `the ${name} on eco sheets` : field === "fixed" ? `the ${name} fixed sum` : `the ${name} rack rate`;
}

/**
 * The tab's events that sent a revised pricing to the client, each with who the client hears it
 * from: the Business Head's approval of one an executive sent him (from her), or his own send of
 * a draft (from him). The same order pricing.ts keeps, seed first, so a send or approval it
 * ignores (anyone else's, or out of order) posts nothing to the client's thread.
 */
export function pricingSentToClient(events: FirmEvent[]): Map<string, PersonId> {
  const state = new Map<string, { at: "draft" | "submitted" | "sent" | "returned" | "approved"; from?: PersonId }>();
  const sent = new Map<string, PersonId>();
  const all: FirmEvent[] = [...(seedRecords().pricingEvents as FirmEvent[]), ...events];
  for (const e of all) {
    if (!e.kind.startsWith("revised-pricing.") && e.kind !== "estimate.approved") continue;
    const id = "pricingId" in e && typeof e.pricingId === "string" ? e.pricingId : "rp-iyer-cottage";
    const r = state.get(id);
    const open = r?.at === "draft" || r?.at === "returned";
    if (e.kind === "revised-pricing.saved") {
      if (!r || open) state.set(id, { at: "draft" });
    } else if (e.kind === "revised-pricing.submitted") {
      if (r && open && !isBusinessHead(e.by)) state.set(id, { at: "submitted", from: e.by });
    } else if (e.kind === "revised-pricing.head-approved") {
      if (r?.at === "submitted" && isBusinessHead(e.by)) {
        state.set(id, { at: "sent" });
        sent.set(e.id, r.from ?? e.by);
      }
    } else if (e.kind === "revised-pricing.head-declined") {
      if (r?.at === "submitted" && isBusinessHead(e.by)) state.set(id, { at: "draft" });
    } else if (e.kind === "revised-pricing.sent") {
      if (r && open && isBusinessHead(e.by)) {
        state.set(id, { at: "sent" });
        sent.set(e.id, e.by);
      }
    } else if (e.kind === "revised-pricing.withdrawn") {
      if (r?.at === "sent" || r?.at === "submitted") state.set(id, { at: "draft" });
    } else if (e.kind === "revised-pricing.returned") {
      if (r?.at === "sent") state.set(id, { at: "returned" });
    } else if (e.kind === "revised-pricing.approved" || e.kind === "estimate.approved") {
      if (r?.at === "sent") state.set(id, { at: "approved" });
    }
  }
  return sent;
}

/** The words of a spec, rate, rack rate or revised pricing event in the record, or null for another kind. */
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
    case "rate-approval.requested":
    case "rate-approval.approved":
    case "rate-approval.declined": {
      const of = event.draftId ? draftWords(event.draftId) : event.projectId ? projectName(event.projectId) : "a draft";
      const rate = `${inr(event.rate)} per sq ft for ${of}, under the ${inr(event.sheetRate)} sheet`;
      const projectId = event.projectId;
      if (event.kind === "rate-approval.requested") return { projectId, action: `Asked for approval of ${rate}.`, reason: event.reason };
      if (event.kind === "rate-approval.approved")
        return { projectId, action: event.own ? `Set and approved ${rate}.` : `Approved ${rate}.`, detail: event.note || undefined };
      return { projectId, action: `Declined ${rate}.`, reason: event.note };
    }
    case "rack-rate.set":
      return {
        action:
          event.to === null
            ? `Cleared ${rackWords(event.rateId, event.field)}.`
            : `Set ${rackWords(event.rateId, event.field)} to ${inr(event.to)}${event.from !== null ? `, from ${inr(event.from)}` : ""}.`,
        reason: event.reason || undefined,
      };
    case "revised-pricing.submitted":
      return {
        projectId: event.projectId,
        action: `Sent revised pricing for ${projectName(event.projectId)} for approval: net cost ${inr(event.value)} before GST.`,
        detail: event.note || undefined,
      };
    case "revised-pricing.head-approved":
      return {
        projectId: event.projectId,
        action: `Approved revised pricing for ${projectName(event.projectId)} and sent it to the client: net cost ${inr(event.value)} before GST.`,
        detail: event.note || undefined,
      };
    case "revised-pricing.head-declined":
      return { projectId: event.projectId, action: `Declined the revised pricing for ${projectName(event.projectId)}.`, reason: event.note };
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
        action: `Approved and sent revised pricing for ${projectName(event.projectId)}: net cost ${inr(event.value)} before GST.`,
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
        action: `Approved the revised pricing for ${projectName(event.projectId)}: net cost ${inr(event.value)} before GST, ${addendumOf(event.projectId)}${
          event.schedule ? ", and the new payment schedule" : ""
        }.`,
        detail: event.note || undefined,
      };
    case "revised-pricing.schedule-approved":
      return { projectId: event.projectId, action: `Approved the new payment schedule for ${projectName(event.projectId)}.` };
  }
}
