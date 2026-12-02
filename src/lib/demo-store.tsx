/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useMemo } from "react";
import type { ClientRequestType, Enquiry, FeeQuote, ProspectLevel } from "./bd-data";
import {
  getDemoSnapshot,
  projectionOf,
  useDemo as useCoreDemo,
  useDemoState,
  type DemoState,
  type NewEvent,
} from "./demo-core";
import { TODAY } from "./demo-data";
import type { DuplicateView } from "./desk";
import { deriveFirm, type Firm } from "./firm";
import { BLANK_DRAFT_IDS, people, type CategoryId, type DraftId, type Person, type PersonId, type ProjectId, type StaffRole } from "./firm-data";
import { emailKey, phoneKey } from "./prospects";
import { pricingIdOf, type RevisedAddOnInput } from "./pricing-data";
import { findLine, type SpecId, type SpecLineStatus } from "./spec-sheets";
import type { DrawingFlagKind, DrawingTemplatePatch } from "./drawing-data";
import { DISCIPLINES, DRAWING_STAGES, drawingStage, workIndex, type DrawingDiscipline } from "./drawing-schedule";
import { nextDrawingNumber } from "./drawings";

// The tab's demo state, its writers and the projection live in demo-core.tsx, which the
// sign-in page imports on its own. This module adds the firm's registers, which only the
// portal's screens need, the BD and architect writers that check them first, and passes
// everything else on unchanged.
export {
  DEMO_STORAGE_KEY,
  getDemoSnapshot,
  resetDemo,
  setStorageKey,
  useProjection,
  useStoreReady,
  type DemoSession,
  type DemoState,
  type FirmEvent,
  type NewEvent,
} from "./demo-core";

// Every screen reads the same firm, so it is worked out once per state.
let firmed: { state: DemoState; value: Firm } | null = null;

function firmOf(state: DemoState): Firm {
  if (firmed?.state !== state) {
    firmed = { state, value: deriveFirm(state, projectionOf(state)) };
  }
  return firmed.value;
}

/** Everything the staff screens show: registers, money, people and the record. */
export function useFirm(): Firm {
  const state = useDemoState();
  return useMemo(() => firmOf(state), [state]);
}

/** The person a staff role is being viewed as. BD is always Rohan and admin always Shalini. */
export function useViewer(role: StaffRole): Person {
  const state = useDemoState();
  const firm = useFirm();
  const id: PersonId =
    role === "bd" ? "rohan" : role === "admin" ? "shalini" : state.viewers[role];
  return firm.person(id) ?? people.find((p) => p.id === id) ?? people[0];
}

// ---- BD and architect writers (bd-data.ts events) ----

/** What the enquiry form hands over; `capture` defaults to "office", `enquiredOn` to TODAY. */
export type EnquiryInput = Omit<Enquiry, "capture" | "enquiredOn"> & Partial<Pick<Enquiry, "capture" | "enquiredOn">>;

export type RegisterResult =
  | { ok: true; id: string }
  | { ok: false; reason: "duplicate"; duplicate: DuplicateView }
  | { ok: false; reason: "missing" };

export type ConvertResult = { ok: true; draftId: DraftId } | { ok: false; reason: "not-active" | "draft-busy" };

