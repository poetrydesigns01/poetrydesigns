/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useMemo } from "react";
import type { ClientRequestType, Enquiry, FeeQuote, LeadContactHow, ProspectLevel } from "./bd-data";
import {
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
import { DEFAULT_VIEWER, deriveFirm, projectOfDraft, type Firm } from "./firm";
import {
  BLANK_DRAFT_IDS,
  BUSINESS_HEAD,
  isBusinessExecutive,
  people,
  type CategoryId,
  type ChatImage,
  type DraftId,
  type Person,
  type PersonId,
  type PhotoKind,
  type Post,
  type ProjectId,
  type RequestLine,
  type StaffRole,
} from "./firm-data";
import { delegationWords, type DelegateProblem, type Line } from "./hierarchy";
import { projectTitle } from "./project-label";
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
import { progressFits, validProgressImage, validProgressVideo } from "./progress-media";
import type { ProgressInput } from "./site-data";
import type { ProgressProblem, StageOrderLine, StageOrderProblem } from "./site-stages";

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

/** The person this tab signed in as (the session's account), or null. */
export function sessionPersonOf(session: DemoSession | null): PersonId | null {
  return session ? (accountForId(session.id)?.person ?? null) : null;
}

/**
 * The person a staff role's screens are seen as: whoever signed in, when the account is that
 * role's. Admin is always Shalini. Anyone else (no session, or another role's account on a
 * shared link) sees the role as its head (DEFAULT_VIEWER).
 */
export function staffViewerOf(role: StaffRole, session: DemoSession | null): PersonId {
  const account = session ? accountForId(session.id) : undefined;
  return account && account.role === role ? account.person : DEFAULT_VIEWER[role];
}

/** The person signed in, as the staff role's screens see them (staffViewerOf). */
export function useViewer(role: StaffRole): Person {
  const state = useDemoState();
  const firm = useFirm();
  const id = staffViewerOf(role, state.session);
  return firm.person(id) ?? people.find((p) => p.id === id) ?? people[0];
}

/**
 * Whether this tab may see architect scores as `viewer` (the person the screen is viewed as):
 * the viewer must be a senior architect or the admin, and so must whoever signed in. A junior
 * architect signed in sees none, even on a page viewed as the admin.
 */
function tabSeesArchitectScores(firm: Firm, session: DemoSession | null, viewer: PersonId): boolean {
  const me = sessionPersonOf(session);
  return firm.seesArchitectScores(viewer) && (!me || firm.seesArchitectScores(me));
}

/** tabSeesArchitectScores for this tab: pass the person the screen is viewed as. */
export function useSeesArchitectScores(viewer: PersonId): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return tabSeesArchitectScores(firm, state.session, viewer);
}

/**
 * Whether this tab may see site delay scores as `viewer` (the person the screen is viewed as):
 * the viewer must be the Project Manager or the admin, and so must whoever signed in. A site
 * engineer signed in sees none, even on a page viewed as the Project Manager.
 */
function tabSeesSiteScores(firm: Firm, session: DemoSession | null, viewer: PersonId): boolean {
  const me = sessionPersonOf(session);
  return firm.seesSiteScores(viewer) && (!me || firm.seesSiteScores(me));
}

/** tabSeesSiteScores for this tab: pass the person the screen is viewed as. */
export function useSeesSiteScores(viewer: PersonId): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return tabSeesSiteScores(firm, state.session, viewer);
}

// ---- BD and architect writers (bd-data.ts events) ----

/** What the enquiry form hands over; `capture` defaults to "office", `enquiredOn` to TODAY. */
export type EnquiryInput = Omit<Enquiry, "capture" | "enquiredOn"> & Partial<Pick<Enquiry, "capture" | "enquiredOn">>;

type RegisterResult =
  | { ok: true; id: string }
  | { ok: false; reason: "duplicate"; duplicate: DuplicateView }
  | { ok: false; reason: "missing" };

