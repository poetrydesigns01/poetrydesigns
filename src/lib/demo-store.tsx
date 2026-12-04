/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useMemo } from "react";
import type { ClientRequestType, Enquiry, FeeQuote, ProspectLevel } from "./bd-data";
import {
  bdViewerOf,
  getDemoSnapshot,
  projectionOf,
  useDemo as useCoreDemo,
  useDemoState,
  type DemoSession,
  type DemoState,
  type NewEvent,
} from "./demo-core";
import { accountForId } from "./demo-accounts";
import { TODAY } from "./demo-data";
import type { DuplicateView } from "./desk";
import { addOnAmount } from "./estimate";
import { deriveFirm, projectOfDraft, type Firm } from "./firm";
import {
  BLANK_DRAFT_IDS,
  BUSINESS_HEAD,
  isBusinessExecutive,
  isJuniorArchitect,
  people,
  type CategoryId,
  type ChatImage,
  type DraftId,
  type Person,
  type PersonId,
  type PhotoKind,
  type Post,
  type ProjectId,
  type StaffRole,
} from "./firm-data";
import { emailKey, phoneKey } from "./prospects";
import { pricingIdOf, rackRateFields, type RackRateField, type RackRateId, type RevisedAddOnInput } from "./pricing-data";
import { findLine, type SpecId, type SpecLineStatus } from "./spec-sheets";
import type { DrawingFlagKind, DrawingTemplatePatch } from "./drawing-data";
import {
  DISCIPLINES,
  DRAWING_STAGES,
  drawingStage,
  fullBandDays,
  PLOT_BAND_IDS,
  validTimelineDays,
  workIndex,
  type BandDays,
  type DrawingDiscipline,
} from "./drawing-schedule";
import { nextDrawingNumber } from "./drawings";
import { stampNow } from "./clock";
import { CHAT_IMAGES_PER_POST, chatImagesFit, chatRecordFits, validChatImage } from "./chat-images";
import { isStageKey, type StageKey } from "./stage-requests";

// The tab's demo state, its writers and the projection live in demo-core.tsx, which the
// sign-in page imports on its own. This module adds the firm's registers, which only the
// portal's screens need, the BD and architect writers that check them first, and passes
// everything else on unchanged.
export {
  bdViewerOf,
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

/** The person this tab signed in as (the session's account), or null. Viewing as someone else never changes it. */
export function sessionPersonOf(session: DemoSession | null): PersonId | null {
  return session ? (accountForId(session.id)?.person ?? null) : null;
}

/**
 * Whether this tab may view business development as `person`. A business executive signed in
 * never views it as anyone else, so she cannot answer as the Business Head; anyone else may
 * (the demo's switch, "See it as" and the guide).
 */
export function mayViewBdAs(session: DemoSession | null, person: PersonId): boolean {
  const me = sessionPersonOf(session);
  return !me || me === person || !isBusinessExecutive(people.find((p) => p.id === me));
}

/**
 * Whether this tab may view the architect area as `person`. A junior architect signed in never
 * views it as anyone else, so she never sees a senior's screens or architect scores; anyone
 * else may (the demo's switch, "See it as" and the guide). `list` is the live people (the
 * admin may change who is senior); the seed's when not given.
 */
export function mayViewArchitectAs(session: DemoSession | null, person: PersonId, list: Person[] = people): boolean {
  const me = sessionPersonOf(session);
  return !me || me === person || !isJuniorArchitect(list.find((p) => p.id === me));
}

/** Whether this tab may view a staff role as `person`: the business executive and junior architect guards above. */
export function mayViewAs(session: DemoSession | null, role: StaffRole, person: PersonId, list: Person[] = people): boolean {
  if (role === "bd") return mayViewBdAs(session, person);
  if (role === "architect") return mayViewArchitectAs(session, person, list);
  return true;
}

/**
 * The person a staff role is viewed as in this tab: whoever was chosen for the role, unless the
 * person signed in may not view it as them (a business executive or a junior architect is then
 * always herself). Admin is always Shalini.
 */
export function staffViewerOf(role: StaffRole, viewers: DemoState["viewers"], session: DemoSession | null, list: Person[] = people): PersonId {
  if (role === "admin") return "shalini";
  const chosen: PersonId = role === "bd" ? bdViewerOf(viewers) : viewers[role];
  return mayViewAs(session, role, chosen, list) ? chosen : (sessionPersonOf(session) ?? chosen);
}

/**
 * The person a staff role is being viewed as. BD is Rohan (the Business Head) or Kavya (a
 * business executive), whoever signed in or was chosen; architects Vikram or Ananya, and
 * always Ananya when she is the one signed in; admin is always Shalini.
 */
export function useViewer(role: StaffRole): Person {
  const state = useDemoState();
  const firm = useFirm();
  const id = staffViewerOf(role, state.viewers, state.session, firm.people);
  return firm.person(id) ?? people.find((p) => p.id === id) ?? people[0];
}

/**
 * Whether this tab may see architect scores as `viewer` (the person the screen is viewed as):
 * the viewer must be a senior architect or the admin, and so must whoever signed in. A junior
 * architect signed in sees none, even on a page viewed as the admin.
 */
export function tabSeesArchitectScores(firm: Firm, session: DemoSession | null, viewer: PersonId): boolean {
  const me = sessionPersonOf(session);
  return firm.seesArchitectScores(viewer) && (!me || firm.seesArchitectScores(me));
}

/** tabSeesArchitectScores for this tab: pass the person the screen is viewed as. */
export function useSeesArchitectScores(viewer: PersonId): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return tabSeesArchitectScores(firm, state.session, viewer);
}