/** The writers: each checks the firm as it stands, records one event and says what happened. Handlers only. */
function deskWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const request = (id: string) => firm().clientRequest(id);
  return {
    /** Registers an enquiry unless its phone or email is held (12 months). The admin alone reassigns a held lead. */
    registerProspect: (enquiry: EnquiryInput, by: PersonId = "rohan", advisor: PersonId = by): RegisterResult => {
      const f = firm();
      if (!enquiry.owner.trim() || (!phoneKey(enquiry.phone) && !emailKey(enquiry.email))) return { ok: false, reason: "missing" };
      const duplicate = f.findDuplicate(enquiry.phone, enquiry.email);
      if (duplicate) return { ok: false, reason: "duplicate", duplicate };
      const id = f.nextProspectId;
      record({
        kind: "prospect.registered",
        prospect: {
          id,
          advisor,
          enquiry: { capture: "office", enquiredOn: TODAY, ...enquiry, owner: enquiry.owner.trim(), email: enquiry.email.trim() },
        },
        by,
      });
      return { ok: true, id };
    },
    /** Changes enquiry fields; a new phone or email is checked against everyone else. */
    editProspect: (prospectId: string, patch: Partial<Enquiry>, by: PersonId = "rohan"): RegisterResult => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p) return { ok: false, reason: "missing" };
      if (patch.phone !== undefined || patch.email !== undefined) {
        const duplicate = f.findDuplicate(patch.phone ?? p.phone, patch.email ?? p.email, TODAY, prospectId);
        if (duplicate) return { ok: false, reason: "duplicate", duplicate };
      }
      record({ kind: "prospect.edited", prospectId, patch, by });
      return { ok: true, id: prospectId };
    },
    setProspectLevel: (prospectId: string, level: ProspectLevel, by: PersonId = "rohan", note?: string): boolean => {
      const p = firm().prospect(prospectId);
      if (!p || p.status !== "active" || p.level === level) return false;
      record({ kind: "prospect.level-set", prospectId, level, note: note?.trim() || undefined, by });
      return true;
    },
    dropProspect: (prospectId: string, reason: string, by: PersonId = "rohan"): boolean => {
      const p = firm().prospect(prospectId);
      if (!p || p.status !== "active" || !reason.trim()) return false;
      record({ kind: "prospect.dropped", prospectId, reason: reason.trim(), by });
      return true;
    },
    /** Admin only: gives a lead to another BD person. A dropped lead comes back into discussion with them. */
    reassignProspect: (prospectId: string, to: PersonId, reason: string, by: PersonId = "shalini"): boolean => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status === "converted" || f.person(by)?.role !== "admin" || p.advisor === to || f.person(to)?.role !== "bd") return false;
      record({ kind: "prospect.reassigned", prospectId, from: p.advisor, to, reason: reason.trim(), by });
      return true;
    },
    /** A dropped lead back in discussion with whoever holds it: its advisor, or the admin. */
    reopenProspect: (prospectId: string, by: PersonId = "rohan", note?: string): boolean => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status !== "dropped" || (p.advisor !== by && f.person(by)?.role !== "admin")) return false;
      record({ kind: "prospect.reopened", prospectId, note: note?.trim() || undefined, by });
      return true;
    },
    /** The prospect paid the sign-up: they move to onboarding, on the first blank draft, pre-filled from the enquiry. */
    convertProspect: (
      prospectId: string,
      signUp: { amount: number; on: string; reference: string },
      by: PersonId = "rohan",
    ): ConvertResult => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status !== "active") return { ok: false, reason: "not-active" };
      const draft = BLANK_DRAFT_IDS.map((id) => f.drafts.find((d) => d.id === id)).find(
        (d) => d && !d.opened && d.stepsDone === 0 && !d.startedAt && !d.fromProspect,
      );
      if (!draft) return { ok: false, reason: "draft-busy" };
      record({ kind: "prospect.converted", prospectId, draftId: draft.id, signUp, by });
      return { ok: true, draftId: draft.id };
    },

    /** The client asks for more advisory hours or a design change; it goes to the Project Head. */
    raiseClientRequest: (
      projectId: ProjectId,
      type: ClientRequestType,
      body: { hours?: number; title?: string; note?: string; askedBy?: string },
      by: PersonId = "meera",
    ): string => {
      const id = `req-${projectId}-e${getDemoSnapshot().events.length + 1}`;
      const hours = type === "hours" ? Math.max(0.5, body.hours ?? 1) : body.hours;
      record({
        kind: "client-request.raised",
        request: {
          id,
          projectId,
          type,
          hours,
          title: body.title?.trim() || (type === "hours" ? `${hours} more advisory hours` : "Design change"),
          note: body.note?.trim() || undefined,
          askedBy: body.askedBy,
        },
        by,
      });
      return id;
    },
    /** The Project Head approves: the fee is worked out now from the admin's rate and goes to the client. */
    approveClientRequest: (requestId: string, hours: number, by: PersonId, note?: string): FeeQuote | null => {
      const f = firm();
      const r = f.clientRequest(requestId);
      if (!r || r.status !== "with-head") return null;
      const fee = f.quoteFee(r.type, hours);
      record({ kind: "client-request.approved", projectId: r.projectId, requestId, fee, note: note?.trim() || undefined, by });
      return fee;
    },
    /** The head declines a request, or closes one whose fee the client declined. */
    declineClientRequest: (requestId: string, reason: string, by: PersonId): boolean => {
      const r = request(requestId);
      if (!r || r.escalation?.open || (r.status !== "with-head" && r.status !== "fee-declined")) return false;
      record({ kind: "client-request.declined", projectId: r.projectId, requestId, reason: reason.trim(), by });
      return true;
    },
    /** A commercial question: to the client's BD person. */
    escalateClientRequest: (requestId: string, reason: string, by: PersonId): boolean => {
      const f = firm();
      const r = f.clientRequest(requestId);
      if (!r || !r.open || r.escalation?.open) return false;
      record({ kind: "client-request.escalated", projectId: r.projectId, requestId, to: f.advisorOf(r.projectId), reason: reason.trim(), by });
      return true;
    },
    /** BD closes an escalation, waiving the fee or not. */
    settleEscalation: (requestId: string, note: string, waived: boolean, by: PersonId = "rohan"): boolean => {
      const r = request(requestId);
      if (!r?.escalation?.open) return false;
      record({ kind: "client-request.settled", projectId: r.projectId, requestId, note: note.trim(), waived, by });
      return true;
    },
    approveFee: (requestId: string, by: PersonId = "meera"): boolean => {
      const r = request(requestId);
      if (r?.fee?.state !== "with-client") return false;
      record({ kind: "fee.approved", projectId: r.projectId, requestId, by });
      return true;
    },
    declineFee: (requestId: string, reason?: string, by: PersonId = "meera"): boolean => {
      const r = request(requestId);
      if (r?.fee?.state !== "with-client") return false;
      record({ kind: "fee.declined", projectId: r.projectId, requestId, reason: reason?.trim() || undefined, by });
      return true;
    },
    /** Finance raises the invoice; returns its number. */
    billFee: (requestId: string, by: PersonId = "divya"): string | null => {
      const f = firm();
      const r = f.clientRequest(requestId);
      if (r?.fee?.state !== "approved") return null;
      const invoiceNo = f.nextFeeInvoiceNo;
      record({ kind: "fee.billed", projectId: r.projectId, requestId, invoiceNo, by });
      return invoiceNo;
    },
    /** The money is in; hours bought join the project's pool. */
    receiveFee: (requestId: string, reference: string, on: string = TODAY, by: PersonId = "divya"): boolean => {
      const r = request(requestId);
      if (r?.fee?.state !== "billed") return false;
      record({ kind: "fee.received", projectId: r.projectId, requestId, reference: reference.trim(), on, by });
      return true;
    },
    /** Admin, in Setup: the architect fee an hour (before GST) and the least hours a design change costs. */
    setFeeRule: (ratePerHour: number, minChangeHours: number, reason?: string, by: PersonId = "shalini"): boolean => {
      if (!(ratePerHour > 0) || !(minChangeHours >= 0)) return false;
      record({ kind: "fee-rule.set", ratePerHour: Math.round(ratePerHour), minChangeHours, reason: reason?.trim() || undefined, by });
      return true;
    },

    /** The client answers the NPS question (0 to 10) for the point waiting, or the one given. */
    answerNps: (projectId: ProjectId, score: number, comment?: string, milestone?: number, by: PersonId = "meera"): boolean => {
      const point = milestone ?? firm().npsAsk(projectId)?.milestone;
      if (point === undefined || !(score >= 0 && score <= 10)) return false;
      record({ kind: "nps.answered", projectId, score: Math.round(score), comment: comment?.trim() || undefined, milestone: point, by });
      return true;
    },

    /** The Project Head invites an architect onto a project; they accept with assignArchitect(..., themselves). */
    inviteArchitect: (projectId: ProjectId, personId: PersonId, by: PersonId, note?: string): boolean => {
      const team = firm().architectTeam(projectId);
      if (team.members.some((m) => m.personId === personId) || team.head === personId) return false;
      record({ kind: "project.architect-invited", projectId, personId, note: note?.trim() || undefined, by });
      return true;
    },
    assignArchitect: (projectId: ProjectId, personId: PersonId, by: PersonId): boolean => {
      const team = firm().architectTeam(projectId);
      if (team.members.some((m) => m.personId === personId && m.state === "assigned")) return false;
      record({ kind: "project.architect-assigned", projectId, personId, by });
      return true;
    },
    /** Takes an architect off a project, or withdraws (or declines) an invitation. */
    removeArchitect: (projectId: ProjectId, personId: PersonId, by: PersonId, reason?: string): boolean => {
      const team = firm().architectTeam(projectId);
      if (!team.members.some((m) => m.personId === personId)) return false;
      record({ kind: "project.architect-removed", projectId, personId, reason: reason?.trim() || undefined, by });
      return true;
    },

    /** A project's picture: a data URL from prepareThumbnail() (lib/thumbnail.ts), or null for the drawing. */
    setThumbnail: (projectId: ProjectId, dataUrl: string | null, by: PersonId) =>
      record({ kind: "project.thumbnail-set", projectId, dataUrl, by }),
  };
}