type ConvertResult = { ok: true; draftId: DraftId } | { ok: false; reason: "not-active" | "draft-busy" };

/**
 * A business executive's tab answering as the Business Head: refused by every writer that only
 * he may use, whatever screen asked (the screens already keep her from viewing as him).
 */
function headFromExecutiveTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  return !!me && me !== by && f.isBusinessHead(by) && isBusinessExecutive(f.person(me));
}

/**
 * The admin, from a tab signed in as the admin (or with no session). Any staff login
 * can open Setup, but only the admin's may change what it holds: the sheet and rack rates that
 * the Business Head's below-sheet and off-rack checks are measured against, and the drawing lists.
 */
function adminTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  return f.person(by)?.role === "admin" && (!me || f.person(me)?.role === "admin");
}

/**
 * The project's client, from a client's tab (or with no session): only clients raise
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
type StageRequestInput = {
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

// ---- Spec sheet and revised pricing writers (pricing-data.ts events) ----

/** What a revised pricing save holds: the final built-up area, the add-ons and a line for the client. */
type RevisedPricingInput = {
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
    /**
     * Moves the saved draft on (again, after a question, with an answer in `note`): the Business
     * Head sends his own straight to the client (recorded as approved by him); an executive's goes
     * to the Business Head for approval (recorded as submitted), and `note` goes to the client with
     * it once approved.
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

// ---- Portal writers: the project's chat (firm-data.ts post.added) ----

/** What a chat post holds: words, drawn site photos, and photos from the device (made small with prepareChatImage). */
type ChatPostInput = {
  text?: string;
  /** The drawn site photos (the site's sample kinds). */
  photos?: PhotoKind[];
  /** Photos from the device, kept with the post so both sides see them (chat-images.ts). */
  images?: ChatImage[];
  /** Older posts kept a picked photo by its file name only; still accepted. */
  files?: string[];
  storey?: Post["storey"];
};

type ChatPostResult =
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

// ---- Drawing writers (drawing-data.ts events) ----

/** A drawing the admin adds to a project type's list. `before` defaults to its stage's site work. */
type TemplateDrawingInput = {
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
    /** The project's site engineer received the latest revision in the app. Only this opens the work it is needed for. */
    receiveDrawing: (drawingId: string, by: PersonId): boolean => {
      const f = firm();
      const d = f.drawing(drawingId);
      // From his own tab, the Project Manager's or the admin's: nobody else receives for the site.
      if (!d || !f.canReceiveDrawing(d.id, by) || !siteActorTab(f, by)) return false;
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
      if (!d || !note.trim() || !f.canFlagDrawing(d.id, by) || !siteActorTab(f, by)) return null;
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
      // Site work only, in the site's open stage (its instalment in and the stage before complete),
      // by whoever may act on the site (its engineers, the Project Manager) or the person it is given to.
      if (task.track !== "engineering" || task.state === "locked") return false;
      const stage = task.milestone !== null ? f.stageOf(project.id, task.milestone) : null;
      if (stage && stage.state !== "open") return false;
      if (!f.mayActOnSite(project.id, by) && task.assignee !== by && project.team.head !== by) return false;
      // And only from a tab that may act for him: his own, the Project Manager's or the admin's.
      if (!siteActorTab(f, by)) return false;
      if (f.drawingGate(project.id, task.templateId).gated) return false;
      record({ kind: "site-task.progress", projectId: project.id, taskId, percent: value, stepsDone: opts.stepsDone, note: opts.note?.trim() || undefined, by });
      return true;
    },
  };
}

// ---- The Project Manager's writers: completing a stage, ordering its materials, the week's photos ----

type CompleteStageResult = { ok: true } | { ok: false; reason: "not-allowed" | "not-open" };
type StageOrderResult = { ok: true; no: string } | { ok: false; reason: StageOrderProblem };
type ProgressResult = { ok: true; id: string } | { ok: false; reason: ProgressProblem };