// ---- BD and architect writers (bd-data.ts events) ----

/** What the enquiry form hands over; `capture` defaults to "office", `enquiredOn` to TODAY. */
export type EnquiryInput = Omit<Enquiry, "capture" | "enquiredOn"> & Partial<Pick<Enquiry, "capture" | "enquiredOn">>;

export type RegisterResult =
  | { ok: true; id: string }
  | { ok: false; reason: "duplicate"; duplicate: DuplicateView }
  | { ok: false; reason: "missing" };

export type ConvertResult = { ok: true; draftId: DraftId } | { ok: false; reason: "not-active" | "draft-busy" };

/**
 * A business executive's tab answering as the Business Head: refused by every writer that only
 * he may use, whatever screen asked (the screens already keep her from viewing as him).
 */
function headFromExecutiveTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  return !!me && me !== by && f.isBusinessHead(by) && isBusinessExecutive(f.person(me));
}

/**
 * The admin, from a tab signed in as the admin (or the guide, with no session). Any staff login
 * can open Setup, but only the admin's may change what it holds: the sheet and rack rates that
 * the Business Head's below-sheet and off-rack checks are measured against, and the drawing lists.
 */
function adminTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  return f.person(by)?.role === "admin" && (!me || f.person(me)?.role === "admin");
}

/**
 * The project's client, from a client's tab (or the guide, with no session): only clients raise
 * requests. A staff login is refused even when it names the client, so no staff screen can
 * raise one for her.
 */
function clientTab(f: Firm, projectId: ProjectId, by: PersonId): boolean {
  const session = getDemoSnapshot().session;
  if (!f.isClientOf(projectId, by)) return false;
  if (!session) return true;
  const me = sessionPersonOf(session);
  return session.role === "client" && !!me && f.isClientOf(projectId, me);
}