export type DeskWriters = ReturnType<typeof deskWriters>;

// ---- Spec sheet and revised pricing writers (pricing-data.ts events) ----

/** What a revised pricing save holds: the final built-up area, the add-ons and a line for the client. */
export type RevisedPricingInput = {
  area: number;
  addOns: (Omit<RevisedAddOnInput, "id"> & { id?: string })[];
  note?: string;
};

/**
 * The writers: each checks the firm as it stands, refuses anything out of order (an approval
 * before it is sent, a second send, a change after approval) and records one event. Handlers
 * and pause commits only. Revised pricing is one per project, so it is named by the project.
 */
function pricingWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const isAdmin = (by: PersonId) => firm().person(by)?.role === "admin";
  /** A client of this project: named on it, or signed in with its client email. */
  const isClientOf = (projectId: ProjectId, by: PersonId) => {
    const f = firm();
    const me = f.person(by);
    const p = f.project(projectId);
    if (me?.role !== "client" || !p) return false;
    return p.clients.includes(me.name) || p.clientEmail.trim().toLowerCase() === me.email.trim().toLowerCase();
  };
  return {
    /** Admin, in Setup: a master sheet's rate per sq ft before GST. Projects keep the rate they signed at. */
    setSpecRate: (specId: SpecId, rate: number, reason?: string, by: PersonId = "shalini"): boolean => {
      const from = firm().spec(specId).rate;
      const to = Math.round(rate);
      if (!isAdmin(by) || !(to > 0) || to === from) return false;
      record({ kind: "spec.rate-set", specId, from, to, reason: reason?.trim() || undefined, by });
      return true;
    },
    /** Admin, in Setup: a master line's words or status. */
    editSpecLine: (
      specId: SpecId,
      lineId: string,
      patch: { particular?: string; spec?: string; status?: SpecLineStatus },
      reason?: string,
      by: PersonId = "shalini",
    ): boolean => {
      const found = findLine(firm().spec(specId), lineId);
      if (!isAdmin(by) || !found) return false;
      const clean: { particular?: string; spec?: string; status?: SpecLineStatus } = {};
      if (patch.particular !== undefined && patch.particular.trim() && patch.particular.trim() !== found.line.particular)
        clean.particular = patch.particular.trim();
      if (patch.spec !== undefined && patch.spec.trim() !== found.line.spec) clean.spec = patch.spec.trim();
      if (patch.status !== undefined && patch.status !== found.line.status) clean.status = patch.status;
      if (Object.keys(clean).length === 0) return false;
      record({ kind: "spec.line-edited", specId, lineId, particular: found.line.particular, patch: clean, reason: reason?.trim() || undefined, by });
      return true;
    },
    /** Admin, in Setup: a new line at the end of a section. Returns its id. */
    addSpecLine: (
      specId: SpecId,
      sectionId: string,
      line: { particular: string; spec: string; status: SpecLineStatus },
      reason?: string,
      by: PersonId = "shalini",
    ): string | null => {
      const sheet = firm().spec(specId);
      if (!isAdmin(by) || !line.particular.trim() || !sheet.sections.some((s) => s.id === sectionId)) return null;
      const id = `added-${getDemoSnapshot().events.length + 1}`;
      record({
        kind: "spec.line-added",
        specId,
        sectionId,
        line: { id, particular: line.particular.trim(), spec: line.spec.trim(), status: line.status },
        reason: reason?.trim() || undefined,
        by,
      });
      return id;
    },
    /** Admin, in Setup: takes a line off a master sheet, with a reason. */
    removeSpecLine: (specId: SpecId, lineId: string, reason: string, by: PersonId = "shalini"): boolean => {
      const found = findLine(firm().spec(specId), lineId);
      if (!isAdmin(by) || !found || !reason.trim()) return false;
      record({ kind: "spec.line-removed", specId, lineId, particular: found.line.particular, reason: reason.trim(), by });
      return true;
    },
    /** BD, the Project Head or the admin: one line changed for this client, with a reason. */
    changeProjectSpecLine: (
      projectId: ProjectId,
      lineId: string,
      change: { spec: string; status?: SpecLineStatus },
      reason: string,
      by: PersonId,
    ): boolean => {
      const f = firm();
      const sheet = f.projectSpec(projectId);
      const line = sheet?.sections.flatMap((s) => s.lines).find((l) => l.id === lineId);
      const spec = change.spec.trim();
      if (!sheet || !line || !f.canChangeSpec(projectId, by) || !reason.trim() || !spec) return false;
      if (spec === line.spec && (change.status ?? line.status) === line.status) return false;
      // Stored whenever it differs from the sheet, so a change to the words keeps a changed status.
      const status = change.status ?? line.status;
      const standard = line.standard?.status ?? line.status;
      record({
        kind: "project-spec.line-changed",
        projectId,
        lineId,
        particular: line.particular,
        spec,
        status: status !== standard ? status : undefined,
        was: line.spec,
        reason: reason.trim(),
        by,
      });
      return true;
    },
    /** Puts a changed line back to the sheet's words. */
    resetProjectSpecLine: (projectId: ProjectId, lineId: string, reason: string, by: PersonId): boolean => {
      const f = firm();
      const line = f.projectSpec(projectId)?.changed.find((l) => l.id === lineId);
      if (!line || !f.canChangeSpec(projectId, by) || !reason.trim()) return false;
      record({ kind: "project-spec.line-reset", projectId, lineId, particular: line.standard?.particular ?? line.particular, reason: reason.trim(), by });
      return true;
    },

    /** Project Head, BD or admin: saves the draft (new, or one the client returned). Returns its id. */
    saveRevisedPricing: (projectId: ProjectId, input: RevisedPricingInput, by: PersonId): string | null => {
      const f = firm();
      const area = Math.round(input.area);
      if (!f.pricingActions(projectId, by).save || !(area > 0)) return null;
      const used = new Set<string>();
      const addOns: RevisedAddOnInput[] = [];
      for (const [i, a] of input.addOns.entries()) {
        const name = a.name.trim();
        if (!name) return null;
        if ([a.qty, a.rate, a.amount].some((x) => x !== undefined && !(x >= 0))) return null;
        let id = a.id && !used.has(a.id) ? a.id : `a${i + 1}`;
        while (used.has(id)) id = `${id}x`;
        used.add(id);
        addOns.push({ ...a, id, name });
      }
      const pricingId = pricingIdOf(projectId);
      record({ kind: "revised-pricing.saved", projectId, pricingId, area, addOns, note: input.note?.trim() || undefined, by });
      return pricingId;
    },
    /** Sends the saved draft to the client (again, after a question, with an answer in `note`). */
    sendRevisedPricing: (projectId: ProjectId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      if (!r || !f.pricingActions(projectId, by).send) return false;
      record({ kind: "revised-pricing.sent", projectId, pricingId: r.id, value: r.next.amount, note: note?.trim() || undefined, by });
      return true;
    },
    /** Takes a sent one back to change it before the client answers. */
    withdrawRevisedPricing: (projectId: ProjectId, by: PersonId, reason?: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      if (!r || !f.pricingActions(projectId, by).withdraw) return false;
      record({ kind: "revised-pricing.withdrawn", projectId, pricingId: r.id, reason: reason?.trim() || undefined, by });
      return true;
    },
    /** The client approves: it becomes the next addendum and the instalments not yet billed are re-spread. */
    approveRevisedPricing: (projectId: ProjectId, options: { note?: string; schedule?: boolean } = {}, by: PersonId = "meera"): boolean => {
      const r = firm().revisedPricingFor(projectId);
      if (r?.state !== "sent" || !isClientOf(projectId, by)) return false;
      record({
        kind: "revised-pricing.approved",
        projectId,
        pricingId: r.id,
        value: r.next.amount,
        note: options.note?.trim() || undefined,
        schedule: options.schedule || undefined,
        by,
      });
      return true;
    },
    /** The client asks a question or sends it back with a note: it goes back to staff. */
    returnRevisedPricing: (projectId: ProjectId, type: "question" | "change", note: string, by: PersonId = "meera"): boolean => {
      const r = firm().revisedPricingFor(projectId);
      if (r?.state !== "sent" || !note.trim() || !isClientOf(projectId, by)) return false;
      record({ kind: "revised-pricing.returned", projectId, pricingId: r.id, type, note: note.trim(), by });
      return true;
    },
    /** The client approves the new payment schedule, once the pricing is approved. */
    approveRevisedSchedule: (projectId: ProjectId, by: PersonId = "meera"): boolean => {
      const r = firm().revisedPricingFor(projectId);
      if (r?.scheduleState !== "waiting" || !isClientOf(projectId, by)) return false;
      record({ kind: "revised-pricing.schedule-approved", projectId, pricingId: r.id, by });
      return true;
    },
  };
}