/**
 * Whether this tab may act for `by` on a site: signed in as him, as the Project Manager or the
 * admin, or not signed in at all. Any other
 * login, a site engineer's, an architect's, procurement's, accounts', business development's or
 * a client's, never acts on a site as someone else, whatever screen asked.
 */
function siteActorTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  if (!me || me === by) return true;
  return f.isProjectManager(me) || f.person(me)?.role === "admin";
}

/**
 * Whether `by` may act on the site from this tab: the Project Manager on any site, a site
 * engineer on the sites he is on, and only from a tab that may act for him (siteActorTab).
 */
function siteTab(f: Firm, projectId: ProjectId, by: PersonId): boolean {
  return f.mayActOnSite(projectId, by) && siteActorTab(f, by);
}

/** The site writers: each checks the stage board as it stands, records one event and says what happened. Handlers only. */
function siteWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  return {
    /** Whether `by` may act on this site from this tab (complete its stage, order for it, post its week). */
    mayActOnSite: (projectId: ProjectId, by: PersonId): boolean => siteTab(firm(), projectId, by),
    /**
     * Marks the site's open stage complete (stage.done): it turns orange, the next instalment
     * falls due, and the next stage opens by itself once that instalment is recorded. Refused
     * for anyone who may not act on the site, and for any stage but the open one. The photos of
     * the finished work are the stage's newest week in Progress: with none named here, the
     * record keeps that week's drawn tiles, and the thread shows its pictures.
     */
    completeStage: (projectId: ProjectId, n: number, input: { note?: string; photos?: PhotoKind[] }, by: PersonId): CompleteStageResult => {
      const f = firm();
      if (!siteTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const stage = f.stageOf(projectId, n);
      if (!stage || stage.state !== "open") return { ok: false, reason: "not-open" };
      const week = f.weeklyProgress(projectId).entries.find((e) => e.stage === n);
      const photos = input.photos ?? week?.photos.slice(0, 3) ?? [];
      record({ kind: "stage.done", projectId, n, note: input.note?.trim() ?? "", photos: photos.slice(0, 6), by });
      return { ok: true };
    },
    /**
     * Orders from the open stage's own material list: each line a material and size on that list,
     * with a quantity, needed by a day at least the lead days away. It is raised as a material
     * request (the next MR number), tagged with the stage and the engineer, and reaches
     * procurement and accounts. With no signal it is saved and sent when the signal is back.
     */
    orderStageMaterials: (projectId: ProjectId, lines: StageOrderLine[], neededBy: string, by: PersonId): StageOrderResult => {
      const f = firm();
      if (!siteTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const problem = f.checkStageOrder(projectId, lines, neededBy, by);
      const list = f.stageMaterials(projectId);
      if (problem || !list) return { ok: false, reason: problem ?? "no-open-stage" };
      // The number is worked out at the moment of recording, so two requests never share one.
      const no = f.nextRequestNo;
      // The stage's first site task not finished takes the material, so the task shows it too.
      const task = f.plan(projectId)?.tasks.find((t) => t.milestone === list.stage && t.track === "engineering" && t.state !== "done");
      record({
        kind: "request.raised",
        no,
        projectId,
        n: list.stage,
        neededBy,
        lines: lines.map((line, i) => ({
          id: `${no.slice(-4)}-${i + 1}`,
          material: line.material,
          sub: line.sub,
          qty: line.qty,
          unit: list.lines.find((x) => x.material === line.material)?.unit ?? "",
        })),
        queued: getDemoSnapshot().offline ? true : undefined,
        taskId: task?.id,
        fromStage: true,
        by,
      });
      return { ok: true, no };
    },
    /**
     * Asks for material the open stage's own list does not have (the full form, "Other
     * material"): any material and size in the catalogue, for the open stage and, when a task is
     * named, one of its tasks. The same guards as an order from the list: whoever may act on the
     * site, from a tab that may act for him; never for a stage still locked; a quantity on every
     * line; the lead days. Raised as a material request tagged with the stage, like the others.
     */
    requestOtherMaterial: (projectId: ProjectId, lines: Omit<RequestLine, "id">[], neededBy: string, by: PersonId, taskId?: string | null): StageOrderResult => {
      const f = firm();
      if (!siteTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const problem = f.checkOtherOrder(projectId, lines, neededBy, by, taskId);
      const open = f.stageBoard(projectId)?.open;
      if (problem || !open) return { ok: false, reason: problem ?? "no-open-stage" };
      const no = f.nextRequestNo;
      record({
        kind: "request.raised",
        no,
        projectId,
        n: open.n,
        neededBy,
        lines: lines.map((line, i) => ({ ...line, id: `${no.slice(-4)}-${i + 1}`, unit: f.catalogue.find((c) => c.id === line.material)?.unit ?? line.unit })),
        queued: getDemoSnapshot().offline ? true : undefined,
        taskId: taskId || undefined,
        by,
      });
      return { ok: true, no };
    },
    /**
     * Posts the week's photos for a site (progress.posted): the stage, how far it has got, a line
     * of remarks for the client and at least five photos (drawn tiles and device photos
     * together), with videos by name, length and one frame. The percent becomes the stage's
     * figure on every progress bar. Refused for anyone who may not act on the site, when
     * anything is missing, for a photo that is not a small image, or when the tab has no room
     * left for photos (sessionStorage). Returns the entry's id.
     */
    postWeeklyProgress: (projectId: ProjectId, input: ProgressInput, by: PersonId): ProgressResult => {
      const f = firm();
      if (!siteTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const problem = f.checkProgress(projectId, input, by);
      if (problem) return { ok: false, reason: problem };
      const images = input.images ?? [];
      const videos = input.videos ?? [];
      if (!images.every(validProgressImage) || !videos.every(validProgressVideo)) return { ok: false, reason: "bad-image" };
      const snapshot = getDemoSnapshot();
      // Photos are the record's one big item: refuse them before the tab's storage fills.
      if (!progressFits(snapshot.events, JSON.stringify(snapshot).length, images, videos)) return { ok: false, reason: "full" };
      record({
        kind: "progress.posted",
        projectId,
        stage: input.stage,
        percent: Math.round(input.percent),
        remarks: input.remarks.trim(),
        photos: input.photos ?? [],
        ...(images.length > 0 ? { images: images.map(({ name, src, width, height }) => ({ name, src, width, height })) } : {}),
        ...(videos.length > 0
          ? {
              videos: videos.map((v) => ({
                name: v.name.trim(),
                seconds: Math.round(v.seconds),
                ...(v.poster ? { poster: { name: v.poster.name, src: v.poster.src, width: v.poster.width, height: v.poster.height } } : {}),
              })),
            }
          : {}),
        by,
      });
      const posted = getDemoSnapshot().events.findLast((e) => e.kind === "progress.posted" && e.projectId === projectId);
      return { ok: true, id: `wk-${posted?.id ?? ""}` };
    },
  };
}

// ---- The Projects page: a project handed down its line, and the Business Head's new leads ----

/** What the Assign control gets back: the record's words to show, or why not (DELEGATE_PROBLEM_WORDS). */
type DelegateResult = { ok: true; words: string } | { ok: false; reason: DelegateProblem };
type LeadProblem = "not-allowed" | "not-new" | "not-active" | "same";
type LeadResult = { ok: true } | { ok: false; reason: LeadProblem };

/**
 * Whether this tab may act as `by` where only the head of a line (or the admin) may: signed in
 * as him, as the admin, or not signed in at all. Nobody else's tab
 * acts as a head, whatever screen asked: not a member's, not a client's, and not the head of
 * another line's (the procurement lead never hands out the Business Head's leads).
 */
function headTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  if (!me || me === by) return true;
  return f.person(me)?.role === "admin";
}

/** The Projects page's writers: each checks the firm as it stands, records one event and says what happened. Handlers only. */
function homeWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  return {
    /**
     * Whether `by` may hand this project down from this tab: the head of the line (his own line)
     * or the admin (name the line), and never a draft. Show the Assign control only when true.
     */
    mayDelegate: (projectId: ProjectId, by: PersonId, line?: Line): boolean => {
      const f = firm();
      return f.canDelegate(by, projectId, line) && headTab(f, by);
    },
    /**
     * Hands a project down a line (project.delegated): `people` is everyone of the line who
     * should be on it afterwards, as the Assign control ticked them. Business development names
     * its one client contact; architects one Project Head (a senior) and any juniors; the site
     * its engineers; procurement its staff. Refused for anyone but the head of that line or the
     * admin (who names the line), for a draft, for a person outside the line, and when nothing
     * would change. The member's projects, Today and the project's team change at once.
     */
    delegateProject: (projectId: ProjectId, people: PersonId[], by: PersonId, line?: Line): DelegateResult => {
      const f = firm();
      if (!headTab(f, by)) return { ok: false, reason: "not-allowed" };
      const plan = f.planDelegation(projectId, people, by, line);
      if (!plan.ok) return plan;
      record({ kind: "project.delegated", ...plan.delegation, by });
      // What was done, as the record says it; business development reads the project's code.
      const p = f.project(projectId);
      const role = f.person(by)?.role;
      const title = p ? projectTitle(p, role) : "the project";
      return { ok: true, words: delegationWords(plan.delegation, title, (id) => f.person(id)?.name ?? id) };
    },
    /** Whether `by` may give this new lead to `to` from this tab: the Business Head, a lead nobody has called, another BD person. */
    mayAssignLead: (prospectId: string, to: PersonId, by: PersonId): boolean => {
      const f = firm();
      return f.canAssignLead(prospectId, to, by) && headTab(f, by);
    },
    /**
     * The Business Head gives a new lead to an executive (prospect.reassigned): it stays new, in
     * her inbox, until she first contacts it or moves its level. Refused for anyone else, for a
     * lead that is no longer new (the admin alone reassigns a held lead) and for its own holder.
     */
    assignLead: (prospectId: string, to: PersonId, by: PersonId): LeadResult => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || !f.isBusinessHead(by) || !headTab(f, by)) return { ok: false, reason: "not-allowed" };
      if (!p.isNew) return { ok: false, reason: "not-new" };
      if (p.advisor === to) return { ok: false, reason: "same" };
      if (!f.canAssignLead(prospectId, to, by)) return { ok: false, reason: "not-allowed" };
      record({ kind: "prospect.reassigned", prospectId, from: p.advisor, to, reason: "New lead", by });
      return { ok: true };
    },
    /**
     * The first (or a later) contact with a lead, by whoever holds it or the Business Head
     * (prospect.contacted): a new lead stops being new, and its follow-up clock starts again.
     */
    logLeadContact: (prospectId: string, by: PersonId, how: LeadContactHow = "call", note?: string): LeadResult => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status !== "active") return { ok: false, reason: "not-active" };
      // From his own tab, the admin's, or (for an executive's lead) the Business Head's: nobody else's.
      const me = sessionPersonOf(getDemoSnapshot().session);
      const tab = f.isBusinessHead(by) ? headTab(f, by) : !me || me === by || f.person(me)?.role === "admin" || f.isBusinessHead(me);
      if (!f.canContactLead(prospectId, by) || !tab) return { ok: false, reason: "not-allowed" };
      record({ kind: "prospect.contacted", prospectId, how, note: note?.trim() || undefined, by });
      return { ok: true };
    },
  };
}

/** The tab's state and every writer: the client's, the staff `record`, the BD and architect ones, specs and pricing, the chat, drawings, the site's, and the Projects page's. */
export function useDemo() {
  const core = useCoreDemo();
  return {
    ...core,
    ...deskWriters(core.record),
    ...pricingWriters(core.record),
    ...portalWriters(core.record),
    ...drawingWriters(core.record),
    ...siteWriters(core.record),
    ...homeWriters(core.record),
  };
}