/** What a client asks for inside a stage: more advisory hours, or a change (the default). */
export type StageRequestInput = {
  type?: ClientRequestType;
  /** Hours asked for (type hours), in halves; at least half an hour. */
  hours?: number;
  /** A few words: "Skylight over the staircase". Required for a change; hours requests default to "5 more advisory hours". */
  title?: string;
  /** Details, optional. */
  note?: string;
};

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

    // ---- Onboarding drafts and a rate below the spec sheet ----

    /**
     * Saves one step of a draft (BD or the admin). The agreement (step 3) is refused while the
     * rate is below its spec sheet and not approved. A step 2 saved by the Business Head with a
     * rate below the sheet records his approval of it as well (his own rate): when the draft is
     * his, or when this save set the spec or the rate. Saving an executive's draft for another
     * field leaves her rate to his Approve or Decline.
     */
    saveDraftStep: (draftId: DraftId, step: 1 | 2 | 3 | 4, data: Record<string, unknown>, by: PersonId): boolean => {
      const f = firm();
      const d = f.drafts.find((x) => x.id === draftId);
      const role = f.person(by)?.role;
      if (!d || d.opened || (role !== "bd" && role !== "admin") || headFromExecutiveTab(f, by)) return false;
      if (step === 3 && d.rateApproval?.blocked) return false;
      const setsRate = step === 2 && (d.step2?.specId !== data.specId || d.step2?.rate !== data.rate);
      record({ kind: "draft.saved", draftId, step, data, by });
      if (step === 2 && f.isBusinessHead(by) && (d.by === BUSINESS_HEAD || setsRate)) {
        const v = firm().rateApprovalForDraft(draftId);
        if (v && v.below > 0 && v.state !== "approved" && v.specId && v.sheetRate !== null)
          record({
            kind: "rate-approval.approved",
            draftId,
            projectId: projectOfDraft(draftId) ?? undefined,
            specId: v.specId,
            rate: v.rate,
            sheetRate: v.sheetRate,
            own: true,
            by,
          });
      }
      return true;
    },
    /** Opens the workspace and invites the client: every step saved and the rate approved when below the sheet. Returns the project. */
    openWorkspace: (draftId: DraftId, by: PersonId): ProjectId | null => {
      const f = firm();
      const d = f.drafts.find((x) => x.id === draftId);
      const projectId = projectOfDraft(draftId);
      const role = f.person(by)?.role;
      if (!d || d.opened || !projectId || d.nextStep !== null || d.rateApproval?.blocked) return null;
      if (role !== "bd" && role !== "admin") return null;
      record({ kind: "workspace.opened", draftId, projectId, by });
      return projectId;
    },
    /** A business executive asks the Business Head to approve the draft's rate below the sheet, with a short reason. */
    requestRateApproval: (draftId: DraftId, reason: string, by: PersonId): boolean => {
      const f = firm();
      const v = f.rateApprovalForDraft(draftId);
      if (!v?.specId || v.sheetRate === null || !reason.trim() || !f.rateActions(draftId, by).request) return false;
      record({
        kind: "rate-approval.requested",
        draftId,
        projectId: projectOfDraft(draftId) ?? undefined,
        specId: v.specId,
        rate: v.rate,
        sheetRate: v.sheetRate,
        reason: reason.trim(),
        by,
      });
      return true;
    },
    /** The Business Head approves the draft's rate (asked or not), with an optional note. */
    approveRate: (draftId: DraftId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const v = f.rateApprovalForDraft(draftId);
      if (!v?.specId || v.sheetRate === null || !f.rateActions(draftId, by).approve || headFromExecutiveTab(f, by)) return false;
      record({
        kind: "rate-approval.approved",
        draftId,
        projectId: projectOfDraft(draftId) ?? undefined,
        specId: v.specId,
        rate: v.rate,
        sheetRate: v.sheetRate,
        note: note?.trim() || undefined,
        by,
      });
      return true;
    },
    /** The Business Head declines the rate asked for, with a note: the executive changes it or asks again. */
    declineRate: (draftId: DraftId, by: PersonId, note: string): boolean => {
      const f = firm();
      const v = f.rateApprovalForDraft(draftId);
      if (!v?.specId || v.sheetRate === null || !note.trim() || !f.rateActions(draftId, by).decline || headFromExecutiveTab(f, by))
        return false;
      record({
        kind: "rate-approval.declined",
        draftId,
        projectId: projectOfDraft(draftId) ?? undefined,
        specId: v.specId,
        rate: v.rate,
        sheetRate: v.sheetRate,
        note: note.trim(),
        by,
      });
      return true;
    },

    /**
     * The client asks for a change (or more advisory hours) inside a stage; it goes to the
     * Project Head. Only the project's client, from a client's tab, on a stage not finished; one
     * hours request open at a time; a change needs a few words. Returns the request's id, or
     * null when refused.
     */
    raiseChangeRequest: (projectId: ProjectId, stage: StageKey, input: StageRequestInput, by: PersonId = "meera"): string | null => {
      const f = firm();
      const type: ClientRequestType = input.type ?? "design-change";
      if (!isStageKey(stage) || !clientTab(f, projectId, by) || !f.canRaiseRequest(projectId, by, stage)) return null;
      const title = input.title?.trim() ?? "";
      let hours: number | undefined;
      if (type === "hours") {
        hours = Math.round((input.hours ?? 0) * 2) / 2;
        if (!(hours >= 0.5) || hours > 100) return null;
        if (f.requestsFor(projectId).some((r) => r.type === "hours" && r.open)) return null;
      } else if (title.length < 2) return null;
      const id = `req-${projectId}-e${getDemoSnapshot().events.length + 1}`;
      record({
        kind: "client-request.raised",
        request: {
          id,
          projectId,
          stage,
          type,
          hours,
          title: (title || `${hours} more advisory hours`).slice(0, 120),
          note: input.note?.trim().slice(0, 600) || undefined,
        },
        by,
      });
      return id;
    },
    /**
     * Older client screens (Your hours, Changes): the same as raiseChangeRequest, inside the
     * stage the client names or the stage in hand. `askedBy` is no longer taken: staff never log
     * a request for a client. Returns the id, or null when refused.
     */
    raiseClientRequest: (
      projectId: ProjectId,
      type: ClientRequestType,
      body: { hours?: number; title?: string; note?: string; stage?: StageKey },
      by: PersonId = "meera",
    ): string | null => {
      const f = firm();
      const stage = body.stage ?? f.requestStageNow(projectId);
      if (!isStageKey(stage) || !clientTab(f, projectId, by) || !f.canRaiseRequest(projectId, by, stage)) return null;
      const hours = type === "hours" ? Math.max(0.5, Math.round((body.hours ?? 1) * 2) / 2) : undefined;
      if (type === "hours" && f.requestsFor(projectId).some((r) => r.type === "hours" && r.open)) return null;
      const title = body.title?.trim() || (type === "hours" ? `${hours} more advisory hours` : "");
      if (title.length < 2) return null;
      const id = `req-${projectId}-e${getDemoSnapshot().events.length + 1}`;
      record({
        kind: "client-request.raised",
        request: { id, projectId, stage, type, hours, title: title.slice(0, 120), note: body.note?.trim().slice(0, 600) || undefined },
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
  const isAdmin = (by: PersonId) => adminTab(firm(), by);
  /** A client of this project: named on it, or signed in with its client email. */
  const isClientOf = (projectId: ProjectId, by: PersonId) => {
    const f = firm();
    const me = f.person(by);
    const p = f.project(projectId);
    if (me?.role !== "client" || !p) return false;
    return p.clients.includes(me.name) || p.clientEmail.trim().toLowerCase() === me.email.trim().toLowerCase();
  };
  /** An item at nil would reach the client as "₹0": a revised pricing moves on only with every item priced. */
  const unpriced = (r: { addOns: { amount: number }[] }) => r.addOns.some((a) => !(a.amount > 0));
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

    /** Admin, in Setup: one figure of a rack rate (Poetry's add-on rates), or null to clear it. */
    setRackRate: (rateId: RackRateId, field: RackRateField, value: number | null, reason?: string, by: PersonId = "shalini"): boolean => {
      const rate = firm().rackRate(rateId);
      if (!isAdmin(by) || rate.id !== rateId || !rackRateFields(rateId).includes(field)) return false;
      const to = value === null ? null : Math.round(value);
      if (to !== null && !(to > 0)) return false;
      const from = rate[field] ?? null;
      if (from === to) return false;
      record({ kind: "rack-rate.set", rateId, field, from, to, reason: reason?.trim() || undefined, by });
      return true;
    },

    /** Business development (an executive or the Business Head): saves the draft (new, declined, or one the client returned). Returns its id. */
    saveRevisedPricing: (projectId: ProjectId, input: RevisedPricingInput, by: PersonId): string | null => {
      const f = firm();
      const area = Math.round(input.area);
      if (!f.pricingActions(projectId, by).save || !(area > 0)) return null;
      const perimeter = f.project(projectId)?.plotPerimeter ?? 0;
      const used = new Set<string>();
      const addOns: RevisedAddOnInput[] = [];
      for (const [i, a] of input.addOns.entries()) {
        const name = a.name.trim();
        if (!name) return null;
        if ([a.qty, a.rate, a.amount, a.fixed].some((x) => x !== undefined && !(x >= 0))) return null;
        // Every item priced above nil; a compound wall with its rate per ft and its fixed sum.
        if (a.preset === "compound-wall" && !((a.rate ?? 0) > 0 && (a.fixed ?? 0) > 0)) return null;
        if (!(addOnAmount({ ...a, id: a.id ?? "" }, perimeter) > 0)) return null;
        let id = a.id && !used.has(a.id) ? a.id : `a${i + 1}`;
        while (used.has(id)) id = `${id}x`;
        used.add(id);
        addOns.push({ ...a, id, name });
      }
      const pricingId = pricingIdOf(projectId);
      record({ kind: "revised-pricing.saved", projectId, pricingId, area, addOns, note: input.note?.trim() || undefined, by });
      return pricingId;
    },
    /** A business executive sends the saved draft to the Business Head; `note` goes to the client with it once approved. */
    submitRevisedPricing: (projectId: ProjectId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      if (!r || !f.pricingActions(projectId, by).submit || unpriced(r)) return false;
      record({ kind: "revised-pricing.submitted", projectId, pricingId: r.id, value: r.next.amount, note: note?.trim() || undefined, by });
      return true;
    },
    /**
     * Moves the saved draft on (again, after a question, with an answer in `note`): the Business
     * Head sends his own straight to the client (recorded as approved by him); an executive's goes
     * to the Business Head for approval (submitRevisedPricing).
     */
    sendRevisedPricing: (projectId: ProjectId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      const actions = f.pricingActions(projectId, by);
      if (!r || !actions.send || unpriced(r)) return false;
      if (actions.forward === "head") {
        record({ kind: "revised-pricing.submitted", projectId, pricingId: r.id, value: r.next.amount, note: note?.trim() || undefined, by });
        return true;
      }
      if (headFromExecutiveTab(f, by)) return false;
      record({ kind: "revised-pricing.sent", projectId, pricingId: r.id, value: r.next.amount, note: note?.trim() || undefined, by });
      return true;
    },
    /** The Business Head approves a submitted one: it goes to the client now, with the executive's line. `note` stays with staff. */
    headApproveRevisedPricing: (projectId: ProjectId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      if (!r || !f.pricingActions(projectId, by).approve || unpriced(r) || headFromExecutiveTab(f, by)) return false;
      record({
        kind: "revised-pricing.head-approved",
        projectId,
        pricingId: r.id,
        value: r.next.amount,
        note: note?.trim() || undefined,
        clientNote: r.submitNote,
        by,
      });
      return true;
    },
    /** The Business Head declines a submitted one with a note: back to draft for the executive to rework. */
    headDeclineRevisedPricing: (projectId: ProjectId, by: PersonId, note: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      if (!r || !note.trim() || !f.pricingActions(projectId, by).decline || headFromExecutiveTab(f, by)) return false;
      record({ kind: "revised-pricing.head-declined", projectId, pricingId: r.id, note: note.trim(), by });
      return true;
    },
    /** Takes one back to change it, from the Business Head or the client, before either answers. */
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

// ---- Portal writers: the project's chat (firm-data.ts post.added) ----

/** What a chat post holds: words, drawn site photos, and photos from the device (made small with prepareChatImage). */
export type ChatPostInput = {
  text?: string;
  /** The drawn site photos (the site's sample kinds). */
  photos?: PhotoKind[];
  /** Photos from the device, kept with the post so both sides see them (chat-images.ts). */
  images?: ChatImage[];
  /** Older posts kept a picked photo by its file name only; still accepted. */
  files?: string[];
  storey?: Post["storey"];
};

export type ChatPostResult =
  | { ok: true; id: string }
  | { ok: false; reason: "empty" | "not-on-project" | "too-many" | "bad-image" | "full" };

/** The words for a refused post, for the composer. */
export const CHAT_POST_ERROR_WORDS: Record<Exclude<ChatPostResult, { ok: true }>["reason"], string> = {
  empty: "Write a message or add a photo",
  "not-on-project": "Not your project",
  "too-many": `Up to ${CHAT_IMAGES_PER_POST} photos at a time`,
  "bad-image": "Could not use that photo",
  full: "No room for more photos in this demo",
};

/**
 * The project's chat, shared by the team and the client. Each writer checks and records one
 * event. Handlers only.
 */
function portalWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  return {
    /**
     * Posts in a project's chat, as anyone on the staff or the project's client: words, drawn
     * site photos and up to CHAT_IMAGES_PER_POST photos from the device. Refused when empty,
     * from a client of another project, with a photo that is not a small image, or when the tab
     * has no room left for photos (sessionStorage). Returns the post's id.
     */
    addChatPost: (projectId: ProjectId, input: ChatPostInput, by: PersonId): ChatPostResult => {
      const f = firm();
      const me = f.person(by);
      const text = input.text?.trim() ?? "";
      const photos = input.photos ?? [];
      const images = input.images ?? [];
      const files = (input.files ?? []).map((name) => name.trim()).filter(Boolean);
      if (!f.project(projectId) || !me || (me.role === "client" && !f.isClientOf(projectId, by))) return { ok: false, reason: "not-on-project" };
      if (!text && photos.length === 0 && images.length === 0 && files.length === 0) return { ok: false, reason: "empty" };
      if (images.length > CHAT_IMAGES_PER_POST) return { ok: false, reason: "too-many" };
      if (!images.every(validChatImage)) return { ok: false, reason: "bad-image" };
      const snapshot = getDemoSnapshot();
      const events = snapshot.events;
      // Photos are the record's one big item: refuse them before the tab's storage fills.
      if (!chatImagesFit(events, images)) return { ok: false, reason: "full" };
      if (images.length > 0 && !chatRecordFits(JSON.stringify(snapshot).length, images)) return { ok: false, reason: "full" };
      // Counted at the moment of recording, so two posts never share an id.
      const id = `p-live-${events.filter((e) => e.kind === "post.added").length + 1}`;
      record({
        kind: "post.added",
        post: {
          id,
          projectId,
          by,
          at: stampNow(),
          text,
          photos,
          ...(files.length > 0 ? { files } : {}),
          ...(images.length > 0 ? { images: images.map(({ name, src, width, height }) => ({ name, src, width, height })) } : {}),
          storey: input.storey ?? null,
          kind: "post",
        },
        by,
      });
      return { ok: true, id };
    },
  };
}

export type PortalWriters = ReturnType<typeof portalWriters>;

// ---- Drawing writers (drawing-data.ts events) ----

/** A drawing the admin adds to a project type's list. `before` defaults to its stage's site work. */
export type TemplateDrawingInput = {
  title: string;
  stage: number;
  discipline: DrawingDiscipline;
  when?: string;
  before?: string;
  /** Its own site warning days; null or missing for the list's. */
  leadDays?: number | null;
  /** Its timeline days by plot-size band; bands left out take the discipline's starting days. */
  days?: Partial<BandDays>;
};

/**
 * The writers: each checks the firm as it stands, refuses anything out of order (a receipt
 * before an upload, a second receipt, an upload by someone who is not an architect on the
 * project, a flag while one is open, an answer from anyone but the Head Architect) and records
 * one event. Handlers and pause commits only. Each returns false or null when refused.
 */
function drawingWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const isAdmin = (by: PersonId) => adminTab(firm(), by);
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
      if (input.days && Object.values(input.days).some((d) => d !== undefined && !validTimelineDays(d))) return null;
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
          days: fullBandDays(input.days, input.discipline),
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
    /**
     * Admin, in Setup: a drawing's timeline days for one or more plot-size bands
     * (`{ "2001-3000": 6 }`). Whole days, 1 to 120. Records only the bands that change; false
     * when nothing does or a figure is out of range. Projects opened later take the new days.
     */
    setDrawingDays: (category: CategoryId, itemId: string, days: Partial<BandDays>, reason?: string, by: PersonId = "shalini"): boolean => {
      const item = firm().drawingTemplate(category).items.find((i) => i.id === itemId);
      if (!isAdmin(by) || !item) return false;
      const from: Partial<BandDays> = {};
      const to: Partial<BandDays> = {};
      for (const band of PLOT_BAND_IDS) {
        const next = days[band];
        if (next === undefined) continue;
        if (!validTimelineDays(next)) return false;
        if (next === item.days[band]) continue;
        from[band] = item.days[band];
        to[band] = next;
      }
      if (Object.keys(to).length === 0) return false;
      record({ kind: "drawing-template.days-set", category, itemId, title: item.title, from, to, reason: reason?.trim() || undefined, by });
      return true;
    },
    /**
     * Admin, in Setup: site warning days (a drawing not yet received shows "Needed on site in N
     * days" that long before its site work) for one drawing (null puts it back on the list's), or
     * for the whole list (`itemId` null). The timeline, not this, sets the due date.
     */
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

/** The tab's state and every writer: the client's, the staff `record`, the BD and architect ones, specs and pricing, the chat, and drawings. */
export function useDemo() {
  const core = useCoreDemo();
  return { ...core, ...deskWriters(core.record), ...pricingWriters(core.record), ...portalWriters(core.record), ...drawingWriters(core.record) };
}