export type PricingWriters = ReturnType<typeof pricingWriters>;

// ---- Drawing writers (drawing-data.ts events) ----

/** A drawing the admin adds to a project type's list. `before` defaults to its stage's site work. */
export type TemplateDrawingInput = {
  title: string;
  stage: number;
  discipline: DrawingDiscipline;
  when?: string;
  before?: string;
  leadDays?: number | null;
};

/**
 * The writers: each checks the firm as it stands, refuses anything out of order (a receipt
 * before an upload, a second receipt, an upload by someone who is not an architect on the
 * project, a flag while one is open, an answer from anyone but the Head Architect) and records
 * one event. Handlers and pause commits only. Each returns false or null when refused.
 */
function drawingWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const isAdmin = (by: PersonId) => firm().person(by)?.role === "admin";
  const validLead = (days: number | null) => days === null || (Number.isInteger(days) && days >= 0 && days <= 120);
  return {
    /**
     * An architect uploads the next revision in the app (rev 1, 2, ...). When the Head Architect
     * has accepted a flag on it, this is the correction (drawing.rectified). Returns the revision.
     */
    uploadDrawing: (drawingId: string, input: { file?: string; note?: string } = {}, by: PersonId): number | null => {
      const f = firm();
      const d = f.drawing(drawingId);
      if (!d || !f.canUploadDrawing(d.id, by)) return null;
      const rev = d.rev + 1;
      const file = input.file?.trim() || `${d.sheet} rev ${rev}.pdf`;
      const note = input.note?.trim() || undefined;
      if (d.correcting && d.openFlag)
        record({ kind: "drawing.rectified", projectId: d.projectId, drawingId: d.id, flagId: d.openFlag.id, rev, file, note, by });
      else record({ kind: "drawing.uploaded", projectId: d.projectId, drawingId: d.id, rev, file, note, by });
      return rev;
    },
    /** The correction for an accepted flag; refused when nothing is being corrected. Returns the revision. */
    rectifyDrawing: (drawingId: string, input: { file?: string; note?: string } = {}, by: PersonId): number | null => {
      const f = firm();
      const d = f.drawing(drawingId);
      if (!d?.correcting || !d.openFlag || !f.canUploadDrawing(d.id, by)) return null;
      const rev = d.rev + 1;
      record({
        kind: "drawing.rectified",
        projectId: d.projectId,
        drawingId: d.id,
        flagId: d.openFlag.id,
        rev,
        file: input.file?.trim() || `${d.sheet} rev ${rev}.pdf`,
        note: input.note?.trim() || undefined,
        by,
      });
      return rev;
    },
    /** The project's site engineer received the latest revision in the app. Only this opens the work it is needed for. */
    receiveDrawing: (drawingId: string, by: PersonId): boolean => {
      const f = firm();
      const d = f.drawing(drawingId);
      if (!d || !f.canReceiveDrawing(d.id, by)) return false;
      record({ kind: "drawing.received", projectId: d.projectId, drawingId: d.id, rev: d.rev, by });
      return true;
    },
    /**
     * A site engineer flags a drawing to the Head Architect: an error or a missing detail on an
     * uploaded revision, or a late drawing not uploaded yet. One open flag a drawing. Returns its id.
     */
    flagDrawing: (drawingId: string, flag: DrawingFlagKind, note: string, by: PersonId): string | null => {
      const f = firm();
      const d = f.drawing(drawingId);
      if (!d || !note.trim() || !f.canFlagDrawing(d.id, by)) return null;
      if (flag === "late" ? d.state !== "pending" : d.rev === 0) return null;
      const flagId = f.nextFlagId;
      record({ kind: "drawing.flagged", projectId: d.projectId, drawingId: d.id, flagId, flag, note: note.trim(), rev: d.rev || undefined, by });
      return flagId;
    },
    /** The Head Architect accepts a flag (the drawing's architect corrects it) or closes it as not an error, with a note. */
    answerFlag: (flagId: string, answer: "accept" | "close", note: string, by: PersonId): boolean => {
      const f = firm();
      const flag = f.drawingFlags.find((x) => x.id === flagId);
      if (!flag || !f.canAnswerFlag(flagId, by) || (answer === "close" && !note.trim())) return false;
      record({ kind: "drawing.flag-answered", projectId: flag.projectId, drawingId: flag.drawingId, flagId, answer, note: note.trim() || undefined, by });
      return true;
    },

    /** Admin, in Setup: a drawing added to a project type's list. Projects opened later get it. Returns its id. */
    addTemplateDrawing: (category: CategoryId, input: TemplateDrawingInput, reason?: string, by: PersonId = "shalini"): string | null => {
      const f = firm();
      const title = input.title.trim();
      const before = input.before ?? drawingStage(input.stage).before;
      if (!isAdmin(by) || !title || !DRAWING_STAGES.some((s) => s.no === input.stage) || !DISCIPLINES.includes(input.discipline)) return null;
      if (workIndex(before) < 0 || !validLead(input.leadDays ?? null)) return null;
      const t = f.drawingTemplate(category);
      const id = `dt-e${getDemoSnapshot().events.length + 1}`;
      record({
        kind: "drawing-template.added",
        category,
        item: {
          id,
          sno: null,
          number: nextDrawingNumber(t, getDemoSnapshot().events),
          stage: input.stage,
          title,
          when: input.when?.trim() ?? "",
          discipline: input.discipline,
          before,
          leadDays: input.leadDays ?? null,
        },
        reason: reason?.trim() || undefined,
        by,
      });
      return id;
    },
    /** Admin, in Setup: a drawing's title, stage, when to issue, discipline or the site work it opens. */
    editTemplateDrawing: (category: CategoryId, itemId: string, patch: DrawingTemplatePatch, reason?: string, by: PersonId = "shalini"): boolean => {
      const item = firm().drawingTemplate(category).items.find((i) => i.id === itemId);
      if (!isAdmin(by) || !item) return false;
      const clean: DrawingTemplatePatch = {};
      if (patch.title !== undefined && patch.title.trim() && patch.title.trim() !== item.title) clean.title = patch.title.trim();
      if (patch.when !== undefined && patch.when.trim() !== item.when) clean.when = patch.when.trim();
      if (patch.stage !== undefined && patch.stage !== item.stage) {
        if (!DRAWING_STAGES.some((s) => s.no === patch.stage)) return false;
        clean.stage = patch.stage;
        // The site work follows the stage unless the edit names its own.
        const stageWork = drawingStage(patch.stage).before;
        if (patch.before === undefined && item.before !== stageWork) clean.before = stageWork;
      }
      if (patch.discipline !== undefined && patch.discipline !== item.discipline) {
        if (!DISCIPLINES.includes(patch.discipline)) return false;
        clean.discipline = patch.discipline;
      }
      if (patch.before !== undefined && patch.before !== item.before) {
        if (workIndex(patch.before) < 0) return false;
        clean.before = patch.before;
      }
      if (Object.keys(clean).length === 0) return false;
      record({ kind: "drawing-template.edited", category, itemId, title: item.title, patch: clean, reason: reason?.trim() || undefined, by });
      return true;
    },
    /** Admin, in Setup: takes a drawing off a list, with a reason. Projects opened before keep it. */
    removeTemplateDrawing: (category: CategoryId, itemId: string, reason: string, by: PersonId = "shalini"): boolean => {
      const item = firm().drawingTemplate(category).items.find((i) => i.id === itemId);
      if (!isAdmin(by) || !item || !reason.trim()) return false;
      record({ kind: "drawing-template.removed", category, itemId, title: item.title, reason: reason.trim(), by });
      return true;
    },
    /** Admin, in Setup: moves a drawing to place `to` (from 0) on its list. */
    moveTemplateDrawing: (category: CategoryId, itemId: string, to: number, by: PersonId = "shalini"): boolean => {
      const items = firm().drawingTemplate(category).items;
      const from = items.findIndex((i) => i.id === itemId);
      const target = Math.max(0, Math.min(items.length - 1, Math.round(to)));
      if (!isAdmin(by) || from < 0 || target === from) return false;
      record({ kind: "drawing-template.moved", category, itemId, title: items[from].title, from, to: target, by });
      return true;
    },
    /** Admin, in Setup: lead days for one drawing (null puts it back on the list's), or for the whole list (`itemId` null). */
    setDrawingLeadDays: (category: CategoryId, itemId: string | null, days: number | null, by: PersonId = "shalini"): boolean => {
      const t = firm().drawingTemplate(category);
      if (!isAdmin(by) || !validLead(days)) return false;
      if (itemId === null) {
        if (days === null || days === t.leadDays) return false;
        record({ kind: "drawing-template.lead-set", category, from: t.leadDays, to: days, by });
        return true;
      }
      const item = t.items.find((i) => i.id === itemId);
      if (!item || item.leadDays === days) return false;
      record({ kind: "drawing-template.lead-set", category, itemId, title: item.title, from: item.leadDays, to: days, by });
      return true;
    },

    /**
     * The site's progress on a plan task (`taskId` is `${projectId}-${templateId}`). Refused for a
     * task not started while it waits on drawings: they must be uploaded and received here first.
     */
    updateSiteTask: (taskId: string, percent: number, opts: { stepsDone?: number; note?: string } = {}, by: PersonId): boolean => {
      const f = firm();
      const project = f.projects.find((p) => p.plan?.tasks.some((t) => t.id === taskId));
      const task = project?.plan?.tasks.find((t) => t.id === taskId);
      const value = Math.round(percent);
      if (!project || !task || !(value >= 0 && value <= 100)) return false;
      // Site work only, open (its instalment in), by the site team or the person it is given to.
      if (task.track !== "engineering" || task.state === "locked") return false;
      if (!project.team.engineers.includes(by) && task.assignee !== by && project.team.head !== by) return false;
      if (f.drawingGate(project.id, task.templateId).gated) return false;
      record({ kind: "site-task.progress", projectId: project.id, taskId, percent: value, stepsDone: opts.stepsDone, note: opts.note?.trim() || undefined, by });
      return true;
    },
    /** Whether a site task may start now: false while it waits on drawings. */
    canStartSiteTask: (projectId: ProjectId, templateId: string): boolean => !firm().drawingGate(projectId, templateId).gated,
  };
}

export type DrawingWriters = ReturnType<typeof drawingWriters>;

/** The tab's state and every writer: the client's, the staff `record`, the BD and architect ones, specs and pricing, and drawings. */
export function useDemo() {
  const core = useCoreDemo();
  return { ...core, ...deskWriters(core.record), ...pricingWriters(core.record), ...drawingWriters(core.record) };
}
