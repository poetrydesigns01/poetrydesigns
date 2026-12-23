/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useMemo } from "react";
import type { ClientRequestType, Enquiry, FeeQuote, LeadContactHow, ProspectLevel } from "./bd-data";
import {
  getDemoSnapshot,
  isClientPerson,
  projectionOf,
  sameRecord,
  useDemo as useCoreDemo,
  useDemoState,
  passwordProblem,
  prepareSecret,
  sessionAccount,
  type DemoSession,
  type DemoState,
  type NewEvent,
  type TabAccount,
} from "./demo-core";
import { POST_MANY, POST_ROLE, postHolder, postsOf, type Post as FirmPost } from "./posts";
import {
  BEFORE_PORTAL_WORDS,
  chosenHouse,
  clientProjects,
  readiness,
  signInIdFor,
  staffRoleOf,
  type NewPersonRole,
  type Readiness,
  type ReadinessKey,
} from "./clean-start";
import { CLIENT_HOME, HOME_HREF } from "./staff-routes";
import { datePart } from "./format";
import { defaultConstructionStart, instalmentDate, mondayOf, projectCode, runningPlanAnchors } from "./workflow-plan";
import { perimeterFromArea } from "./estimate";
import { SPEC_FOR_CATEGORY } from "./spec-sheets";
import type { WorkflowStageId } from "./workflow-template";
import type { DuplicateView } from "./desk";
import { addOnAmount } from "./estimate";
import { cleanAreas, defaultViewer, deriveFirm, projectOfDraft, REQUEST_QTY_MAX, residenceName, underWayStageFor, type Firm, type InviteView, type ProjectView } from "./firm";
import {
  type CategoryId,
  type MilestoneSeed,
  type PoSeed,
  type ProjectOwner,
  type ProjectSeed,
  type Receipt,
  type StageMaterialLine,
  type Vendor,
  type ChatImage,
  type DraftId,
  type Person,
  type PersonId,
  type PhotoKind,
  type Post,
  type ProjectId,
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
import { stampNow, today } from "./clock";
import { CHAT_IMAGES_PER_POST, chatImagesFit, chatRecordFits, validChatImage } from "./chat-images";
import { isStageKey, type StageKey } from "./stage-requests";
import { progressFits, validProgressImage, validProgressVideo } from "./progress-media";
import { buyersOf, suggestTeam } from "./onboard-suggest";
import {
  acceptsType,
  CLIENT_DETAIL_FIELDS,
  documentFits,
  documentItem,
  gettingStarted,
  isOfferedSlot,
  MEETING_DAYS,
  needsDesignMeeting,
  validDocumentThumb,
  type ClientDetailsProblem,
  type DocumentFileInput,
  type DocumentProblem,
  type GettingStarted,
} from "./client-start";
import type { ClientDetailField, MeetingMode, TeamField, TeamPick } from "./firm-data";
import type { ProgressInput } from "./site-data";
import type { ProgressProblem, StageOrderLine, StageOrderProblem } from "./site-stages";
import { canSeeMoney, canSeeNetCost, postsInClientChat, seesClientChat, seesSiteFeed } from "./visibility";
import { PM_FLAG_KINDS, type DrawingCommentKind } from "./drawing-data";
import { CHANGE_LINK_VIAS, SENT_INSTRUCTION_KINDS, type ChangeLinkVia, type InstructionMaterial, type SentInstructionKind } from "./change-data";
import { SITE_CHANGE_LIMITS, type SiteChangeAction, type SiteChangeProblem } from "./site-changes";
import { INSTRUCTION_TEXT_MAX, ORDERS, type InstructionProblem } from "./instructions";
import type { CompleteProblem, ReopenProblem } from "./role-screen";
import { CLOSE_OUT_FILE_MAX, isCloseOutDay, type CloseOutProblem } from "./close-out";
import { deactivateProblem, holdingsOf, takersOf, type DeactivateProblem, type HoldKind } from "./leaving";
import { heldByAnother } from "./lead-guard";
import { draftTeamProblem } from "./draft-team";

// The tab's demo state, its writers and the projection live in demo-core.tsx, which the
// sign-in page imports on its own. This module adds the firm's registers, which only the
// portal's screens need, the BD and architect writers that check them first, and passes
// everything else on unchanged.
export {
  DEMO_STORAGE_KEY,
  PASSWORD_RULE,
  accountForSignIn,
  checkTabPassword,
  passwordProblem,
  sessionAccount,
  type TabAccount,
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
import { seedRecords } from "./seed";

// Every screen reads the same firm, so it is worked out once per record: a tap that only moves
// the screen (sameRecord in demo-core.tsx) keeps the firm already worked out (F55).
let firmed: { state: DemoState; value: Firm } | null = null;

function firmOf(state: DemoState): Firm {
  if (!firmed || !sameRecord(firmed.state, state)) {
    firmed = { state, value: deriveFirm(state, projectionOf(state)) };
  }
  return firmed.value;
}

/** Everything the staff screens show: registers, money, people and the record. */
export function useFirm(): Firm {
  const state = useDemoState();
  return firmOf(state);
}

/** The person this tab signed in as (the session's account: the sample's, or one made here from an invite), or null. */
export function sessionPersonOf(session: DemoSession | null): PersonId | null {
  return sessionAccount(session)?.person ?? null;
}

/** Whether a person's sign-in is switched off: the admin deactivated them on People. Nobody signs in, stays signed in or writes as them. */
export function signInSwitchedOff(person: PersonId | null | undefined, state: DemoState = getDemoSnapshot()): boolean {
  return !!person && firmOf(state).person(person)?.active === false;
}

/** A deactivated person never acts: not as the one a write names, and not as the tab's own login. */
function switchedOff(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  return f.person(by)?.active === false || (!!me && f.person(me)?.active === false);
}

/**
 * Whether a write may be recorded as `by` from this tab (F58): the store does not take the
 * screen's word for who acts. With someone signed in (the presser, while a pause commits), the
 * session must be a real account of the role it claims, and the write must be in their own name.
 * The admin alone may record in the name of the staff member whose screen she is viewing (Viewing
 * Prakash's screen), never a client's; the record then names her as well (`via`). With nobody
 * signed in (the development gallery), the screen's name stands.
 */
function actsAsSignedIn(state: DemoState, by: PersonId): boolean {
  const session = state.session;
  if (!session) return true;
  const account = sessionAccount(session, state);
  if (!account || account.role !== session.role) return false;
  if (account.person === by) return true;
  return account.role === "admin" && !!by && !isClientPerson(by, state);
}

/**
 * Whether `by` may mark a request's order received (F15): someone on the house's site, or finance
 * or the admin; the order must be the request's own and not yet in. Without `po` (finance's "Mark
 * delivered", or an older record): every order written by then. The writer and the last check
 * before the record (guardedRecord) ask the same.
 */
function mayReceiveOrder(f: Firm, no: string, po: string | undefined, by: PersonId): boolean {
  const request = f.requests.find((r) => r.no === no);
  const role = f.person(by)?.role;
  if (!request || request.queued || request.deliveredAt) return false;
  const office = role === "finance" || role === "admin";
  if (!office && !f.mayActOnSite(request.projectId, by)) return false;
  return po === undefined || request.pos.some((x) => x.no === po && !x.receivedAt);
}

/**
 * Whether `by` may check a request (Poetry, 19 Dec): the house's Project Manager (or the admin), on
 * a request still waiting for his check; each quantity given above 0 and at most 1,00,000, on a
 * line of the request. The writers (approveRequest, returnRequest) and guardedRecord ask the same.
 */
function mayCheckRequest(f: Firm, no: string, by: PersonId, lines?: { lineId: string; qty: number }[]): boolean {
  const request = f.requests.find((r) => r.no === no);
  if (!request || request.approval !== "pending" || request.queued) return false;
  const me = f.person(by);
  if (!me?.active) return false;
  if (me.role !== "admin" && f.projectManagerOf(request.projectId) !== by) return false;
  return (lines ?? []).every(
    (l) => request.lines.some((x) => x.id === l.lineId) && typeof l.qty === "number" && Number.isFinite(l.qty) && l.qty > 0 && l.qty <= REQUEST_QTY_MAX,
  );
}

/** The drawn site photos a post may hold. */
const DRAWN_PHOTOS: ReadonlySet<unknown> = new Set<PhotoKind>(["slab-pour", "shuttering", "curing", "columns", "blocks", "tiles", "steel", "sand"]);
const POST_STOREYS: ReadonlySet<unknown> = new Set<Post["storey"]>(["ground", "first", "second", null]);

/**
 * What is wrong with a chat post's contents, or null: some words or a photo, the drawn photos
 * ones the portal draws, at most CHAT_IMAGES_PER_POST small photos from the device, and room for
 * them in the tab. addChatPost says it on the composer; guardedRecord asks it of a raw record.
 */
function chatContentProblem(state: DemoState, post: Pick<Post, "text" | "photos" | "images" | "files">): "empty" | "too-many" | "bad-image" | "full" | null {
  const { photos } = post;
  const images = post.images ?? [];
  const files = post.files ?? [];
  if (!post.text.trim() && photos.length === 0 && images.length === 0 && files.length === 0) return "empty";
  if (images.length > CHAT_IMAGES_PER_POST) return "too-many";
  if (!images.every(validChatImage) || !photos.every((kind) => DRAWN_PHOTOS.has(kind))) return "bad-image";
  // Photos are the record's one big item: refuse them before the tab's storage fills.
  if (!chatImagesFit(state.events, images)) return "full";
  if (images.length > 0 && !chatRecordFits(JSON.stringify(state).length, images)) return "full";
  return null;
}

/**
 * Whether a chat post may be recorded as given, for a raw record too: in the poster's own name,
 * on a house whose chat they post in, with contents addChatPost takes. A person writes only a
 * "post" (the system's notes, a decision or a version, are never posted), under an id of its own.
 */
function mayPostInChat(state: DemoState, f: Firm, post: Post | undefined, by: PersonId): boolean {
  if (!post || post.by !== by || !f.project(post.projectId)) return false;
  const me = f.person(by);
  if (!me || (me.role === "client" && !f.isClientOf(post.projectId, by))) return false;
  if (!postsInClientChat(me.role) || !seesClientChat(by, post.projectId, f)) return false;
  if (post.kind !== "post" || typeof post.text !== "string" || !Array.isArray(post.photos) || !POST_STOREYS.has(post.storey)) return false;
  if (post.images !== undefined && !Array.isArray(post.images)) return false;
  if (post.files !== undefined && !(Array.isArray(post.files) && post.files.every((name) => typeof name === "string" && !!name.trim()))) return false;
  if (typeof post.id !== "string" || !post.id) return false;
  if (seedRecords().posts.some((x) => x.id === post.id) || state.events.some((e) => e.kind === "post.added" && e.post.id === post.id)) return false;
  return chatContentProblem(state, post) === null;
}

/** Whether a stage is on hold for the site (a client change, a stop or hold order): nothing is ordered, moved or posted on it. */
function stageHeld(f: Firm, projectId: ProjectId, n: number | null | undefined): boolean {
  return typeof n === "number" && !!f.stageOf(projectId, n)?.onHold;
}

// ---- Procurement and accounts (Poetry, 19 Dec: inside each project, by stage) ----

/** Whether `by` keeps the firm's books (finance access, which the admin gives): receipts and bills. */
function keepsBooks(f: Firm, by: PersonId): boolean {
  const me = f.person(by);
  return !!me?.active && me.access.includes("finance");
}

/** Whether `by` may mark a request seen: he buys for its house, and it is checked by its Project Manager and not yet seen. */
function maySeeRequest(f: Firm, no: string, by: PersonId): boolean {
  const r = f.requests.find((x) => x.no === no);
  return !!r && !r.queued && r.approval === "approved" && !r.seenAt && !r.deliveredAt && f.buysFor(r.projectId, by);
}

/**
 * Whether `by` may link this PO: he buys for the request's house; the request is checked and not
 * delivered; the PO's number is new; the vendor is in the book and not deleted; each line is one
 * of the request's, at most what is approved and not yet ordered, with a rate and GST up to 28%.
 */
function mayLinkPo(f: Firm, po: Omit<PoSeed, "at"> & { at?: string }, by: PersonId): boolean {
  const r = f.requests.find((x) => x.no === po.requestNo);
  if (!r || r.queued || r.approval !== "approved" || r.deliveredAt || !f.buysFor(r.projectId, by)) return false;
  if (po.projectId !== r.projectId || po.n !== r.n) return false;
  const no = po.no?.trim() ?? "";
  if (!no || no.length > 30 || f.pos.some((x) => x.no === no)) return false;
  const vendor = f.vendors.find((v) => v.id === po.vendorId);
  if (!vendor || vendor.deleted) return false;
  if (!Array.isArray(po.lines) || po.lines.length === 0) return false;
  const asked = new Map<string, number>();
  for (const l of po.lines) {
    if (!r.lines.some((x) => x.id === l.lineId)) return false;
    if (!Number.isFinite(l.qty) || l.qty <= 0 || !Number.isFinite(l.rate) || l.rate <= 0 || !Number.isFinite(l.gstPercent) || l.gstPercent < 0 || l.gstPercent > 28) return false;
    asked.set(l.lineId, (asked.get(l.lineId) ?? 0) + l.qty);
  }
  return [...asked].every(([lineId, qty]) => qty <= (r.approvedQty[lineId] ?? 0) - (r.ordered[lineId] ?? 0));
}

/** Whether a receipt may be recorded: by someone who keeps the books, on an instalment of a house, more than 0 and at most what is left, not after today. */
function mayRecordReceipt(f: Firm, receipt: Receipt, by: PersonId): boolean {
  if (!keepsBooks(f, by)) return false;
  const stage = f.payments(receipt.projectId).find((s) => s.n === receipt.n);
  if (!stage || !Number.isFinite(receipt.amount) || receipt.amount <= 0 || receipt.amount > stage.outstanding) return false;
  return !!receipt.reference?.trim() && !!receipt.on && receipt.on <= today();
}

/** Whether a demand letter may be raised: by the books or the admin, for an instalment whose letter is due. */
function mayRaiseLetter(f: Firm, projectId: ProjectId, n: number, by: PersonId): boolean {
  const me = f.person(by);
  if (!me?.active || (!keepsBooks(f, by) && me.role !== "admin")) return false;
  return !!f.payments(projectId).find((s) => s.n === n)?.canRaiseLetter;
}

/** Whether a bill may be entered: by the books, on a house, for stage 0 to 10, from a vendor in the book, with a number and an amount; against an order of that stage not billed yet, when one is named. */
function mayEnterBill(f: Firm, e: { projectId: ProjectId; n: number; vendorId: string; billNo: string; amount: number; gst: number; poNo?: string }, by: PersonId): boolean {
  if (!keepsBooks(f, by) || !f.project(e.projectId)) return false;
  if (!Number.isInteger(e.n) || e.n < 0 || e.n > 10) return false;
  const vendor = f.vendors.find((v) => v.id === e.vendorId);
  if (!vendor || vendor.deleted || !e.billNo?.trim()) return false;
  // A bill against an order: the house's, of the same stage, and not billed already (as BillForm offers them).
  if (e.poNo && !f.pos.some((po) => po.no === e.poNo && po.projectId === e.projectId && po.n === e.n && !po.billed)) return false;
  return Number.isFinite(e.amount) && e.amount > 0 && Number.isFinite(e.gst) && e.gst >= 0;
}

/** Whether `by` may change the areas a vendor serves: the procurement lead or the accountant, on a vendor in the book. */
function maySetVendorAreas(f: Firm, vendorId: string, areas: string[], by: PersonId): boolean {
  const me = f.person(by);
  if (!me?.active || me.role !== "finance" || !(postHolder(f, "procurementLead")?.personId === by || me.access.includes("finance"))) return false;
  const vendor = f.vendors.find((v) => v.id === vendorId);
  return !!vendor && !vendor.deleted && Array.isArray(areas) && cleanAreas(areas).length > 0;
}

/** The most characters a crew's name may take. */
export const CREW_NAME_MAX = 80;

/** Whether `by` may book a crew: in procurement for the house, on its own work order, asked for and not booked yet, with the crew named. */
function mayBookCrew(f: Firm, e: { projectId: ProjectId; workOrderId: string; crew?: string }, by: PersonId): boolean {
  const order = f.workOrders.find((w) => w.id === e.workOrderId);
  if (!order || order.projectId !== e.projectId || order.status !== "requested" || !f.booksCrewsFor(order.projectId, by)) return false;
  const crew = typeof e.crew === "string" ? e.crew.trim() : "";
  return crew.length > 0 && crew.length <= CREW_NAME_MAX;
}

/** Whether `by` may ask for a crew: on the site, for a task of its house that is not on hold, a trade from a day for a whole number of days. */
function mayAskCrew(f: Firm, e: { projectId: ProjectId; taskId: string; trade: string; days: number; startOn: string }, by: PersonId): boolean {
  const task = f.plan(e.projectId)?.tasks.find((t) => t.id === e.taskId || t.templateId === e.taskId);
  if (!task || !f.mayActOnSite(e.projectId, by) || stageHeld(f, e.projectId, task.milestone)) return false;
  return !!e.trade?.trim() && !!e.startOn && Number.isInteger(e.days) && e.days > 0;
}

/** The admin who records from someone else's screen (actsAsSignedIn), else undefined. */
function adminVia(state: DemoState, by: PersonId): PersonId | undefined {
  const account = state.session ? sessionAccount(state.session, state) : undefined;
  return account && account.role === "admin" && account.person !== by ? account.person : undefined;
}

// The last check before anything is recorded: a write from a session that is no account, in
// someone else's name, that names a deactivated person, or that comes from a deactivated
// person's tab, is dropped. One guard a record function, so it stays the same.
const guardedRecords = new WeakMap<(event: NewEvent) => void, (event: NewEvent) => void>();
function guardedRecord(record: (event: NewEvent) => void): (event: NewEvent) => void {
  let guarded = guardedRecords.get(record);
  if (!guarded) {
    guarded = (event) => {
      const snapshot = getDemoSnapshot();
      const f = firmOf(snapshot);
      if (!actsAsSignedIn(snapshot, event.by)) return;
      if (switchedOff(f, event.by)) return;
      // An order is received only by someone on its house's site, or by the office (F15).
      if (event.kind === "request.delivered" && !mayReceiveOrder(f, event.no, event.po, event.by)) return;
      if (event.kind === "request.delivered" && !(event.lines ?? []).every((l) => Number.isFinite(l.qty) && l.qty >= 0 && l.qty <= REQUEST_QTY_MAX)) return;
      // Poetry, 19 Dec: only the house's Project Manager checks a request; it may be chased only
      // under the time rule; procurement acts only on a checked one; nothing on a stage on hold.
      if ((event.kind === "request.approved" || event.kind === "request.returned") && !mayCheckRequest(f, event.no, event.by, event.kind === "request.approved" ? event.lines : undefined)) return;
      if (event.kind === "request.returned" && !event.note?.trim()) return;
      if (event.kind === "request.escalated" && !f.mayEscalate(event.no, event.by)) return;
      const asked = event;
      const approvalOf = (no: string) => f.requests.find((r) => r.no === no)?.approval;
      if (asked.kind === "request.seen" && (approvalOf(asked.no) !== "approved" || !maySeeRequest(f, asked.no, asked.by))) return;
      if (asked.kind === "po.linked" && (approvalOf(asked.po.requestNo) !== "approved" || !mayLinkPo(f, asked.po, asked.by))) return;
      // Procurement's green signal, and the books: each only as its writer allows (Poetry, 19 Dec).
      if (asked.kind === "stage.cleared" && f.greenSignalProblem(asked.projectId, asked.n, asked.by) !== null) return;
      if (asked.kind === "receipt.recorded" && !mayRecordReceipt(f, asked.receipt, asked.by)) return;
      if (asked.kind === "payment.raised" && !mayRaiseLetter(f, asked.projectId, asked.n, asked.by)) return;
      if (asked.kind === "bill.entered" && !mayEnterBill(f, asked, asked.by)) return;
      if (asked.kind === "vendor.areas-set" && !maySetVendorAreas(f, asked.vendorId, asked.areas, asked.by)) return;
      if (asked.kind === "work-order.requested" && !mayAskCrew(f, asked, asked.by)) return;
      if (asked.kind === "work-order.booked" && !mayBookCrew(f, asked, asked.by)) return;
      // A draft's team names people who hold those places now.
      if (asked.kind === "draft.saved" && asked.step === 4 && draftTeamProblem(f, asked.data)) return;
      if (asked.kind === "request.raised" && (stageHeld(f, asked.projectId, asked.n) || (f.person(asked.by)?.role === "site" && !f.mayActOnSite(asked.projectId, asked.by)))) return;
      if (asked.kind === "site-task.progress" && stageHeld(f, asked.projectId, f.plan(asked.projectId)?.tasks.find((t) => t.id === asked.taskId)?.milestone)) return;
      if (event.kind === "progress.posted" && stageHeld(f, event.projectId, event.stage)) return;
      // The client chat, however it is asked (19 Dec: the admin reads it, never posts): only as
      // addChatPost allows, in the poster's own name, on a house, by BD, its architects or its client.
      if (asked.kind === "post.added" && !mayPostInChat(snapshot, f, asked.post, asked.by)) return;
      // Whether a request counts as checked is decided now, when it is raised: by the house's
      // Project Manager of this moment. Never taken from the event as asked, never worked out later.
      if (event.kind === "request.raised") event = Object.assign({}, event, { checked: f.projectManagerOf(event.projectId) === event.by });
      const via = adminVia(snapshot, event.by);
      if (via) event = Object.assign({}, event, { via });
      // However it is asked: nobody deactivates themselves, and the last active admin stays.
      if (event.kind === "person.changed" && event.patch?.active === false) {
        const problem = deactivateProblem(f, event.person, event.by);
        if (problem === "self" || problem === "last-admin") return;
      }
      // A task sent back to someone no longer on its house goes on to who holds it now (F59).
      const sentBack = event.kind === "task.sent-back" ? f.tasks.find((t) => t.id === event.taskId) : undefined;
      record(event);
      if (sentBack) {
        const to = sendBackTo(f, sentBack);
        if (to !== sentBack.person)
          record({ kind: "work.passed", from: sentBack.person, to, tasks: [sentBack.id], reason: "Sent back after they left the project", by: event.by, ...(via ? { via } : {}) });
      }
    };
    guardedRecords.set(record, guarded);
  }
  return guarded;
}

/**
 * The person a write is recorded as (S3): whoever signed in. With nobody signed in (the
 * development gallery, a check), the holder of `post`, else "". Writers default `by` to it.
 */
export function actorFor(post?: FirmPost): PersonId {
  const snapshot = getDemoSnapshot();
  const me = sessionPersonOf(snapshot.session);
  if (me) return me;
  return post ? (postHolder(firmOf(snapshot), post)?.personId ?? "") : "";
}

/** The client a client's write is recorded as: the signed-in person, else the project's first client. */
function clientActorFor(projectId: ProjectId): PersonId {
  const snapshot = getDemoSnapshot();
  const me = sessionPersonOf(snapshot.session);
  if (me) return me;
  const f = firmOf(snapshot);
  return f.people.find((p) => p.role === "client" && f.isClientOf(projectId, p.id))?.id ?? "";
}

/**
 * The person a staff role's screens are seen as: whoever signed in, when the account is that
 * role's. Admin is always Shalini. Anyone else (no session, or another role's account on a
 * shared link) sees the role as its post's holder (defaultViewer).
 */
export function staffViewerOf(role: StaffRole, session: DemoSession | null): PersonId {
  const account = sessionAccount(session);
  return account && account.role === role ? account.person : defaultViewer(role, firmOf(getDemoSnapshot()).people);
}

/** The person signed in, as the staff role's screens see them (staffViewerOf). */
export function useViewer(role: StaffRole): Person {
  const state = useDemoState();
  const firm = useFirm();
  const id = staffViewerOf(role, state.session);
  return firm.person(id) ?? seedRecords().people.find((p) => p.id === id) ?? seedRecords().people[0];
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

/**
 * Whether this tab shows `person`'s sign-ins (Poetry, 19 Dec): the screen's viewer may see them
 * (the admin, or the Project Manager of a house the site engineer is on) and so may whoever
 * signed in, so a site engineer's tab never shows them, whatever screen it opens.
 */
function tabSeesSignIns(firm: Firm, session: DemoSession | null, viewer: PersonId, person: PersonId, projectId?: ProjectId): boolean {
  const me = sessionPersonOf(session);
  return firm.seesSignIns(viewer, person, projectId) && (!me || firm.seesSignIns(me, person, projectId));
}
export function useSeesSignIns(viewer: PersonId, person: PersonId, projectId?: ProjectId): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return tabSeesSignIns(firm, state.session, viewer, person, projectId);
}

// ---- Who sees what (Poetry, 12 Dec): lib/visibility.ts for this tab's viewer ----

/**
 * The person this tab's screens are seen as, for the visibility rules: whoever signed in; with
 * nobody signed in (the development gallery), the last staff role's viewer (staffViewerOf).
 */
function tabViewer(state: DemoState): PersonId {
  return sessionPersonOf(state.session) ?? staffViewerOf(state.lastRole, null);
}

/** Money on a staff screen for the signed-in viewer: business development, finance, the admin and (for now) the architects; never the site. */
export function useSeesMoney(): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return canSeeMoney(tabViewer(state), firm);
}

/** The Net cost for the signed-in viewer: business development, finance and the admin only. */
export function useSeesNetCost(): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return canSeeNetCost(tabViewer(state), firm);
}

/** The site's photo updates for the signed-in viewer: the site, the architects and the admin; never finance, business development or the client. */
export function useSeesSiteFeed(): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return seesSiteFeed(tabViewer(state), firm);
}

/** The client chat of a house for the signed-in viewer: the admin, business development, the house's architects and its client; never the site or finance. */
export function useSeesClientChat(projectId: ProjectId): boolean {
  const state = useDemoState();
  const firm = useFirm();
  return seesClientChat(tabViewer(state), projectId, firm);
}

// ---- The clean start's hooks ----

/** The signed-in person (the session's account), or null. */
export function useSessionPerson(): PersonId | null {
  const state = useDemoState();
  return sessionPersonOf(state.session);
}

/**
 * The signed-in client's houses and the one she is looking at (S6). `projectId` is null when
 * she has none (a new client before her workspace opens). Every /client page reads its project
 * here, never a fixed id. `choose` switches house (her person menu).
 */
export function useClientHouse(): {
  personId: PersonId | null;
  person: Person | null;
  projectId: ProjectId | null;
  project: ProjectView | null;
  houses: ProjectView[];
  choose: (id: ProjectId) => void;
} {
  const state = useDemoState();
  const firm = useFirm();
  const personId = sessionPersonOf(state.session);
  const houses = clientProjects(firm, state.session, personId);
  const project = chosenHouse(houses, state.clientProject);
  const { setClientProject } = useCoreDemo();
  return {
    personId,
    person: personId ? (firm.person(personId) ?? null) : null,
    projectId: project?.id ?? null,
    project,
    houses,
    choose: setClientProject,
  };
}

/**
 * The signed-in client's "Getting started" on the house she is looking at (E): her three tasks
 * and how many are done; null with no house. `show` says whether the checklist and the home card
 * show (a new client with a task left).
 */
export function useGettingStarted(): GettingStarted | null {
  const firm = useFirm();
  const house = useClientHouse();
  return house.projectId && house.personId ? gettingStarted(firm, house.projectId, house.personId) : null;
}

/** An invite by its link's token, as the firm has it, or undefined (an unknown token, or before the tab is read). */
export function useInvite(token: string): InviteView | undefined {
  const firm = useFirm();
  return firm.inviteFor(token);
}

/** "Get Poetry ready" (S8): each line done or not with its count; `show` while no project is running. */
export function useReadiness(): Readiness {
  const firm = useFirm();
  return useMemo(() => readiness(firm), [firm]);
}

// ---- BD and architect writers (bd-data.ts events) ----

/** What the enquiry form hands over; `capture` defaults to "office", `enquiredOn` to today(). */
export type EnquiryInput = Omit<Enquiry, "capture" | "enquiredOn"> & Partial<Pick<Enquiry, "capture" | "enquiredOn">>;

type RegisterResult =
  | { ok: true; id: string }
  | { ok: false; reason: "duplicate"; duplicate: DuplicateView }
  | { ok: false; reason: "missing" };

type ConvertResult = { ok: true; draftId: DraftId } | { ok: false; reason: "not-active" };

/**
 * Someone else's tab answering as the Business Head (a business executive, the admin, anyone):
 * refused by every writer that only he may use, whatever screen asked. Only the holder of the
 * post, signed in, approves or declines as him; with nobody signed in (the development gallery)
 * his post acts.
 */
function headFromOtherTab(f: Firm, by: PersonId): boolean {
  const me = sessionPersonOf(getDemoSnapshot().session);
  return !!me && me !== by && f.isBusinessHead(by);
}

/**
 * The admin, from a tab signed in as the admin (or with no session). Any staff login
 * can open Setup, but only the admin's may change what it holds: the sheet and rack rates that
 * the Business Head's below-sheet and off-rack checks are measured against, and the drawing lists.
 */
function adminTab(f: Firm, by: PersonId): boolean {
  if (switchedOff(f, by)) return false;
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

/**
 * The client acting for herself: as clientTab, and a client's tab must be signed in as `by`, so
 * one owner of a house cannot change, confirm, book or send for the other.
 */
function ownClientTab(f: Firm, projectId: ProjectId, by: PersonId): boolean {
  if (!clientTab(f, projectId, by)) return false;
  const session = getDemoSnapshot().session;
  return !session || sessionPersonOf(session) === by;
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

/**
 * Whether the project code a draft's step 1 makes (layout, plot number, the first owner's
 * initials) is already another house's. `projectId` is the house the draft opens into, if any.
 * With `drafts`, another draft not yet opened that makes the same code counts too (step 1's save,
 * F64): the second of two drafts is told at once, not when it fails to open.
 */
export function draftCodeTaken(
  f: Firm,
  draftId: DraftId,
  data: { layout?: unknown; plotNo?: unknown; clients?: unknown; owners?: unknown },
  projectId: ProjectId | null = null,
  drafts = false,
): boolean {
  const layout = String(data.layout ?? "").trim();
  const plotNo = String(data.plotNo ?? "").trim();
  const named = Array.isArray(data.clients) ? data.clients.map(String).filter((c) => c.trim()) : [];
  const owners = Array.isArray(data.owners) ? (data.owners as { name?: string }[]).map((o) => String(o.name ?? "")).filter((n) => n.trim()) : [];
  const first = named[0] ?? owners[0] ?? "";
  if (!layout || !plotNo || !first) return false;
  const code = projectCode(layout, plotNo, first);
  const mine = projectId ?? f.drafts.find((x) => x.id === draftId)?.projectId;
  if (f.projects.some((p) => p.id !== mine && p.phase !== "draft" && p.code === code)) return true;
  if (!drafts) return false;
  return f.drafts.some((x) => {
    if (x.id === draftId || x.opened || !x.step1) return false;
    const owner = x.step1.clients.find((c) => c.trim()) ?? x.step1.owners?.find((o) => o.name.trim())?.name ?? "";
    return projectCode(x.step1.layout ?? "", x.step1.plotNo ?? "", owner) === code;
  });
}

/**
 * Who a task sent back goes to (F59): whoever did it while they still hold its house; once they
 * are off it, as passLeaversTasks passes work on, the one junior left on the house, else its
 * Project Head. The Send back button names this person.
 */
export function sendBackTo(f: Firm, task: { person: PersonId; projectId: ProjectId }): PersonId {
  if (!task.projectId || f.assignedProjects("architect", task.person).some((p) => p.id === task.projectId)) return task.person;
  const p = f.project(task.projectId);
  const head = p?.team.head;
  if (!p || !head) return task.person;
  const juniors = p.team.architects.filter((id) => id !== head && f.person(id)?.active !== false);
  return juniors.length === 1 ? juniors[0] : head;
}

/** The writers: each checks the firm as it stands, records one event and says what happened. Handlers only. */
function deskWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const request = (id: string) => firm().clientRequest(id);
  return {
    /**
     * A reviewer accepts a handed-in task, or sends it back with a note. Sent back to someone who
     * no longer holds its house, it is passed on at once (sendBackTo, in guardedRecord), so the
     * work is never left with a person who cannot open it.
     */
    reviewTask: (taskId: string, accept: boolean, note: string, by: PersonId): boolean => {
      const f = firm();
      const t = f.tasks.find((x) => x.id === taskId);
      if (!t || t.status !== "submitted") return false;
      if (accept) {
        record({ kind: "task.accepted", taskId, by });
        return true;
      }
      const words = note.trim();
      if (!words) return false;
      // Sent back to someone off the house, the record's last check passes it on (guardedRecord).
      record({ kind: "task.sent-back", taskId, note: words, by });
      return true;
    },
    /** Registers an enquiry unless its phone or email is held (12 months). The admin alone reassigns a held lead. */
    registerProspect: (enquiry: EnquiryInput, by: PersonId = actorFor("businessHead"), advisor: PersonId = by): RegisterResult => {
      const f = firm();
      if (!enquiry.owner.trim() || (!phoneKey(enquiry.phone) && !emailKey(enquiry.email))) return { ok: false, reason: "missing" };
      // An email, when given, is an address; a phone is not one digit ten times over.
      if (enquiry.email.trim() && !/^\S+@\S+\.\S+$/.test(enquiry.email.trim())) return { ok: false, reason: "missing" };
      if (/^(\d)\1{9}$/.test(phoneKey(enquiry.phone))) return { ok: false, reason: "missing" };
      const duplicate = f.findDuplicate(enquiry.phone, enquiry.email);
      if (duplicate) return { ok: false, reason: "duplicate", duplicate };
      const id = f.nextProspectId;
      record({
        kind: "prospect.registered",
        prospect: {
          id,
          advisor,
          enquiry: { capture: "office", enquiredOn: today(), ...enquiry, owner: enquiry.owner.trim(), email: enquiry.email.trim() },
        },
        by,
      });
      return { ok: true, id };
    },
    /**
     * Corrects an enquiry (F51): its holder, the Business Head or the admin, while it is in
     * discussion. Only the fields that changed are recorded. A new phone or email another person
     * holds is refused, as on the enquiry form.
     */
    editProspect: (
      prospectId: string,
      patch: Partial<Pick<EnquiryInput, "owner" | "phone" | "email" | "locality" | "layoutName" | "plotNo">>,
      by: PersonId = actorFor("businessHead"),
    ): { ok: true; changed: string[] } | { ok: false; reason: "not-allowed" | "owner" | "phone" | "email" | "duplicate"; duplicate?: DuplicateView } => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status !== "active" || (!f.canContactLead(prospectId, by) && f.person(by)?.role !== "admin")) return { ok: false, reason: "not-allowed" };
      const clean: Record<string, string> = {};
      for (const [key, value] of Object.entries(patch)) if (typeof value === "string") clean[key] = value.trim();
      if (clean.owner !== undefined && clean.owner.length < 2) return { ok: false, reason: "owner" };
      if (clean.phone !== undefined && (!phoneKey(clean.phone) || /^(\d)\1{9}$/.test(phoneKey(clean.phone)))) return { ok: false, reason: "phone" };
      if (clean.email && !/^\S+@\S+\.\S+$/.test(clean.email)) return { ok: false, reason: "email" };
      const now = p as unknown as Record<string, unknown>;
      const changed = Object.keys(clean).filter((key) => String(now[key] ?? "") !== clean[key]);
      if (changed.length === 0) return { ok: true, changed };
      const duplicate = f.findDuplicate(changed.includes("phone") ? clean.phone : "", changed.includes("email") ? clean.email : "", undefined, prospectId);
      if (duplicate) return { ok: false, reason: "duplicate", duplicate };
      record({ kind: "prospect.edited", prospectId, patch: Object.fromEntries(changed.map((key) => [key, clean[key]])), by });
      return { ok: true, changed };
    },
    setProspectLevel: (prospectId: string, level: ProspectLevel, by: PersonId = actorFor("businessHead"), note?: string): boolean => {
      const p = firm().prospect(prospectId);
      if (!p || p.status !== "active" || p.level === level) return false;
      record({ kind: "prospect.level-set", prospectId, level, note: note?.trim() || undefined, by });
      return true;
    },
    dropProspect: (prospectId: string, reason: string, by: PersonId = actorFor("businessHead")): boolean => {
      const p = firm().prospect(prospectId);
      if (!p || p.status !== "active" || !reason.trim()) return false;
      record({ kind: "prospect.dropped", prospectId, reason: reason.trim(), by });
      return true;
    },
    /** Admin only: gives a lead to another BD person. A dropped lead comes back into discussion with them. */
    reassignProspect: (prospectId: string, to: PersonId, reason: string, by: PersonId = actorFor("admin")): boolean => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status === "converted" || f.person(by)?.role !== "admin" || p.advisor === to || f.person(to)?.role !== "bd") return false;
      record({ kind: "prospect.reassigned", prospectId, from: p.advisor, to, reason: reason.trim(), by });
      return true;
    },
    /**
     * A dropped lead back in discussion with whoever holds it: its advisor, the Business Head
     * (when it calls back and its executive is out, F51), or the admin.
     */
    reopenProspect: (prospectId: string, by: PersonId = actorFor("businessHead"), note?: string): boolean => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status !== "dropped" || (p.advisor !== by && !f.isBusinessHead(by) && f.person(by)?.role !== "admin")) return false;
      record({ kind: "prospect.reopened", prospectId, note: note?.trim() || undefined, by });
      // Its executive has left (deactivated): the lead comes back with whoever reopened it, or
      // the Business Head when the admin did, so it is on someone's Today (F51).
      if (f.person(p.advisor)?.active === false) {
        const to =
          f.person(by)?.role === "bd" && f.person(by)?.active !== false ? by : f.people.find((x) => x.active !== false && x.role === "bd" && f.isBusinessHead(x.id))?.id;
        if (to && to !== p.advisor) record({ kind: "prospect.reassigned", prospectId, from: p.advisor, to, reason: "Reopened after its executive left", by });
      }
      return true;
    },
    /** The prospect paid the sign-up: they move to onboarding, on the first blank draft, pre-filled from the enquiry. */
    convertProspect: (
      prospectId: string,
      signUp: { amount: number; on: string; reference: string },
      by: PersonId = actorFor("businessHead"),
    ): ConvertResult => {
      const f = firm();
      const p = f.prospect(prospectId);
      if (!p || p.status !== "active") return { ok: false, reason: "not-active" };
      // Every sign-up gets its own new draft, filled in from the enquiry: no slots, no waiting.
      const draftId = nextId("draft");
      record({ kind: "draft.created", draftId, prospectId, by });
      record({ kind: "prospect.converted", prospectId, draftId, signUp, by });
      return { ok: true, draftId };
    },

    // ---- Onboarding drafts and a rate below the spec sheet ----

    /**
     * Saves one step of a draft (BD or the admin). The agreement (step 3) is refused while the
     * rate is below its spec sheet and not approved. A step 2 saved by the Business Head with a
     * rate below the sheet records his approval of it as well (his own rate): when the draft is
     * his, or when this save set the spec or the rate. Saving an executive's draft for another
     * field leaves her rate to his Approve or Decline.
     */
    saveDraftStep: (draftId: DraftId, step: 1 | 2 | 3 | 4, data: Record<string, unknown>, by: PersonId = actorFor()): boolean => {
      const f = firm();
      const d = f.drafts.find((x) => x.id === draftId);
      const role = f.person(by)?.role;
      if (!d || d.opened || (role !== "bd" && role !== "admin") || headFromOtherTab(f, by)) return false;
      // An executive changes her own drafts only: another's (the Business Head's) is his to change.
      if (role === "bd" && d.by !== by && !f.isBusinessHead(by)) return false;
      if (step === 3 && d.rateApproval?.blocked) return false;
      if (step === 4 && draftTeamProblem(f, data)) return false;
      // Step 1: a client another BD person holds is theirs (the duplicate rule); the admin may go ahead.
      if (step === 1 && role !== "admin") {
        const owners = Array.isArray(data.owners) ? (data.owners as { phone?: string; email?: string }[]) : [{ phone: String(data.phone ?? ""), email: String(data.email ?? "") }];
        if (heldByAnother(f, owners, d.by, [`draft:${d.id}`, d.projectId, d.fromProspect?.prospectId])) return false;
      }
      // Step 1: one house a project code (layout, plot number, the first owner's initials).
      if (step === 1 && draftCodeTaken(f, d.id, data, null, true)) return false;
      const setsRate = step === 2 && (d.step2?.specId !== data.specId || d.step2?.rate !== data.rate);
      record({ kind: "draft.saved", draftId, step, data, by });
      if (step === 2 && f.isBusinessHead(by) && (f.isBusinessHead(d.by) || setsRate)) {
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
    /**
     * Opens the workspace of any draft (S4, C): steps 1 to 3 saved (`draft.canOpen`: an owner
     * named, the rate approved when below the sheet, everyone on a saved team still in their
     * place); the team (step 4) is optional. In one go it
     * opens the project (a new id unless the sample has one waiting), generates its plan from the
     * opening week, and makes a client sign-in and an invite link for each owner with an email.
     * Opened without step 4, the team and hours are the suggested ones (onboard-suggest.ts),
     * recorded as suggested until the Head Architect (or the admin) confirms them. Returns the project.
     */
    openWorkspace: (draftId: DraftId, by: PersonId = actorFor("businessHead")): ProjectId | null => {
      const f = firm();
      const d = f.drafts.find((x) => x.id === draftId);
      const role = f.person(by)?.role;
      if (!d || !d.canOpen) return null;
      if (role !== "bd" && role !== "admin") return null;
      // An owner's name is needed to open (it names the house and makes the code), though step 1
      // is saved without one: the draft says "Add the owner's name in step 1".
      const owners = ownersOfDraft(d);
      const named = (d.step1?.clients ?? []).filter((c) => c.trim());
      const clients = named.length > 0 ? named : owners.map((o) => o.name.trim());
      if (!d.ownerNamed || clients.length === 0) return null;
      if (draftCodeTaken(f, draftId, { layout: d.step1?.layout, plotNo: d.step1?.plotNo, clients }, projectOfDraft(draftId))) return null;
      const projectId = projectOfDraft(draftId) ?? nextId("project");
      const name = d.step1?.name || f.project(projectId)?.name || residenceName(clients[0]);
      // Already being built: the drawings for the stages already built were issued before the
      // portal (as a running project brings them), so no gate or upload is asked for them.
      let issuedDrawings: string[] | undefined;
      if (d.step1?.underWay) {
        const stages = f.workflow.stages;
        const inHand = stages.findIndex((s) => s.id === underWayStageFor(Number(d.step1?.paidUpTo ?? 0)).id);
        const built = new Set(stages.slice(0, Math.max(0, inHand)).flatMap((s) => s.tasks.map((t) => t.id)));
        issuedDrawings = f
          .drawingTemplate(d.step2?.category ?? "city-villa")
          .items.filter((item) => built.has(item.before))
          .map((item) => item.id);
      }
      // No team saved: the suggested one, unless the sample has this project waiting with its own team.
      const suggested = !d.step4?.head && !f.project(projectId)?.team.head ? suggestTeam(f, d).record : undefined;
      record({ kind: "workspace.opened", draftId, projectId, name, clients, issuedDrawings, suggested, by });
      // The plan at once (no "No plan" step): from the signing week, or, for a house already being
      // built, laid as the firm lays it so the stage in hand starts this week.
      const opened = firm().project(projectId);
      if (d.step1?.underWay && opened?.plan)
        record({ kind: "plan.generated", projectId, preStart: opened.plan.preStart, constructionStart: opened.plan.constructionStart, by });
      else record({ kind: "plan.generated", projectId, preStart: mondayOf(datePart(opened?.signedOn || stampNow())), by });
      inviteOwners(record, projectId, owners, by);
      return projectId;
    },
    /**
     * Discards a new client's draft before it opens (F51): its BD person, the Business Head or the
     * admin, with a reason. Not a draft from a lead's sign-up (that money is recorded) nor one the
     * sample keeps a house waiting for.
     */
    discardDraft: (draftId: DraftId, reason: string, by: PersonId = actorFor()): boolean => {
      const f = firm();
      const d = f.drafts.find((x) => x.id === draftId);
      const role = f.person(by)?.role;
      if (!d || d.opened || d.fromProspect || d.projectId || projectOfDraft(draftId) || !reason.trim()) return false;
      // Money recorded in step 3 (a sign-up with its reference) is never thrown away with the draft.
      if ((d.step3?.signUp?.amount ?? 0) > 0) return false;
      if (role !== "admin" && !(role === "bd" && (d.by === by || f.isBusinessHead(by)))) return false;
      record({ kind: "draft.discarded", draftId, reason: reason.trim(), by });
      return true;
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
      if (!v?.specId || v.sheetRate === null || !f.rateActions(draftId, by).approve || headFromOtherTab(f, by)) return false;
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
      if (!v?.specId || v.sheetRate === null || !note.trim() || !f.rateActions(draftId, by).decline || headFromOtherTab(f, by))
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
    raiseChangeRequest: (projectId: ProjectId, stage: StageKey, input: StageRequestInput, by: PersonId = clientActorFor(projectId)): string | null => {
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
      by: PersonId = clientActorFor(projectId),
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
    settleEscalation: (requestId: string, note: string, waived: boolean, by: PersonId = actorFor("businessHead")): boolean => {
      const r = request(requestId);
      if (!r?.escalation?.open) return false;
      record({ kind: "client-request.settled", projectId: r.projectId, requestId, note: note.trim(), waived, by });
      return true;
    },
    approveFee: (requestId: string, by: PersonId = clientActorFor(request(requestId)?.projectId ?? "")): boolean => {
      const r = request(requestId);
      if (r?.fee?.state !== "with-client") return false;
      record({ kind: "fee.approved", projectId: r.projectId, requestId, by });
      return true;
    },
    declineFee: (requestId: string, reason?: string, by: PersonId = clientActorFor(request(requestId)?.projectId ?? "")): boolean => {
      const r = request(requestId);
      if (r?.fee?.state !== "with-client") return false;
      record({ kind: "fee.declined", projectId: r.projectId, requestId, reason: reason?.trim() || undefined, by });
      return true;
    },
    /** Finance raises the invoice; returns its number. */
    billFee: (requestId: string, by: PersonId = actorFor("accountant")): string | null => {
      const f = firm();
      const r = f.clientRequest(requestId);
      if (r?.fee?.state !== "approved") return null;
      const invoiceNo = f.nextFeeInvoiceNo;
      record({ kind: "fee.billed", projectId: r.projectId, requestId, invoiceNo, by });
      return invoiceNo;
    },
    /** The money is in; hours bought join the project's pool. */
    receiveFee: (requestId: string, reference: string, on: string = today(), by: PersonId = actorFor("accountant")): boolean => {
      const r = request(requestId);
      if (r?.fee?.state !== "billed") return false;
      record({ kind: "fee.received", projectId: r.projectId, requestId, reference: reference.trim(), on, by });
      return true;
    },
    /** Admin, in Setup: the architect fee an hour (before GST) and the least hours a design change costs. */
    setFeeRule: (ratePerHour: number, minChangeHours: number, reason?: string, by: PersonId = actorFor("admin")): boolean => {
      if (!(ratePerHour > 0) || !(minChangeHours >= 0)) return false;
      record({ kind: "fee-rule.set", ratePerHour: Math.round(ratePerHour), minChangeHours, reason: reason?.trim() || undefined, by });
      return true;
    },

    /** The client answers the NPS question (0 to 10) for the point waiting, or the one given. */
    answerNps: (projectId: ProjectId, score: number, comment?: string, milestone?: number, by: PersonId = clientActorFor(projectId)): boolean => {
      const point = milestone ?? firm().npsAsk(projectId)?.milestone;
      if (point === undefined || !(score >= 0 && score <= 10)) return false;
      record({ kind: "nps.answered", projectId, score: Math.round(score), comment: comment?.trim() || undefined, milestone: point, by });
      return true;
    },

    /** The Project Head invites an architect onto a project; they accept with assignArchitect(..., themselves). */
    inviteArchitect: (projectId: ProjectId, personId: PersonId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const team = f.architectTeam(projectId);
      if (!managesArchitects(f, projectId, by)) return false;
      if (team.members.some((m) => m.personId === personId) || team.head === personId) return false;
      record({ kind: "project.architect-invited", projectId, personId, note: note?.trim() || undefined, by });
      return true;
    },
    assignArchitect: (projectId: ProjectId, personId: PersonId, by: PersonId): boolean => {
      const f = firm();
      const team = f.architectTeam(projectId);
      // The house's Project Head, the Head Architect or the admin; or the architect taking up his own invitation.
      const accepting = by === personId && team.members.some((m) => m.personId === personId && m.state === "invited") && staffTab(f, by);
      if (!accepting && !managesArchitects(f, projectId, by)) return false;
      if (team.members.some((m) => m.personId === personId && m.state === "assigned")) return false;
      record({ kind: "project.architect-assigned", projectId, personId, by });
      return true;
    },
    /** Takes an architect off a project, or withdraws (or declines) an invitation. */
    removeArchitect: (projectId: ProjectId, personId: PersonId, by: PersonId, reason?: string): boolean => {
      const f = firm();
      const team = f.architectTeam(projectId);
      // The house's Project Head, the Head Architect or the admin; or the architect declining his own invitation.
      const declining = by === personId && team.members.some((m) => m.personId === personId && m.state === "invited") && staffTab(f, by);
      if (!declining && !managesArchitects(f, projectId, by)) return false;
      if (!team.members.some((m) => m.personId === personId)) return false;
      record({ kind: "project.architect-removed", projectId, personId, reason: reason?.trim() || undefined, by });
      if (!declining) passLeaversTasks(record, projectId, [personId], reason?.trim() || "Taken off the project", by);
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
  /** A client of this project, decided by who she is, not her name (client-match.ts). */
  const isClientOf = (projectId: ProjectId, by: PersonId) => firm().isClientOf(projectId, by);
  /** An item at nil would reach the client as "₹0": a revised pricing moves on only with every item priced. */
  const unpriced = (r: { addOns: { amount: number }[] }) => r.addOns.some((a) => !(a.amount > 0));
  return {
    /** Admin, in Setup: a master sheet's rate per sq ft before GST. Projects keep the rate they signed at. */
    setSpecRate: (specId: SpecId, rate: number, reason?: string, by: PersonId = actorFor("admin")): boolean => {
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
      by: PersonId = actorFor("admin"),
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
      by: PersonId = actorFor("admin"),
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
    removeSpecLine: (specId: SpecId, lineId: string, reason: string, by: PersonId = actorFor("admin")): boolean => {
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
    setRackRate: (rateId: RackRateId, field: RackRateField, value: number | null, reason?: string, by: PersonId = actorFor("admin")): boolean => {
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
      if (headFromOtherTab(f, by)) return false;
      record({ kind: "revised-pricing.sent", projectId, pricingId: r.id, value: r.next.amount, note: note?.trim() || undefined, by });
      return true;
    },
    /** The Business Head approves a submitted one: it goes to the client now, with the executive's line. `note` stays with staff. */
    headApproveRevisedPricing: (projectId: ProjectId, by: PersonId, note?: string): boolean => {
      const f = firm();
      const r = f.revisedPricingFor(projectId);
      if (!r || !f.pricingActions(projectId, by).approve || unpriced(r) || headFromOtherTab(f, by)) return false;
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
      if (!r || !note.trim() || !f.pricingActions(projectId, by).decline || headFromOtherTab(f, by)) return false;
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
    approveRevisedPricing: (projectId: ProjectId, options: { note?: string; schedule?: boolean } = {}, by: PersonId = clientActorFor(projectId)): boolean => {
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
    returnRevisedPricing: (projectId: ProjectId, type: "question" | "change", note: string, by: PersonId = clientActorFor(projectId)): boolean => {
      const r = firm().revisedPricingFor(projectId);
      if (r?.state !== "sent" || !note.trim() || !isClientOf(projectId, by)) return false;
      record({ kind: "revised-pricing.returned", projectId, pricingId: r.id, type, note: note.trim(), by });
      return true;
    },
    /** The client approves the new payment schedule, once the pricing is approved. */
    approveRevisedSchedule: (projectId: ProjectId, by: PersonId = clientActorFor(projectId)): boolean => {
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
  | { ok: false; reason: "empty" | "not-on-project" | "too-many" | "bad-image" | "full" | "not-allowed" };

/** The words for a refused post, for the composer. */
export const CHAT_POST_ERROR_WORDS: Record<Exclude<ChatPostResult, { ok: true }>["reason"], string> = {
  "not-allowed": "This chat is for the client, the architects, BD and the office",
  empty: "Write a message or add a photo",
  "not-on-project": "Not your project",
  "too-many": `Up to ${CHAT_IMAGES_PER_POST} photos at a time`,
  "bad-image": "Could not use that photo",
  full: "No room for more photos in this browser tab",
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
    addChatPost: (projectId: ProjectId, input: ChatPostInput, viewer: PersonId): ChatPostResult => {
      const f = firm();
      // Never in someone else's name: the admin only from a staff screen, never as the client; and
      // a post is words she wrote, so it goes in her own name, not the one whose screen she views (F53).
      if (!actsAsSignedIn(getDemoSnapshot(), viewer)) return { ok: false, reason: "not-allowed" };
      const by = adminVia(getDemoSnapshot(), viewer) ?? viewer;
      const me = f.person(by);
      const text = input.text?.trim() ?? "";
      const photos = input.photos ?? [];
      const images = input.images ?? [];
      const files = (input.files ?? []).map((name) => name.trim()).filter(Boolean);
      if (!f.project(projectId) || !me || (me.role === "client" && !f.isClientOf(projectId, by))) return { ok: false, reason: "not-on-project" };
      // Only business development, the house's own architects and its client post in the client
      // chat (D9; 19 Dec: the admin reads it): an architect who is not on the house may not post
      // in its chat (F58).
      if (!postsInClientChat(me.role) || !seesClientChat(by, projectId, f)) return { ok: false, reason: "not-allowed" };
      const snapshot = getDemoSnapshot();
      const events = snapshot.events;
      const problem = chatContentProblem(snapshot, { text, photos, images, files });
      if (problem) return { ok: false, reason: problem };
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
      if (!d || !f.canUploadDrawing(d.id, by) || !staffTab(f, by)) return null;
      const rev = d.rev + 1;
      const file = input.file?.trim() || `${d.sheet} rev ${rev}.pdf`;
      const note = input.note?.trim() || undefined;
      // A flag waiting on the architect: this revision answers it and it goes back to the Project
      // Manager. Only someone who may answer the Project Manager's flag uploads over it (never the
      // Head Architect on another's drawing: he watches flags, he does not answer them). An older
      // "late" flag is answered by the upload itself, which anyone who may upload makes.
      if (d.openFlag?.state === "with-architect" && d.openFlag.kind !== "late" && !f.canAnswerFlag(d.openFlag.id, by)) return null;
      if (d.openFlag?.state === "with-architect")
        record({ kind: "drawing.rectified", projectId: d.projectId, drawingId: d.id, flagId: d.openFlag.id, rev, file, note, by });
      else record({ kind: "drawing.uploaded", projectId: d.projectId, drawingId: d.id, rev, file, note, by });
      return rev;
    },
    /**
     * The house's Project Manager accepts the latest revision in the app ("Accept"): only this
     * opens the work it is needed for. Also closes a flag the architect answered with a reply.
     */
    receiveDrawing: (drawingId: string, by: PersonId): boolean => {
      const f = firm();
      const d = f.drawing(drawingId);
      // From his own tab, the Project Manager's or the admin's: nobody else accepts for the site.
      if (!d || !f.canReceiveDrawing(d.id, by) || !siteActorTab(f, by)) return false;
      record({ kind: "drawing.received", projectId: d.projectId, drawingId: d.id, rev: d.rev, by });
      return true;
    },
    /**
     * The house's Project Manager flags a drawing back to its architect: an error or a detail
     * missing ("error" | "missing"; "late" is no longer offered: the site chases instead), with
     * a comment, on an uploaded revision. One open flag a drawing (he may flag again once the
     * architect answered). Returns its id.
     */
    flagDrawing: (drawingId: string, flag: DrawingFlagKind, note: string, by: PersonId): string | null => {
      const f = firm();
      const d = f.drawing(drawingId);
      if (!d || !note.trim() || !PM_FLAG_KINDS.includes(flag) || !f.canFlagDrawing(d.id, by) || !siteActorTab(f, by)) return null;
      if (d.rev === 0) return null;
      const flagId = f.nextFlagId;
      record({ kind: "drawing.flagged", projectId: d.projectId, drawingId: d.id, flagId, flag, note: note.trim(), rev: d.rev, by });
      return flagId;
    },
    /** Older screens' answer to a flag: the drawing's architect (or the Project Head, Head Architect, admin) accepts it as an error to correct, or closes it as not one (with a note). */
    answerFlag: (flagId: string, answer: "accept" | "close", note: string, by: PersonId): boolean => {
      const f = firm();
      const flag = f.drawingFlags.find((x) => x.id === flagId);
      if (!flag || !f.canAnswerFlag(flagId, by) || !staffTab(f, by) || (answer === "close" && !note.trim())) return false;
      record({ kind: "drawing.flag-answered", projectId: flag.projectId, drawingId: flag.drawingId, flagId, answer, note: note.trim() || undefined, by });
      return true;
    },
    /** The architect answers a flag with a reply instead of a new revision: it goes back to the Project Manager to accept or flag again. */
    replyToFlag: (flagId: string, note: string, by: PersonId = actorFor("headArchitect")): boolean => {
      const f = firm();
      const flag = f.drawingFlags.find((x) => x.id === flagId);
      if (!flag || !note.trim() || note.trim().length > INSTRUCTION_TEXT_MAX || !f.canReplyFlag(flagId, by) || !staffTab(f, by)) return false;
      // A drawing with no revision yet (an older "late" flag) is answered by uploading it: a reply
      // would hand it to the Project Manager with nothing to accept or flag again.
      if ((f.drawing(flag.drawingId)?.rev ?? 0) === 0) return false;
      record({ kind: "drawing.flag-replied", projectId: flag.projectId, drawingId: flag.drawingId, flagId, note: note.trim(), by });
      return true;
    },
    /**
     * A query on a drawing, a reply to one, or a chase ("chase": the site, a drawing not uploaded
     * and due within five days or late; its words may be empty). By the site people and the
     * architects on the house, and the admin. Returns the comment's id.
     */
    commentDrawing: (drawingId: string, text: string, kind: DrawingCommentKind, by: PersonId = actorFor()): string | null => {
      const f = firm();
      const d = f.drawing(drawingId);
      const words = text.trim();
      if (!d || !staffTab(f, by) || words.length > INSTRUCTION_TEXT_MAX) return null;
      if (kind === "chase" ? !f.canChaseDrawing(d.id, by) : !words || !f.canCommentDrawing(d.id, by)) return null;
      const commentId = f.nextCommentId;
      record({ kind: "drawing.comment", projectId: d.projectId, drawingId: d.id, commentId, type: kind, text: words, by });
      return commentId;
    },
    /**
     * The person who asked a question on a drawing has opened it with the reply in view: the
     * row that told them of the answer clears. Recorded only while a reply of theirs is still
     * unread, so it is safe to call each time the drawing is shown (as readSiteChange). A
     * marker, not a step: no pause, never in the record.
     */
    seeDrawing: (drawingId: string, by: PersonId): void => {
      const f = firm();
      const d = f.drawing(drawingId);
      if (!d || !staffTab(f, by) || !d.answers.some((a) => a.to === by)) return;
      record({ kind: "drawing.seen", projectId: d.projectId, drawingId: d.id, by });
    },

    /** Admin, in Setup: a drawing added to a project type's list. Projects opened later get it. Returns its id. */
    addTemplateDrawing: (category: CategoryId, input: TemplateDrawingInput, reason?: string, by: PersonId = actorFor("admin")): string | null => {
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
    editTemplateDrawing: (category: CategoryId, itemId: string, patch: DrawingTemplatePatch, reason?: string, by: PersonId = actorFor("admin")): boolean => {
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
    removeTemplateDrawing: (category: CategoryId, itemId: string, reason: string, by: PersonId = actorFor("admin")): boolean => {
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
    setDrawingDays: (category: CategoryId, itemId: string, days: Partial<BandDays>, reason?: string, by: PersonId = actorFor("admin")): boolean => {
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
    setDrawingLeadDays: (category: CategoryId, itemId: string | null, days: number | null, by: PersonId = actorFor("admin")): boolean => {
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
      // Nothing moves on a stage on hold (Poetry, 19 Dec).
      if (stage?.onHold) return false;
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

/**
 * `reason` keeps the older two words (screens read them); `problem` says the whole reason, "on-hold"
 * included (a client change or a stop or hold order holds the stage): COMPLETE_STAGE_PROBLEM_WORDS in role-screen.ts.
 */
type CompleteStageResult = { ok: true } | { ok: false; reason: "not-allowed" | "not-open"; problem: CompleteProblem };
type ReopenStageResult = { ok: true } | { ok: false; problem: ReopenProblem };
type StageOrderResult = { ok: true; no: string } | { ok: false; reason: StageOrderProblem };
type ProgressResult = { ok: true; id: string } | { ok: false; reason: ProgressProblem };
/** A close-out act: `reason` reads through CLOSE_OUT_PROBLEM_WORDS (close-out.ts), with no money in the words. */
type CloseOutResult = { ok: true } | { ok: false; reason: CloseOutProblem };

/**
 * Whether this tab may act for `by` on a site: signed in as him, as the Project Manager or the
 * admin, or not signed in at all. Any other
 * login, a site engineer's, an architect's, procurement's, accounts', business development's or
 * a client's, never acts on a site as someone else, whatever screen asked.
 */
function siteActorTab(f: Firm, by: PersonId): boolean {
  if (switchedOff(f, by)) return false;
  const me = sessionPersonOf(getDemoSnapshot().session);
  if (!me || me === by) return true;
  return f.isProjectManager(me) || f.person(me)?.role === "admin";
}

/**
 * Whether this tab may act as `by` on the staff side: signed in as him, as the admin, or not
 * signed in at all. Nobody else's tab writes as another member of the staff.
 */
function staffTab(f: Firm, by: PersonId): boolean {
  if (switchedOff(f, by)) return false;
  const me = sessionPersonOf(getDemoSnapshot().session);
  if (!me || me === by) return true;
  return f.person(me)?.role === "admin";
}

/**
 * Whether `by` may change a house's architects (invite, assign, take off): its Project Head, the
 * Head Architect or the admin, and only from a tab that may act as him.
 */
function managesArchitects(f: Firm, projectId: ProjectId, by: PersonId): boolean {
  const team = f.architectTeam(projectId);
  const may = by === team.head || f.isHeadArchitect(by) || f.person(by)?.role === "admin";
  return may && staffTab(f, by);
}

/**
 * Whether `by` may act on the site from this tab: the Project Manager on any site, a site
 * engineer on the sites he is on, and only from a tab that may act for him (siteActorTab).
 */
function siteTab(f: Firm, projectId: ProjectId, by: PersonId): boolean {
  return f.mayActOnSite(projectId, by) && siteActorTab(f, by);
}

/** What a PO link carries from the form: the PO without its time, which the writer stamps. */
export type PoInput = Omit<PoSeed, "at" | "by">;
/** A receipt from the stage's Money tab: the amount with GST, when, from whom and the bank reference. */
export type ReceiptInput = { projectId: ProjectId; n: number; amount: number; source: Receipt["source"]; reference: string; on: string };
/** A vendor's bill: against a house and a stage (0 is before stage 1), before GST with the GST apart. */
export type BillInput = { projectId: ProjectId; n: number; vendorId: string; poNo?: string; billNo: string; amount: number; gst: number; on: string };

/**
 * Procurement's and the accountant's writers (Poetry, 19 Dec), each with its guard (the same rule
 * guardedRecord applies to the raw event): Mark seen and Link PO only on a request the house's
 * Project Manager checked, by someone who buys for the house; the green signal once the
 * instalment is in full; receipts, letters and bills by the books. Handlers and pause commits only.
 */
function procurementWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  return {
    /** "Mark seen" on a checked request: the site's ladder moves to Accepted. */
    markRequestSeen: (no: string, by: PersonId = actorFor("procurementLead")): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !maySeeRequest(f, no, by)) return false;
      record({ kind: "request.seen", no, by });
      return true;
    },
    /** "Link PO": the Zoho PO for (part of) a checked request, from a vendor in the book, at most what is approved and not yet ordered. */
    linkPo: (po: PoInput, by: PersonId = actorFor("procurementLead")): boolean => {
      const f = firm();
      const full = { ...po, no: po.no.trim(), by };
      if (!staffTab(f, by) || !mayLinkPo(f, full, by)) return false;
      record({ kind: "po.linked", po: { ...full, at: stampNow() }, by });
      return true;
    },
    /** "Give green signal": instalment n is in full, so stage n may start on site (once the stage before is complete). */
    giveGreenSignal: (projectId: ProjectId, n: number, by: PersonId = actorFor("procurementLead")): boolean => {
      const f = firm();
      if (!staffTab(f, by) || f.greenSignalProblem(projectId, n, by) !== null) return false;
      record({ kind: "stage.cleared", projectId, n, by });
      return true;
    },
    /** "Confirm receipt": money in for an instalment, at most what is left. In full, its stage then waits for the green signal. */
    recordReceipt: (input: ReceiptInput, by: PersonId = actorFor("accountant")): boolean => {
      const f = firm();
      const receipt: Receipt = {
        id: `r-live-${getDemoSnapshot().events.length + 1}`,
        projectId: input.projectId,
        n: input.n,
        amount: Math.round(input.amount),
        source: input.source,
        reference: input.reference.trim(),
        on: input.on,
        by,
      };
      if (!staffTab(f, by) || !mayRecordReceipt(f, receipt, by)) return false;
      record({ kind: "receipt.recorded", receipt, by });
      return true;
    },
    /** "Raise letter": the demand letter for an instalment whose work is done, with the next letter number. */
    raiseLetter: (projectId: ProjectId, n: number, by: PersonId = actorFor("accountant")): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !mayRaiseLetter(f, projectId, n, by)) return false;
      record({ kind: "payment.raised", projectId, n, letterNo: f.nextLetterNo, by });
      return true;
    },
    /** "Enter bill": a vendor's bill against a house and a stage, moving its PO from on order to spent. */
    enterBill: (input: BillInput, by: PersonId = actorFor("accountant")): boolean => {
      const f = firm();
      const bill = { ...input, billNo: input.billNo.trim(), amount: Math.round(input.amount), gst: Math.round(input.gst), poNo: input.poNo || undefined };
      if (!staffTab(f, by) || !mayEnterBill(f, bill, by)) return false;
      record({ kind: "bill.entered", ...bill, by });
      return true;
    },
    /** "Book crew": the crew or contractor for a work order the site asked for, by its procurement. */
    bookCrew: (workOrderId: string, crew: string, by: PersonId = actorFor("procurementLead")): boolean => {
      const f = firm();
      const order = f.workOrders.find((w) => w.id === workOrderId);
      if (!order || !staffTab(f, by)) return false;
      const booking = { projectId: order.projectId, workOrderId, crew: crew.trim() };
      if (!mayBookCrew(f, booking, by)) return false;
      record({ kind: "work-order.booked", ...booking, by });
      return true;
    },
    /** The areas a vendor serves (Vendors page): the procurement lead or the accountant. */
    setVendorAreas: (vendorId: string, areas: string[], by: PersonId = actorFor("procurementLead")): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !maySetVendorAreas(f, vendorId, areas, by)) return false;
      record({ kind: "vendor.areas-set", vendorId, areas: cleanAreas(areas), by });
      return true;
    },
  };
}

/** The site writers: each checks the stage board as it stands, records one event and says what happened. Handlers only. */
function siteWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  return {
    /** Whether `by` may act on this site from this tab (complete its stage, order for it, post its week). */
    mayActOnSite: (projectId: ProjectId, by: PersonId): boolean => siteTab(firm(), projectId, by),
    /** "Send work order": a crew or service for a site task, by someone on its site; never while its stage is on hold. */
    askCrew: (order: { projectId: ProjectId; taskId: string; trade: string; days: number; startOn: string }, by: PersonId = actorFor("projectManager")): boolean => {
      const f = firm();
      const asked = { projectId: order.projectId, taskId: order.taskId, trade: order.trade.trim(), days: order.days, startOn: order.startOn };
      if (!staffTab(f, by) || !mayAskCrew(f, asked, by)) return false;
      record({ kind: "work-order.requested", ...asked, by });
      return true;
    },
    /**
     * "Order 0418 received" (F15): one order of a request, written and not yet received, by someone
     * on the house's site, or by finance or the admin. Without `po` (finance's "Mark delivered"),
     * every order written by then.
     */
    receiveOrder: (no: string, po: string | undefined, by: PersonId, lines?: { lineId: string; qty: number }[]): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !mayReceiveOrder(f, no, po, by)) return false;
      // "50 ordered, 40 delivered": the quantity that came, by line; none given is in full.
      const request = f.requests.find((r) => r.no === no);
      const given = (lines ?? []).filter((l) => request?.lines.some((x) => x.id === l.lineId));
      if (!given.every((l) => typeof l.qty === "number" && Number.isFinite(l.qty) && l.qty >= 0 && l.qty <= REQUEST_QTY_MAX)) return false;
      record({ kind: "request.delivered", no, ...(po !== undefined ? { po } : {}), ...(given.length > 0 ? { lines: given.map((l) => ({ lineId: l.lineId, qty: l.qty })) } : {}), by });
      return true;
    },
    /**
     * The house's Project Manager checks a site engineer's request (Poetry, 19 Dec): "Approve",
     * with any quantity he changed (by line) and a note. Only then does procurement see it.
     */
    approveRequest: (no: string, lines?: { lineId: string; qty: number }[], note?: string, by: PersonId = actorFor("projectManager")): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !mayCheckRequest(f, no, by, lines)) return false;
      const request = f.requests.find((r) => r.no === no);
      // Only the quantities he changed are written down.
      const changed = (lines ?? []).filter((l) => request?.lines.find((x) => x.id === l.lineId)?.qty !== l.qty).map((l) => ({ lineId: l.lineId, qty: l.qty }));
      record({ kind: "request.approved", no, ...(changed.length > 0 ? { lines: changed } : {}), ...(note?.trim() ? { note: note.trim().slice(0, 400) } : {}), by });
      return true;
    },
    /** "Send back", with a note (needed): final, the engineer raises a new request. */
    returnRequest: (no: string, note: string, by: PersonId = actorFor("projectManager")): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !mayCheckRequest(f, no, by) || !note?.trim()) return false;
      record({ kind: "request.returned", no, note: note.trim().slice(0, 400), by });
      return true;
    },
    /**
     * "Escalate" a checked request procurement has not ordered: its raiser or the house's Project
     * Manager, a day after the check with nobody seeing it or when it is needed within three
     * days, once a day at most. It reaches the procurement lead and the house's buyer at the top of Today.
     */
    escalateRequest: (no: string, note?: string, by: PersonId = actorFor()): boolean => {
      const f = firm();
      if (!staffTab(f, by) || !f.mayEscalate(no, by)) return false;
      record({ kind: "request.escalated", no, ...(note?.trim() ? { note: note.trim().slice(0, 400) } : {}), by });
      return true;
    },
    /** Whether `by` records this house's close-out from this tab: its Project Manager or the admin, in their own tab (or the admin's). */
    mayCloseOut: (projectId: ProjectId, by: PersonId): boolean => {
      const f = firm();
      return f.canCloseOut(projectId, by) && staffTab(f, by);
    },
    /**
     * "Final inspection done", after stage 10 (close-out.inspected): the day it was done (from the
     * day the last stage was completed to today) and, when the completion certificate (NOC) is
     * received, its file name. By the house's Project Manager or the admin. It closes the plan's
     * final inspection, and from then on no weekly photos are asked for.
     */
    recordFinalInspection: (projectId: ProjectId, input: { on: string; certificate?: string }, by: PersonId): CloseOutResult => {
      const f = firm();
      const view = f.closeOut(projectId);
      if (!view) return { ok: false, reason: "not-found" };
      if (!staffTab(f, by)) return { ok: false, reason: "not-allowed" };
      const problem = f.inspectionProblem(projectId, by);
      if (problem) return { ok: false, reason: problem };
      const on = input.on ?? "";
      if (!isCloseOutDay(on) || on > today() || (view.inspectionFrom !== null && on < view.inspectionFrom)) return { ok: false, reason: "date" };
      const certificate = input.certificate?.trim() ?? "";
      if (certificate.length > CLOSE_OUT_FILE_MAX) return { ok: false, reason: "file" };
      record({ kind: "close-out.inspected", projectId, on, ...(certificate ? { certificate } : {}), by });
      return { ok: true };
    },
    /**
     * "Hand over" (close-out.handed-over): the day the house was handed to the client (from the
     * day of the inspection recorded here to today). Refused until the final inspection is recorded and every
     * instalment is received ("office": the site reads "Waiting for the office"). It closes the
     * plan and marks the house Handed over.
     */
    handOver: (projectId: ProjectId, input: { on: string }, by: PersonId): CloseOutResult => {
      const f = firm();
      const view = f.closeOut(projectId);
      if (!view) return { ok: false, reason: "not-found" };
      if (!staffTab(f, by)) return { ok: false, reason: "not-allowed" };
      const problem = f.handoverProblem(projectId, by);
      if (problem) return { ok: false, reason: problem };
      const on = input.on ?? "";
      if (!isCloseOutDay(on) || on > today() || (view.handoverFrom !== null && on < view.handoverFrom)) return { ok: false, reason: "date" };
      record({ kind: "close-out.handed-over", projectId, on, by });
      return { ok: true };
    },
    /**
     * Marks the site's open stage complete (stage.done): it turns orange, the next instalment
     * falls due, and the next stage opens once that instalment is recorded in full and
     * procurement gives the green signal (Poetry, 19 Dec). Refused
     * for anyone who may not act on the site, and for any stage but the open one. The photos of
     * the finished work are the stage's newest week in Progress: with none named here, the
     * record keeps that week's drawn tiles, and the thread shows its pictures. The button's
     * checks are the writer's too (audit F39): no drawing its work waits on, the work at 100%
     * (or every task done), the stage's photos posted, and a note of what was finished.
     */
    completeStage: (projectId: ProjectId, n: number, input: { note?: string; photos?: PhotoKind[] }, by: PersonId): CompleteStageResult => {
      const f = firm();
      if (!siteTab(f, projectId, by)) return { ok: false, reason: "not-allowed", problem: "not-allowed" };
      // Held by a client change still open, or by a stop, hold or pause order (12 Dec); then the checks.
      const problem = f.completeStageProblem(projectId, n, by);
      if (problem) return { ok: false, reason: problem === "not-allowed" ? "not-allowed" : "not-open", problem };
      if (!input.note?.trim()) return { ok: false, reason: "not-open", problem: "note" };
      const week = f.weeklyProgress(projectId).entries.find((e) => e.stage === n);
      const photos = input.photos ?? week?.photos.slice(0, 3) ?? [];
      record({ kind: "stage.done", projectId, n, note: input.note.trim(), photos: photos.slice(0, 6), by });
      return { ok: true };
    },
    /**
     * Reopens a stage marked complete by slip (stage.reopened, audit F39): the house's Project
     * Manager (or the admin), with a reason, until the next instalment's letter is raised and
     * while the next stage is still locked. The stage reads open again everywhere.
     */
    reopenStage: (projectId: ProjectId, n: number, note: string, by: PersonId): ReopenStageResult => {
      const f = firm();
      if (!staffTab(f, by)) return { ok: false, problem: "not-allowed" };
      const problem = f.reopenStageProblem(projectId, n, by);
      if (problem) return { ok: false, problem };
      if (!note.trim()) return { ok: false, problem: "note" };
      record({ kind: "stage.reopened", projectId, n, note: note.trim().slice(0, 400), by });
      return { ok: true };
    },
    /**
     * Orders for the open stage (Poetry, 19 Dec): a site engineer from the stage's Regular and
     * Add-on lists, the house's Project Manager anything in the catalogue as well ("Something
     * else"); each line with a quantity (lines at 0 dropped, at most 1,00,000), needed by a day at
     * least the lead days away; never on a stage on hold. It is raised as a material request (the
     * next MR number), tagged with the stage and the engineer. A site engineer's goes to the
     * house's Project Manager to check; his own goes straight to procurement. With no signal it
     * is saved and sent when the signal is back.
     */
    orderStageMaterials: (projectId: ProjectId, given: StageOrderLine[], neededBy: string, by: PersonId, note?: string): StageOrderResult => {
      const f = firm();
      if (!siteTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const lines = given.filter((l) => !(typeof l.qty === "number" && l.qty === 0));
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
          unit: [...list.lines, ...list.addons].find((x) => x.material === line.material)?.unit ?? f.catalogue.find((c) => c.id === line.material)?.unit ?? "",
        })),
        ...(note?.trim() ? { note: note.trim().slice(0, 400) } : {}),
        queued: getDemoSnapshot().offline ? true : undefined,
        taskId: task?.id,
        fromStage: true,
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

// ---- Client changes on site (site-changes.ts) ----

type SiteChangeResult = { ok: true; changeId: string; messageId?: string } | { ok: false; reason: SiteChangeProblem };

/**
 * The client change writers (D11): each checks the change as it stands and who may act, records one
 * event and says what happened. The client's from her own client tab only; the staff's from
 * their own tab or the admin's. Handlers and pause commits only.
 */
function siteChangeWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const refuse = (reason: SiteChangeProblem): SiteChangeResult => ({ ok: false, reason });
  /** The change, and whether `by` may do `action` on it from this tab. */
  const check = (id: string, action: SiteChangeAction, by: PersonId): { ok: true; f: Firm; c: NonNullable<ReturnType<Firm["siteChange"]>> } | { ok: false; reason: SiteChangeProblem } => {
    const f = firm();
    const c = f.siteChange(id);
    if (!c) return { ok: false, reason: "not-found" };
    const client = action === "withdraw" || action === "decide" || action === "pay";
    const tab = client ? ownClientTab(f, c.projectId, by) : staffTab(f, by);
    if (!tab) return { ok: false, reason: "not-allowed" };
    if (!f.siteChangeActor(id, action, by)) return { ok: false, reason: "not-allowed" };
    // The right person at the wrong moment: the change has moved on.
    if (!f.siteChangeRight(id, action, by)) return { ok: false, reason: "state" };
    return { ok: true, f, c };
  };
  const clientOf = (projectId: ProjectId) => clientActorFor(projectId);
  const clientOfChange = (id: string) => clientActorFor(firm().siteChange(id)?.projectId ?? "");
  return {
    /** May `by` do `action` on a change from this tab (show a button only when true). */
    maySiteChange: (id: string, action: SiteChangeAction, by: PersonId): boolean => check(id, action, by).ok,
    /** May the client raise a change on this stage from her tab (a building house, a construction stage not complete). */
    mayRaiseSiteChange: (projectId: ProjectId, n: number, by: PersonId = clientOf(projectId)): boolean => {
      const f = firm();
      return f.canRaiseSiteChange(projectId, n, by) && ownClientTab(f, projectId, by);
    },
    /**
     * The client asks for a change at a construction stage (the open one or a later one): what,
     * where, and one photo if she has one (made small with prepareChatImage). The stage is held,
     * the house's site people get a hold task, the architect and BD are told. Returns its id.
     */
    raiseSiteChange: (projectId: ProjectId, n: number, input: { what: string; where: string; photo?: ChatImage }, by: PersonId = clientOf(projectId)): SiteChangeResult => {
      const f = firm();
      if (!f.isClientOf(projectId, by) || !ownClientTab(f, projectId, by)) return refuse("not-allowed");
      if (!f.canRaiseSiteChange(projectId, n, by)) return refuse("stage");
      const what = input.what?.trim() ?? "";
      const where = input.where?.trim() ?? "";
      if (!what || what.length > SITE_CHANGE_LIMITS.what) return refuse("what");
      if (!where || where.length > SITE_CHANGE_LIMITS.where) return refuse("where");
      const photo = input.photo;
      if (photo) {
        if (!validChatImage(photo)) return refuse("photo");
        const snapshot = getDemoSnapshot();
        if (!chatImagesFit(snapshot.events, [photo]) || !chatRecordFits(JSON.stringify(snapshot).length, [photo])) return refuse("full");
      }
      const changeId = f.nextSiteChangeId;
      record({
        kind: "site-change.raised",
        projectId,
        changeId,
        n,
        what,
        where,
        ...(photo ? { photo: { name: photo.name, src: photo.src, width: photo.width, height: photo.height } } : {}),
        by,
      });
      return { ok: true, changeId };
    },
    /** The client withdraws her change, any time before she approves it. */
    withdrawSiteChange: (id: string, note?: string, by: PersonId = clientOfChange(id)): SiteChangeResult => {
      const r = check(id, "withdraw", by);
      if (!r.ok) return refuse(r.reason);
      record({ kind: "site-change.closed", projectId: r.c.projectId, changeId: id, outcome: "withdrawn", note: note?.trim() || undefined, by });
      return { ok: true, changeId: id };
    },
    /** The architect, BD (the house's contact or the Business Head) or the admin closes it with no change, with a note: while with the architect or the client. */
    closeSiteChange: (id: string, note: string, by: PersonId = actorFor()): SiteChangeResult => {
      const r = check(id, "close", by);
      if (!r.ok) return refuse(r.reason);
      const words = note?.trim() ?? "";
      if (!words || words.length > SITE_CHANGE_LIMITS.note) return refuse("note");
      record({ kind: "site-change.closed", projectId: r.c.projectId, changeId: id, outcome: "no-change", note: words, by });
      return { ok: true, changeId: id };
    },
    /**
     * The way out once the client approved a cost and before she marks it paid (link to send, to
     * pay): the admin, the Business Head or the house's Project Head cancels it with a note (she
     * never paid, or changed her mind). The hold clears, the site's hold task is lifted and the
     * cost leaves the Net cost. Once she marks it paid, procurement confirms the money or says it
     * was not received (changePaymentNotReceived), which puts it back here.
     */
    cancelSiteChange: (id: string, note: string, by: PersonId = actorFor()): SiteChangeResult => {
      const r = check(id, "cancel", by);
      if (!r.ok) return refuse(r.reason);
      const words = note?.trim() ?? "";
      if (!words || words.length > SITE_CHANGE_LIMITS.note) return refuse("note");
      record({ kind: "site-change.closed", projectId: r.c.projectId, changeId: id, outcome: "cancelled", note: words, by });
      return { ok: true, changeId: id };
    },
    /** The architect posts the summary and the revised cost before GST (0 when it costs nothing): it goes to the client. May be posted again while with her. */
    costSiteChange: (id: string, input: { summary: string; amount: number }, by: PersonId = actorFor()): SiteChangeResult => {
      const r = check(id, "cost", by);
      if (!r.ok) return refuse(r.reason);
      const summary = input.summary?.trim() ?? "";
      if (!summary || summary.length > SITE_CHANGE_LIMITS.summary) return refuse("summary");
      if (typeof input.amount !== "number" || !Number.isInteger(input.amount) || input.amount < 0 || input.amount > 100_000_000) return refuse("amount");
      record({ kind: "site-change.costed", projectId: r.c.projectId, changeId: id, summary, amount: input.amount, by });
      return { ok: true, changeId: id };
    },
    /** The client approves the cost (with a cost: the payment link comes next; none: the hold clears) or declines it (closed). */
    decideSiteChange: (id: string, decision: "approved" | "declined", note?: string, by: PersonId = clientOfChange(id)): SiteChangeResult => {
      const r = check(id, "decide", by);
      if (!r.ok) return refuse(r.reason);
      if (decision !== "approved" && decision !== "declined") return refuse("state");
      record({ kind: "site-change.decided", projectId: r.c.projectId, changeId: id, decision, note: note?.trim() || undefined, by });
      return { ok: true, changeId: id };
    },
    /** Procurement (the house's or the lead), accounts or the admin record that the payment link went to the client. No payment provider is called. */
    markChangeLinkSent: (id: string, input: { via: ChangeLinkVia; note?: string }, by: PersonId = actorFor("procurementLead")): SiteChangeResult => {
      const r = check(id, "link", by);
      if (!r.ok) return refuse(r.reason);
      if (!CHANGE_LINK_VIAS.includes(input.via)) return refuse("via");
      record({ kind: "site-change.link-sent", projectId: r.c.projectId, changeId: id, via: input.via, note: input.note?.trim() || undefined, by });
      return { ok: true, changeId: id };
    },
    /** The client says she has paid (an optional UTR or reference), as for an instalment. */
    markChangePaid: (id: string, ref?: string, by: PersonId = clientOfChange(id)): SiteChangeResult => {
      const r = check(id, "pay", by);
      if (!r.ok) return refuse(r.reason);
      record({ kind: "site-change.paid", projectId: r.c.projectId, changeId: id, ref: ref?.trim() || undefined, by });
      return { ok: true, changeId: id };
    },
    /** Procurement (or accounts, or the admin) confirms the money came in on `on` (no later than today, not before the change): the hold clears. */
    confirmChangePayment: (id: string, input: { on: string; ref?: string }, by: PersonId = actorFor("procurementLead")): SiteChangeResult => {
      const r = check(id, "confirm", by);
      if (!r.ok) return refuse(r.reason);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.on ?? "") || input.on > today() || input.on < datePart(r.c.raisedAt)) return refuse("date");
      record({ kind: "site-change.payment-confirmed", projectId: r.c.projectId, changeId: id, on: input.on, ref: input.ref?.trim() || undefined, by });
      return { ok: true, changeId: id };
    },
    /** Procurement (or accounts, or the admin) did not find the money she marked paid, with a note she reads: back to her to pay. */
    changePaymentNotReceived: (id: string, note: string, by: PersonId = actorFor("procurementLead")): SiteChangeResult => {
      const r = check(id, "not-received", by);
      if (!r.ok) return refuse(r.reason);
      const words = note?.trim() ?? "";
      if (!words || words.length > SITE_CHANGE_LIMITS.note) return refuse("note");
      record({ kind: "site-change.payment-not-received", projectId: r.c.projectId, changeId: id, note: words, by });
      return { ok: true, changeId: id };
    },
    /** The architect uploads the revised drawings or specs (file names, and the house's drawings it touches): the site's item turns green and work resumes. */
    reviseSiteChange: (id: string, input: { files: string[]; note: string; drawingIds?: string[] }, by: PersonId = actorFor()): SiteChangeResult => {
      const r = check(id, "revise", by);
      if (!r.ok) return refuse(r.reason);
      const files = (input.files ?? []).map((x) => x.trim()).filter(Boolean);
      const drawingIds = (input.drawingIds ?? []).filter((d) => r.f.drawing(d)?.projectId === r.c.projectId);
      // A file is needed: ticking a sheet alone lifts the hold with nothing on site to build from (audit F20).
      if (files.length === 0) return refuse("files");
      const note = input.note?.trim() ?? "";
      if (!note || note.length > SITE_CHANGE_LIMITS.note) return refuse("note");
      record({ kind: "site-change.revised", projectId: r.c.projectId, changeId: id, files, note, ...(drawingIds.length > 0 ? { drawingIds } : {}), by });
      return { ok: true, changeId: id };
    },
    /**
     * A staff person has read the messages on a change: the row saying someone answered them
     * clears. Recorded only when someone else wrote since they last read it, so it is safe to
     * call each time the messages are shown (as readThread). Not a step; never in the record.
     */
    readSiteChange: (id: string, by: PersonId): void => {
      const f = firm();
      const c = f.siteChange(id);
      if (!c || !staffTab(f, by) || f.person(by)?.role === "client") return;
      const last = c.reads.find((r) => r.by === by)?.at ?? "";
      if (!c.messages.some((m) => m.by !== by && m.at > last)) return;
      record({ kind: "site-change.read", projectId: c.projectId, changeId: id, by });
    },
    /** A staff message on a change (the site, the house's architects, BD, the admin), at any step. Never shown to the client. Returns the message's id. */
    messageSiteChange: (id: string, text: string, by: PersonId = actorFor()): SiteChangeResult => {
      const r = check(id, "message", by);
      if (!r.ok) return refuse(r.reason);
      const words = text?.trim() ?? "";
      if (!words || words.length > SITE_CHANGE_LIMITS.text) return refuse("text");
      const messageId = r.f.nextChangeMessageId;
      record({ kind: "site-change.message", projectId: r.c.projectId, changeId: id, messageId, text: words, by });
      return { ok: true, changeId: id, messageId };
    },
  };
}

// ---- Instructions to site (instructions.ts) ----

type InstructionResult = { ok: true; instructionId: string } | { ok: false; reason: InstructionProblem };

/** What an instruction carries: its kind, the words, a material change, and who it is for (the house's site people but the sender, by default). */
export type InstructionInput = { kind: SentInstructionKind; text: string; material?: InstructionMaterial; to?: PersonId[] };

/** The instruction writers (D13): each checks who may act and the instruction as it stands, records one event. Handlers only. */
function instructionWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const refuse = (reason: InstructionProblem): InstructionResult => ({ ok: false, reason });
  return {
    /** May `by` send an instruction on this house from this tab: its architects, the Head Architect, its Project Manager, the admin. */
    maySendInstruction: (projectId: ProjectId, by: PersonId = actorFor()): boolean => {
      const f = firm();
      return f.canSendInstruction(projectId, by) && staffTab(f, by);
    },
    /** Sends an instruction, a stop / pause / hold order or a material change for one stage to the house's site people. Returns its id. */
    sendInstruction: (projectId: ProjectId, n: number, input: InstructionInput, by: PersonId = actorFor()): InstructionResult => {
      const f = firm();
      if (!f.canSendInstruction(projectId, by) || !staffTab(f, by)) return refuse("not-allowed");
      if (!Number.isInteger(n) || n < 1 || n > 10) return refuse("stage");
      if (!SENT_INSTRUCTION_KINDS.includes(input.kind)) return refuse("kind");
      // An order holds work that may still move (audit F57): on a house being built, never on a stage already complete.
      if (ORDERS.has(input.kind)) {
        if (f.project(projectId)?.phase !== "building") return refuse("not-building");
        if (f.stageOf(projectId, n)?.state === "complete") return refuse("finished");
      }
      const text = input.text?.trim() ?? "";
      if (!text || text.length > INSTRUCTION_TEXT_MAX) return refuse("text");
      const may = f.instructionRecipients(projectId, by);
      const to = input.to && input.to.length > 0 ? [...new Set(input.to)] : may;
      if (to.length === 0 || !to.every((id) => may.includes(id))) return refuse("people");
      let material: InstructionMaterial | undefined;
      if (input.kind === "material") {
        const item = f.catalogue.find((c) => c.id === input.material?.material);
        if (!item || !input.material) return refuse("material");
        material = {
          material: item.id,
          ...(input.material.sub?.trim() ? { sub: input.material.sub.trim() } : {}),
          ...(input.material.from?.trim() ? { from: input.material.from.trim() } : {}),
          ...(input.material.to?.trim() ? { to: input.material.to.trim() } : {}),
        };
      }
      const instructionId = f.nextInstructionId;
      record({ kind: "instruction.sent", projectId, instructionId, n, type: input.kind, text, ...(material ? { material } : {}), to, by });
      return { ok: true, instructionId };
    },
    /** A recipient starts it, pauses it (a reason needed) or marks it done; a client change's hold too, once work resumes ("hold:<changeId>"). */
    setInstructionState: (id: string, state: "doing" | "paused" | "done", note?: string, by: PersonId = actorFor()): InstructionResult => {
      const f = firm();
      const x = f.instruction(id);
      if (!x) return refuse("not-found");
      if (!staffTab(f, by) || !x.to.includes(by)) return refuse("not-allowed");
      if (state === "paused" && !note?.trim()) return refuse("note");
      if ((note?.trim().length ?? 0) > INSTRUCTION_TEXT_MAX) return refuse("note");
      if (!f.canSetInstructionState(id, state, by)) return refuse("state");
      record({ kind: "instruction.state", projectId: x.projectId, instructionId: id, state, note: note?.trim() || undefined, by });
      return { ok: true, instructionId: id };
    },
    /** Lifts an order (or withdraws an instruction): the sender, the house's architects, its Project Manager, the admin. */
    liftInstruction: (id: string, note?: string, by: PersonId = actorFor()): InstructionResult => {
      const f = firm();
      const x = f.instruction(id);
      if (!x) return refuse("not-found");
      if (!staffTab(f, by) || !f.canLiftInstruction(id, by)) return refuse(x.state === "lifted" || x.state === "done" ? "state" : "not-allowed");
      record({ kind: "instruction.lifted", projectId: x.projectId, instructionId: id, note: note?.trim() || undefined, by });
      return { ok: true, instructionId: id };
    },
    /**
     * The site asks the architect something not about one drawing (audit F41): the house's
     * Project Manager or one of its site engineers, on one stage, to its Project Head.
     */
    askArchitect: (projectId: ProjectId, n: number, text: string, by: PersonId = actorFor()): InstructionResult => {
      const f = firm();
      if (!f.canAskArchitect(projectId, by) || !staffTab(f, by)) return refuse("not-allowed");
      if (!Number.isInteger(n) || n < 1 || n > 10) return refuse("stage");
      const words = text?.trim() ?? "";
      if (!words || words.length > INSTRUCTION_TEXT_MAX) return refuse("text");
      const instructionId = f.nextInstructionId;
      record({ kind: "instruction.sent", projectId, instructionId, n, type: "question", text: words, to: f.questionRecipients(projectId), by });
      return { ok: true, instructionId };
    },
    /** Answers a recipient's pause reason (its sender, F40) or the site's question (an architect on the house, F41). */
    answerInstruction: (id: string, note: string, by: PersonId = actorFor()): InstructionResult => {
      const f = firm();
      const x = f.instruction(id);
      if (!x) return refuse("not-found");
      const words = note?.trim() ?? "";
      if (!words || words.length > INSTRUCTION_TEXT_MAX) return refuse("text");
      if (!staffTab(f, by) || !f.canAnswerInstruction(id, by)) return refuse(x.state === "lifted" || (x.kind === "question" && x.state === "done") ? "state" : "not-allowed");
      record({ kind: "instruction.answered", projectId: x.projectId, instructionId: id, note: words, by });
      return { ok: true, instructionId: id };
    },
  };
}

// ---- The Projects page: a project handed down its line, and the Business Head's new leads ----

/** What the Assign control gets back: the record's words to show, or why not (DELEGATE_PROBLEM_WORDS). */
type DelegateResult = { ok: true; words: string } | { ok: false; reason: DelegateProblem };
type LeadProblem = "not-allowed" | "not-new" | "not-active" | "same";
type LeadResult = { ok: true } | { ok: false; reason: LeadProblem };

/**
 * After a project's architects change (Assign, or Take off on the Team tab), the open tasks there
 * of anyone who no longer holds the project are passed on (work.passed), so nothing stays with
 * someone who cannot open the house: the work tasks they were doing to the one junior left on it
 * (else to its Project Head); a standing consultation task, and the tasks they set there that
 * wait on their review, to its Project Head. A task handed in stays with whoever did it. The
 * Head Architect, who holds every house, keeps his. Call after the team change is recorded.
 */
function passLeaversTasks(record: (event: NewEvent) => void, projectId: ProjectId, before: PersonId[], reason: string, by: PersonId): void {
  const f = firmOf(getDemoSnapshot());
  const p = f.project(projectId);
  const head = p?.team.head;
  if (!p || !head) return;
  const juniors = p.team.architects.filter((id) => id !== head);
  const doer = juniors.length === 1 ? juniors[0] : head;
  const open = f.tasks.filter((t) => t.projectId === projectId && t.status !== "accepted");
  for (const leaver of [...new Set(before)]) {
    if (!leaver || f.assignedProjects("architect", leaver).some((x) => x.id === projectId)) continue;
    const doing = open.filter((t) => t.person === leaver && t.status !== "submitted");
    const work = doing.filter((t) => t.kind === "work").map((t) => t.id);
    const standing = doing.filter((t) => t.kind !== "work").map((t) => t.id);
    const reviews = open.filter((t) => t.assignedBy === leaver).map((t) => t.id);
    if (doer === head) {
      if (work.length + standing.length + reviews.length > 0) record({ kind: "work.passed", from: leaver, to: head, tasks: [...work, ...standing], reviews, reason, by });
      continue;
    }
    if (work.length > 0) record({ kind: "work.passed", from: leaver, to: doer, tasks: work, reason, by });
    if (standing.length + reviews.length > 0) record({ kind: "work.passed", from: leaver, to: head, tasks: standing, reviews, reason, by });
  }
}

/**
 * Whether this tab may act as `by` where only the head of a line (or the admin) may: signed in
 * as him, as the admin, or not signed in at all. Nobody else's tab
 * acts as a head, whatever screen asked: not a member's, not a client's, and not the head of
 * another line's (the procurement lead never hands out the Business Head's leads).
 */
function headTab(f: Firm, by: PersonId): boolean {
  if (switchedOff(f, by)) return false;
  const me = sessionPersonOf(getDemoSnapshot().session);
  if (!me || me === by) return true;
  return f.person(me)?.role === "admin";
}

/** People > Deactivate: `reason` reads through DEACTIVATE_PROBLEM_WORDS (leaving.ts); `kind` is the part with nobody to take it. */
type DeactivateResult = { ok: true } | { ok: false; reason: DeactivateProblem; kind?: HoldKind };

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
      // An architect taken off the house hands its open tasks on (the Project Head, or the one junior left).
      if (plan.delegation.line === "architect")
        passLeaversTasks(record, projectId, [...plan.delegation.was, plan.delegation.headWas ?? ""], "Taken off the project", by);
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


// ---- The clean start: ids, people and posts, invites, running projects, vendors, stage materials ----

/**
 * A new record's id, never used before in this tab (S2): a prefix and the number the next event
 * will take. Call it right before recording the event that brings the record in, once a record.
 * Kinds: "project" p12, "draft" d12, "person" new-p12, "client" new-c12, "invite" inv12, "vendor" v-new-12, "request" req-12.
 */
export function nextId(kind: "project" | "draft" | "person" | "client" | "invite" | "vendor" | "request", offset = 0): string {
  const n = getDemoSnapshot().events.length + 1 + offset;
  const prefix = { project: "p", draft: "d", person: "new-p", client: "new-c", invite: "inv", vendor: "v-new-", request: "req-" }[kind];
  return `${prefix}${n}`;
}

/** The earlier of two ISO dates. */
function minDay(a: string, b: string): string {
  return a < b ? a : b;
}

/** The later of two ISO dates. */
function maxDay(a: string, b: string): string {
  return a > b ? a : b;
}

/** The owners a draft names: step 1's owners, else each client with the first one's phone and email. */
function ownersOfDraft(d: { step1?: { clients: string[]; phone: string; email: string; owners?: ProjectOwner[] } }): ProjectOwner[] {
  const s = d.step1;
  if (!s) return [];
  if (s.owners?.length) return s.owners.filter((o) => o.name.trim());
  return s.clients.filter((c) => c.trim()).map((name, i) => ({ name: name.trim(), phone: i === 0 ? s.phone : "", email: i === 0 ? s.email : "" }));
}

/**
 * A client sign-in and invite for each owner with an email: the person (reused when she is
 * already a client here, a second house), and an invite link unless she has one.
 */
function inviteOwners(record: (event: NewEvent) => void, projectId: ProjectId, owners: ProjectOwner[], by: PersonId): void {
  for (const owner of owners) {
    if (!owner.name.trim() || !emailKey(owner.email)) continue;
    const f = firmOf(getDemoSnapshot());
    let person = f.people.find((p) => p.role === "client" && emailKey(p.email) === emailKey(owner.email));
    if (!person) {
      const name = owner.name.trim();
      person = {
        id: nextId("client"),
        name,
        first: name.split(/\s+/)[0],
        role: "client",
        title: "Homeowner",
        senior: false,
        phone: owner.phone.trim(),
        email: owner.email.trim(),
        teams: [],
        access: [],
        active: true,
      };
      record({ kind: "person.added", person, change: `Added ${name}, homeowner.`, reason: "Workspace opened", by });
    }
    if (!firmOf(getDemoSnapshot()).inviteOf(person.id)) createInvite(record, person.id, projectId, by);
  }
}

/** Makes a person's invite link (invite.created) with a sign-in ID nobody uses. Returns the token. */
function createInvite(record: (event: NewEvent) => void, personId: PersonId, projectId: ProjectId | undefined, by: PersonId): string | null {
  const f = firmOf(getDemoSnapshot());
  const person = f.person(personId);
  if (!person) return null;
  const token = nextId("invite");
  const signInId = signInIdFor(person.name, f.invites.map((i) => i.signInId));
  record({ kind: "invite.created", token, personId, signInId, projectId, by });
  return token;
}

/** What "Add person" hands over (S3). Phone is required; "Why they are joining" is gone. */
export type AddPersonInput = {
  name: string;
  phone: string;
  email?: string;
  role: NewPersonRole;
  senior: boolean;
  /** The senior they report to. */
  lead?: PersonId;
  /** Projects to put them on (the team their role works in). */
  projects?: ProjectId[];
};

export type AddPersonResult =
  | { ok: true; personId: PersonId; token: string | null }
  | { ok: false; reason: "not-allowed" | "name" | "phone" | "email" | "duplicate" };

/** A running project as the admin or the Business Head enters it (S7). */
export type RunningProjectInput = {
  /** Every owner: name, phone and email (the first is the project's client). */
  owners: ProjectOwner[];
  category: CategoryId;
  specId?: SpecId;
  /** The layout code and plot number: with the first owner's initials they make the code. */
  layout: string;
  plotNo: string;
  address?: string;
  /** Optional project name; "<Surname> Residence" when left out. */
  name?: string;
  /** Before GST. */
  contractValue: number;
  builtUpArea?: number;
  ratePerSqFt?: number;
  plotArea?: number;
  /** The plan's start (a past date is allowed); its Monday starts the plan. */
  planStart: string;
  /** The stage in hand (a workflow stage id: "m4" for construction stage 4, or a design stage) and how far it has got. */
  currentStage: WorkflowStageId;
  stagePercent: number;
  /** Drawings already issued: drawing template item ids (or full drawing ids). */
  issuedDrawings: string[];
  /** Instalments: the instalment (0 the sign-up), the amount with GST received, its date and an optional UTR. An amount of 0 marks it not paid. */
  instalments: { n: number; amount: number; on: string; utr?: string }[];
  /** Spend so far per stage (0 before construction), one lump each, before GST. */
  spend: Record<number, number>;
  /** Project Head (a senior architect), Project Manager and site engineer. */
  head: PersonId;
  projectManager?: PersonId;
  engineer?: PersonId;
  /** BD's client contact; the Business Head when left out. */
  poc?: PersonId;
  loanBank?: string;
  /** Advisory hours: before and during construction, and those used before the portal. */
  hours?: { before: number; during: number; usedBefore?: number };
};

export type RunningProjectProblem = "not-allowed" | "owner" | "held" | "site" | "code" | "value" | "date" | "stage" | "head" | "team" | "instalment";
export type RunningProjectResult = { ok: true; projectId: ProjectId } | { ok: false; reason: RunningProjectProblem };

/** The words for a refused running project, next to the field. */
export const RUNNING_PROJECT_PROBLEM_WORDS: Record<RunningProjectProblem, string> = {
  "not-allowed": "Only the admin or the Business Head can add a running project.",
  owner: "Enter the first owner's name and phone.",
  held: "Another person in business development holds this client. Ask the admin to pass it on.",
  site: "Enter the layout and plot number.",
  code: "A project with this layout and plot number is already here.",
  value: "Enter the contract value.",
  date: "Enter the plan start date, today or earlier.",
  stage: "Tap the stage in hand.",
  head: "Choose the Project Head.",
  team: "Choose a Project Manager and a site engineer from the site team.",
  instalment: "Each instalment needs an amount and a date, today or earlier.",
};

/** What a new vendor holds (S10, "+ New vendor" in the PO vendor list). */
export type NewVendorInput = { name: string; area?: string; phone?: string; gstin?: string; areas?: string[]; rates?: Vendor["rates"] };

/** The clean start's writers. Each checks the firm as it stands and records its events. Handlers and pause commits only. */
function cleanStartWriters(record: (event: NewEvent) => void, saveAccount: (account: Omit<TabAccount, "createdAt">) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  const isAdminOrHead = (by: PersonId) => {
    const f = firm();
    return (f.person(by)?.role === "admin" || f.isBusinessHead(by)) && headTab(f, by);
  };
  return {
    /** The person a write is recorded as: whoever signed in (the post's holder with nobody signed in). */
    actor: (post?: FirmPost): PersonId => actorFor(post),
    /** "+ New client": a new empty draft, BD's or the admin's. Returns its id. */
    createDraft: (by: PersonId = actorFor("businessHead")): DraftId | null => {
      const role = firm().person(by)?.role;
      if (role !== "bd" && role !== "admin") return null;
      const draftId = nextId("draft");
      record({ kind: "draft.created", draftId, by });
      return draftId;
    },
    /** People > Posts: who holds a post. The Project Manager's may have several; any other one person (or nobody). */
    setPost: (post: FirmPost, holders: PersonId[], by: PersonId = actorFor("admin"), reason?: string): boolean => {
      const f = firm();
      if (f.person(by)?.role !== "admin" || !adminTab(f, by)) return false;
      const ids = [...new Set(holders)];
      if (!POST_MANY[post] && ids.length > 1) return false;
      if (ids.some((id) => { const p = f.person(id); return !p || !p.active || p.role !== POST_ROLE[post]; })) return false;
      const now = f.postHolders[post] ?? [];
      if (now.length === ids.length && now.every((id, i) => id === ids[i])) return false;
      record({ kind: "posts.set", post, people: ids, reason: reason?.trim() || undefined, by });
      return true;
    },
    /**
     * People > Deactivate: switches a person's sign-in off and hands on what they hold, in one
     * go. Refused for yourself and for the last active admin, without a reason, and until every
     * part they hold (leaving.ts: houses, posts, open work) has someone to take it: `takers`
     * names one a kind, else the suggested one. The hand-over is recorded first, by the same
     * events the Assign control and Posts use, then the deactivation; the new people's screens
     * and the client's read the new names at once.
     */
    deactivatePerson: (
      personId: PersonId,
      input: { reason: string; takers?: Partial<Record<HoldKind, PersonId>> },
      by: PersonId = actorFor("admin"),
    ): DeactivateResult => {
      let f = firm();
      if (f.person(by)?.role !== "admin" || !adminTab(f, by)) return { ok: false, reason: "not-allowed" };
      const problem = deactivateProblem(f, personId, by);
      if (problem) return { ok: false, reason: problem };
      const reason = input.reason.trim();
      if (!reason) return { ok: false, reason: "reason" };
      const person = f.person(personId);
      if (!person) return { ok: false, reason: "not-found" };
      const holdings = holdingsOf(f, getDemoSnapshot().events, personId);
      const takers = takersOf(holdings, input.takers ?? {});
      const missing = holdings.find((h) => !takers[h.kind]);
      if (missing) return { ok: false, reason: "taker", kind: missing.kind };
      const why = `${person.name} deactivated`;
      for (const h of holdings) {
        const to = takers[h.kind];
        if (!to) continue;
        f = firm();
        if (h.post) {
          const stay = (f.postHolders[h.post] ?? []).filter((id) => id !== personId && !!f.person(id)?.active);
          record({ kind: "posts.set", post: h.post, people: POST_MANY[h.post] ? [...new Set([...stay, to])] : [to], reason: why, by });
          // The accountant's work follows the finance access (Money in, confirming, billing):
          // the taker gets it with the post, and reads as the accountant when they hold no other post.
          if (h.post === "accountant") {
            const taker = f.person(to);
            if (taker && !taker.access.includes("finance"))
              record({ kind: "access.given", personId: to, access: "finance", scope: "all", reason: why, by });
            if (taker && postsOf(f, to).length === 0)
              record({ kind: "person.changed", person: to, change: `Made ${taker.name} the accountant.`, reason: why, patch: { title: "Accountant" }, by });
          }
          if (h.projects.length > 0) record({ kind: "work.passed", from: personId, to, managing: h.projects, reason: why, by });
        } else if (h.kind === "manager") {
          record({ kind: "work.passed", from: personId, to, managing: h.projects, reason: why, by });
        } else if (h.kind === "work") {
          if (h.tasks.length + h.reviews.length + h.instructions.length > 0)
            record({ kind: "work.passed", from: personId, to, tasks: h.tasks, reviews: h.reviews, instructions: h.instructions, reason: why, by });
          for (const t of h.planTasks) record({ kind: "plan.task-assigned", projectId: t.projectId, taskId: t.taskId, to, from: personId, reason: why, by });
        } else {
          for (const projectId of h.projects) {
            const team = f.project(projectId)?.team;
            if (!team) continue;
            if (h.kind === "head") {
              const people = team.architects.filter((id) => id !== to && id !== personId);
              record({ kind: "project.delegated", projectId, line: "architect", people, was: [...team.architects], head: to, headWas: personId, by });
            } else if (h.kind === "contact") {
              record({ kind: "project.delegated", projectId, line: "bd", people: [to], was: [personId], by });
            } else {
              const list = h.kind === "architect" ? team.architects : h.kind === "engineer" ? team.engineers : team.procurement;
              // The taker stands where the leaver stood; a Project Head who takes an architect's place is already on it.
              const people =
                h.kind === "architect" && to === team.head
                  ? list.filter((id) => id !== personId)
                  : [...new Set(list.map((id) => (id === personId ? to : id)))];
              const line: Line = h.kind === "architect" ? "architect" : h.kind === "engineer" ? "site" : "finance";
              record({ kind: "project.delegated", projectId, line, people, was: [...list], by });
            }
          }
          for (const prospectId of h.leads) record({ kind: "prospect.reassigned", prospectId, from: personId, to, reason: why, by });
        }
      }
      record({ kind: "person.changed", person: personId, change: `Deactivated ${person.name}.`, reason, patch: { active: false }, by });
      return { ok: true };
    },
    /** People > Add person (S3): the person, their projects, and an invite link to sign in. */
    addPerson: (input: AddPersonInput, by: PersonId = actorFor("admin")): AddPersonResult => {
      const f = firm();
      if (f.person(by)?.role !== "admin" || !adminTab(f, by)) return { ok: false, reason: "not-allowed" };
      const name = input.name.trim().replace(/\s+/g, " ");
      if (name.length < 2) return { ok: false, reason: "name" };
      if (!phoneKey(input.phone)) return { ok: false, reason: "phone" };
      const email = input.email?.trim() ?? "";
      if (email && !emailKey(email)) return { ok: false, reason: "email" };
      if (f.people.some((p) => p.role !== "client" && (phoneKey(p.phone) === phoneKey(input.phone) || (!!email && emailKey(p.email) === emailKey(email)))))
        return { ok: false, reason: "duplicate" };
      const kind = staffRoleOf(input.role, input.senior);
      const id = nextId("person");
      const person: Person = {
        id,
        name,
        first: name.split(" ")[0],
        role: kind.role,
        title: kind.title,
        senior: input.role === "project-manager" ? true : input.senior,
        lead: input.lead && f.person(input.lead) ? input.lead : undefined,
        phone: input.phone.trim(),
        email,
        teams: [kind.team],
        access: kind.access,
        active: true,
      };
      record({ kind: "person.added", person, change: `Added ${name}, ${kind.title.toLowerCase()}.`, reason: "", projects: input.projects?.filter((p) => !!f.project(p)), by });
      // A new Project Manager joins the post beside any already there.
      if (input.role === "project-manager") record({ kind: "posts.set", post: "projectManager", people: [...(f.postHolders.projectManager ?? []), id], by });
      const token = createInvite(record, id, undefined, by);
      return { ok: true, personId: id, token };
    },
    /** A person's invite link, made now if they have none (staff added before, a client). Returns the token. */
    inviteLink: (personId: PersonId, by: PersonId = actorFor("admin")): string | null => {
      const existing = firm().inviteOf(personId);
      return existing ? existing.token : createInvite(record, personId, undefined, by);
    },
    /**
     * "Add the client's email" (F34): a house opened for an owner with no email gets one later,
     * from business development or the admin. Her sign-in and invite are made at once, as on
     * opening. Refused for an owner who already has an email here, a bad address, one a staff
     * member signs in with, one another homeowner uses (her sign-in is never joined to this house),
     * or, for anyone but the admin, one another BD person holds. Returns the new invite's token.
     */
    addOwnerEmail: (
      projectId: ProjectId,
      owner: string,
      email: string,
      by: PersonId = actorFor(),
    ): { ok: true; token: string | null } | { ok: false; reason: "not-allowed" | "owner" | "email" | "email-taken" | "client-taken" | "held"; duplicate?: DuplicateView } => {
      const f = firm();
      const role = f.person(by)?.role;
      const p = f.project(projectId);
      if (!p || p.phase === "draft" || (role !== "bd" && role !== "admin")) return { ok: false, reason: "not-allowed" };
      const mail = email.trim();
      if (!/^\S+@\S+\.\S+$/.test(mail)) return { ok: false, reason: "email" };
      const row = (p.owners?.length ? p.owners : p.clients.map((name, i) => ({ name, phone: "", email: i === 0 ? p.clientEmail : "" }))).find((o) => o.name === owner);
      if ((!row && !p.clients.includes(owner)) || row?.email.trim()) return { ok: false, reason: "owner" };
      if (f.people.some((x) => x.role !== "client" && emailKey(x.email ?? "") === emailKey(mail))) return { ok: false, reason: "email-taken" };
      // Another homeowner's email (any case): her sign-in would be joined to this house (F34).
      const otherOwner = f.projects.some(
        (x) => x.id !== projectId && ((x.owners ?? []).some((o) => emailKey(o.email) === emailKey(mail)) || emailKey(x.clientEmail ?? "") === emailKey(mail)),
      );
      if (otherOwner || f.people.some((x) => x.role === "client" && emailKey(x.email ?? "") === emailKey(mail))) return { ok: false, reason: "client-taken" };
      if (role !== "admin") {
        const held = heldByAnother(f, [{ email: mail }], by, [projectId]);
        if (held) return { ok: false, reason: "held", duplicate: held };
      }
      record({ kind: "owner.email-added", projectId, owner, email: mail, by });
      inviteOwners(record, projectId, [{ name: owner, phone: row?.phone ?? "", email: mail }], by);
      const person = firm().people.find((x) => x.role === "client" && emailKey(x.email ?? "") === emailKey(mail));
      return { ok: true, token: person ? (firm().inviteOf(person.id)?.token ?? null) : null };
    },
    /**
     * "Resend": the invite sent again (the link is the same). Back-end rule (audit F63): a link is
     * single use and expires; Resend and a forgotten password then make a fresh one.
     */
    resendInvite: (personId: PersonId, by: PersonId = actorFor("admin")): boolean => {
      const invite = firm().inviteOf(personId);
      if (!invite) return false;
      record({ kind: "invite.resent", personId, token: invite.token, projectId: invite.projectId, by });
      return true;
    },
    /**
     * The invite page (S5): sets the person's password and signs her in. Checks the rule; keeps a
     * salted SHA-256 (crypto.subtle), never the password. Resolves to the screen to open, or why not.
     */
    acceptInvite: async (
      token: string,
      password: string,
      again: string,
    ): Promise<{ ok: true; home: string } | { ok: false; reason: "unknown" | "off" | "rule" | "mismatch"; words: string }> => {
      const invite = firm().inviteFor(token);
      if (!invite) return { ok: false, reason: "unknown", words: "This invite link is not known. Ask Poetry's office to send a new one." };
      // A person deactivated before using the link: no sign-in is saved, as on the sign-in page.
      if (signInSwitchedOff(invite.personId)) return { ok: false, reason: "off", words: "This sign-in is switched off. Ask Poetry's office." };
      const problem = passwordProblem(password);
      if (problem) return { ok: false, reason: "rule", words: problem };
      if (password !== again) return { ok: false, reason: "mismatch", words: "The two passwords are not the same." };
      const secret = await prepareSecret(password);
      const role = invite.role;
      const home = role === "client" ? CLIENT_HOME : HOME_HREF[role];
      saveAccount({ id: invite.signInId, person: invite.personId, name: invite.name, role, title: firm().person(invite.personId)?.title ?? "", home, ...secret });
      return { ok: true, home };
    },
    /**
     * "Add a running project" (S7), for the admin or the Business Head: the project with its
     * earlier stages done and paid, the instalments received, spend so far per stage, the drawings
     * already issued (and those for stages already built), and a client sign-in and invite for each
     * owner with an email. Nothing before today is owed: no drawing gate, tasks or photo weeks.
     */
    addRunningProject: (input: RunningProjectInput, by: PersonId = actorFor("admin")): RunningProjectResult => {
      const f = firm();
      if (!isAdminOrHead(by)) return { ok: false, reason: "not-allowed" };
      const owners = input.owners.map((o) => ({ name: o.name.trim(), phone: o.phone.trim(), email: o.email.trim() })).filter((o) => o.name);
      if (!owners[0] || !phoneKey(owners[0].phone)) return { ok: false, reason: "owner" };
      const layout = input.layout.trim().toUpperCase();
      const plotNo = input.plotNo.trim().toUpperCase();
      if (!layout || !plotNo) return { ok: false, reason: "site" };
      const code = projectCode(layout, plotNo, owners[0].name);
      if (f.projects.some((p) => p.code === code)) return { ok: false, reason: "code" };
      if (f.person(by)?.role !== "admin" && heldByAnother(f, owners, by)) return { ok: false, reason: "held" };
      const value = Math.round(input.contractValue);
      if (!(value > 0)) return { ok: false, reason: "value" };
      const day = today();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.planStart) || input.planStart > day) return { ok: false, reason: "date" };
      const stages = f.workflow.stages;
      const current = stages.findIndex((s) => s.id === input.currentStage);
      if (current < 0) return { ok: false, reason: "stage" };
      if (!f.person(input.head) || f.person(input.head)?.role !== "architect") return { ok: false, reason: "head" };
      // Poetry, 19 Dec: the Project Manager holds the post; the site engineer is one (not a Project Manager).
      if (input.projectManager && !f.isProjectManager(input.projectManager)) return { ok: false, reason: "team" };
      if (input.engineer && (f.person(input.engineer)?.role !== "site" || f.isProjectManager(input.engineer))) return { ok: false, reason: "team" };
      // An amount of 0 is an instalment entered as not paid (it needs no date).
      if (input.instalments.some((i) => !(i.amount >= 0) || (i.amount > 0 && (!/^\d{4}-\d{2}-\d{2}$/.test(i.on) || i.on > day)))) return { ok: false, reason: "instalment" };

      const projectId = nextId("project");
      const stage = stages[current];
      const percent = Math.max(0, Math.min(100, Math.round(input.stagePercent)));
      // The plan is laid so the stage in hand is under way this week, as far through as its
      // percent says (never past its last week): the stages before it fall in the past, the rest
      // from now on.
      const anchors = runningPlanAnchors(stage, percent, day, input.planStart);
      // An instalment received before the portal with no date entered is dated in its week of
      // that plan (never after today, never before the plan start), so the stages it opened
      // started when the plan says and nothing done before the portal reads late.
      const laid = { preStart: anchors.preStart, constructionStart: anchors.constructionStart ?? defaultConstructionStart(anchors.preStart) };
      const beforeOn = (n: number) => maxDay(input.planStart, minDay(instalmentDate(laid, n), day));
      // Earlier stages are done and paid: an instalment due before the stage in hand with nothing
      // entered for it counts as received in full before the portal.
      const dueBefore = stage.milestone ?? (stage.phase === "close-out" ? 10 : 0);
      const template = f.templates.find((t) => t.id === input.category) ?? f.templates[0];
      const received = (n: number) => input.instalments.filter((i) => i.n === n && i.amount > 0);
      // Entered as not paid: nothing received, and the instalment is owed if its stage is under way or done.
      const notPaid = (n: number) => input.instalments.some((i) => i.n === n) && received(n).length === 0;
      const milestones: MilestoneSeed[] = [
        { n: 0, name: "Sign-up", covers: "Advance on signing the agreement, so design work can begin.", percent: 5 },
        ...template.milestones,
      ].map((row) => {
        const amount = Math.round((value * row.percent) / 100);
        const mine = received(row.n).sort((a, b) => a.on.localeCompare(b.on));
        const sum = mine.reduce((t, i) => t + i.amount, 0);
        const total = amount + Math.round(amount * 0.18);
        // Owed (not paid, or part in): due with no demand letter behind it. The office never set a
        // letter's date, so none is made up: she reads "Letter coming" and no overdue days count
        // until finance raises a real one (F29).
        if (mine.length === 0 && notPaid(row.n))
          return row.n <= dueBefore ? { ...row, amount, state: "raised" as const } : { ...row, amount, state: "to-come" as const };
        if (mine.length === 0) return { ...row, amount, state: row.n <= dueBefore ? ("paid" as const) : ("to-come" as const), paidOn: row.n <= dueBefore ? beforeOn(row.n) : undefined };
        if (sum >= total) return { ...row, amount, state: "paid" as const, paidOn: mine[mine.length - 1].on };
        return { ...row, amount, state: "raised" as const };
      });
      const doneThrough = current > 0 ? stages[current - 1].id : null;

      const tasks = Object.fromEntries(stage.tasks.filter((t) => t.instalment === undefined).map((t) => [t.id, { percent, startedOn: percent > 0 ? day : undefined }]));
      const team = {
        poc: input.poc && f.person(input.poc) ? input.poc : (postHolder(f, "businessHead")?.personId ?? by),
        head: input.head,
        architects: [] as PersonId[],
        engineers: input.engineer ? [input.engineer] : [],
        procurement: postHolder(f, "procurementLead") ? [postHolder(f, "procurementLead")!.personId] : [],
        manager: input.projectManager,
      };
      const plotArea = input.plotArea && input.plotArea > 0 ? Math.round(input.plotArea) : undefined;
      const project: ProjectSeed = {
        id: projectId,
        code,
        layout,
        plotNo,
        name: input.name?.trim() || residenceName(owners[0].name),
        category: input.category,
        place: "",
        address: input.address?.trim() ?? "",
        maps: "",
        lat: 0,
        lng: 0,
        clients: owners.map((o) => o.name),
        clientEmail: owners[0].email,
        owners,
        builtUpArea: Math.round(input.builtUpArea ?? 0),
        ratePerSqFt: Math.round(input.ratePerSqFt ?? 0),
        plotPerimeter: perimeterFromArea(plotArea ?? 0),
        plotArea,
        signedOn: input.planStart,
        onboardedOn: day,
        onboardedBy: by,
        originalValue: value,
        revisions: [],
        team,
        handoff: "Brought into the portal already being built.",
        phase: stage.phase === "pre-construction" ? "in-design" : "building",
        milestones,
        billsBefore: Object.fromEntries(Object.entries(input.spend).filter(([, v]) => v > 0).map(([k, v]) => [Number(k), Math.round(v)])),
        billsBeforeOn: day,
        plan: { ...anchors, generatedAt: stampNow(), generatedBy: by, progress: { doneThrough, tasks } },
        specId: input.specId ?? SPEC_FOR_CATEGORY[input.category],
        portalFrom: day,
        loanBank: input.loanBank?.trim() || undefined,
        credits: input.hours ? { ...input.hours } : undefined,
      };
      // Drawings: those ticked, and every drawing whose site work is in a stage already built.
      const doneIds = new Set(stages.slice(0, current).flatMap((s) => s.tasks.map((t) => t.id)));
      const builtFor = f
        .drawingTemplate(input.category)
        .items.filter((item) => doneIds.has(item.before))
        .map((item) => item.id);
      const issuedDrawings = [...new Set([...input.issuedDrawings, ...builtFor])];
      const earlierPaid: Receipt[] = milestones
        .filter((m) => m.n <= dueBefore && received(m.n).length === 0 && !notPaid(m.n))
        .map((m) => ({
          id: `r-${projectId}-${m.n}-before`,
          projectId,
          n: m.n,
          amount: m.amount + Math.round(m.amount * 0.18),
          source: "client" as const,
          reference: BEFORE_PORTAL_WORDS,
          on: beforeOn(m.n),
          by,
        }));
      const receipts: Receipt[] = [...earlierPaid, ...input.instalments.filter((i) => i.amount > 0).map((i, k) => ({
        id: `r-${projectId}-${i.n}-${k + 1}`,
        projectId,
        n: i.n,
        amount: Math.round(i.amount),
        source: "client" as const,
        reference: i.utr?.trim() || BEFORE_PORTAL_WORDS,
        on: i.on,
        by,
      }))];
      record({ kind: "project.added", project, receipts, issuedDrawings, by });
      inviteOwners(record, projectId, owners, by);
      return { ok: true, projectId };
    },
    /** "+ New vendor" (S10): a vendor with a name (and optional area, phone, GSTIN). Returns its id. */
    addVendor: (input: NewVendorInput, by: PersonId = actorFor("procurementLead")): string | null => {
      const f = firm();
      const name = input.name.trim();
      const role = f.person(by)?.role;
      if (!name || (role !== "finance" && role !== "admin")) return null;
      if (f.vendors.some((v) => !v.deleted && v.name.trim().toLowerCase() === name.toLowerCase())) return null;
      const id = nextId("vendor");
      record({
        kind: "vendor.added",
        vendor: {
          id,
          name,
          area: input.area?.trim() ?? "",
          // The areas it serves (Poetry, 19 Dec): those given, else its own area.
          areas: cleanAreas(input.areas && input.areas.length > 0 ? input.areas : [input.area ?? ""]),
          phone: input.phone?.trim() ?? "",
          gstin: input.gstin?.trim().toUpperCase() ?? "",
          rates: (input.rates ?? []).filter((r) => Number.isFinite(r.rate) && r.rate > 0).map((r) => ({ ...r })),
        } satisfies Vendor,
        by,
      });
      return id;
    },
    /** Setup > Stage materials (S9): one project type's list for a construction stage. Projects opened later take it. */
    setStageMaterials: (category: CategoryId, n: number, lines: StageMaterialLine[], by: PersonId = actorFor("admin"), reason?: string): boolean => {
      const f = firm();
      if (!adminTab(f, by) || f.person(by)?.role !== "admin" || !(n >= 1 && n <= 10)) return false;
      const clean = lines.filter((l) => f.catalogue.some((c) => c.id === l.material && c.subs.includes(l.sub)));
      if (clean.length !== lines.length) return false;
      // Every line names its list (Regular or Add-ons, 19 Dec), so the record is read the new way.
      record({ kind: "stage-materials.set", category, n, lines: clean.map((l) => ({ ...l, section: l.section === "addon" ? ("addon" as const) : ("regular" as const) })), reason: reason?.trim() || undefined, by });
      return true;
    },
    /** The admin marks a "Get Poetry ready" line looked over (S8). */
    markSetupChecked: (key: ReadinessKey, by: PersonId = actorFor("admin")): boolean => {
      const f = firm();
      if (f.person(by)?.role !== "admin" || f.setupChecked.includes(key)) return false;
      record({ kind: "setup.checked", key, by });
      return true;
    },
  };
}

// ---- Getting a new client started: the suggested team, sign-in reminders, the client's checklist ----

/** What a team confirmation may change: any of step 4's fields and the hours. Left out, a field stays as suggested. */
export type TeamChangeInput = Partial<TeamPick> & { credits?: { before: number; during: number } };

export type TeamConfirmProblem = "not-allowed" | "not-suggested" | "poc" | "head" | "people" | "hours";
export type TeamConfirmResult = { ok: true; changed: TeamField[] } | { ok: false; reason: TeamConfirmProblem };

/** The words for a refused team confirmation, next to the field. */
export const TEAM_CONFIRM_PROBLEM_WORDS: Record<TeamConfirmProblem, string> = {
  "not-allowed": "Only the Head Architect or the admin can confirm the team.",
  "not-suggested": "This team is already confirmed.",
  poc: "Choose the point of contact",
  head: "Choose the Project Head, a senior architect",
  people: "Someone chosen is not with the firm in that role",
  hours: "Hours are whole or half hours, 0 or more",
};

export type MeetingProblem = "not-allowed" | "slot" | "mode" | "booked" | "none";
export type MeetingResult = { ok: true; meetingId: string } | { ok: false; reason: MeetingProblem };

/** The words for a refused meeting request or answer. */
export const MEETING_PROBLEM_WORDS: Record<MeetingProblem, string> = {
  "not-allowed": "Only the homeowner asks, and the Project Head, the point of contact or the admin answers.",
  slot: "Pick one of the times shown",
  mode: "Pick the office or a video call",
  booked: "Your meeting is already confirmed",
  none: "No meeting asked for yet",
};

export type ClientDetailsResult = { ok: true; changed: ClientDetailField[] } | { ok: false; reason: ClientDetailsProblem };
export type DocumentUploadResult = { ok: true; fileId: string; thumbKept: boolean } | { ok: false; reason: DocumentProblem };

const sameList = (a: PersonId[], b: PersonId[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The new-client writers (the five onboarding changes). Each checks the firm as it stands and records one event. Handlers and pause commits only. */
function onboardWriters(record: (event: NewEvent) => void) {
  const firm = () => firmOf(getDemoSnapshot());
  /** Signed in as `by`, as the admin, or not signed in at all (the development gallery). */
  const ownOrAdminTab = (f: Firm, by: PersonId) => {
    if (switchedOff(f, by)) return false;
    const me = sessionPersonOf(getDemoSnapshot().session);
    return !me || me === by || f.person(me)?.role === "admin";
  };
  const isAdmin = (f: Firm, by: PersonId) => f.person(by)?.role === "admin";
  const mayConfirmTeam = (f: Firm, projectId: ProjectId, by: PersonId) =>
    f.teamSuggestion(projectId)?.state === "suggested" &&
    ((f.postHolders.headArchitect ?? []).includes(by) || isAdmin(f, by)) &&
    ownOrAdminTab(f, by);
  const mayDecideMeeting = (f: Firm, projectId: ProjectId, by: PersonId) => {
    const p = f.project(projectId);
    const m = f.designMeeting(projectId);
    if (!p || !m || !by) return false;
    return (m.decider === by || p.team.head === by || p.team.poc === by || isAdmin(f, by)) && ownOrAdminTab(f, by);
  };
  const mayRemind = (f: Firm, personId: PersonId, by: PersonId) => {
    const wait = f.signInWaits.find((w) => w.personId === personId);
    if (!wait || !by) return false;
    return (wait.poc === by || isAdmin(f, by) || f.isBusinessHead(by)) && ownOrAdminTab(f, by);
  };
  return {
    /** Whether `by` may confirm or change this project's suggested team from this tab: the Head Architect or the admin, while it is suggested. */
    mayConfirmTeam: (projectId: ProjectId, by: PersonId = actorFor("headArchitect")): boolean => mayConfirmTeam(firm(), projectId, by),
    /**
     * Confirms a suggested team (C): as it is (no `change`), or with any of step 4's fields and the
     * hours changed (a field left out stays as it is now). Only the Head Architect post holder or
     * the admin, from their own tab (or the admin's), while the team is suggested.
     */
    confirmTeam: (projectId: ProjectId, change: TeamChangeInput = {}, by: PersonId = actorFor("headArchitect")): TeamConfirmResult => {
      const f = firm();
      const s = f.teamSuggestion(projectId);
      const p = f.project(projectId);
      if (!s || !p) return { ok: false, reason: "not-suggested" };
      if (s.state !== "suggested") return { ok: false, reason: "not-suggested" };
      if (!mayConfirmTeam(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const team: TeamPick = {
        poc: change.poc ?? p.team.poc,
        head: change.head ?? p.team.head,
        architects: [...new Set(change.architects ?? p.team.architects)],
        engineers: [...new Set(change.engineers ?? p.team.engineers)],
        procurement: [...new Set(change.procurement ?? p.team.procurement)],
        ...((change.manager ?? p.team.manager) ? { manager: change.manager ?? p.team.manager } : {}),
      };
      const is = (id: PersonId, role: Person["role"]) => {
        const x = f.person(id);
        return !!x && x.active && x.role === role;
      };
      if (!team.poc || !(is(team.poc, "bd") || is(team.poc, "admin"))) return { ok: false, reason: "poc" };
      if (!team.head || !is(team.head, "architect") || !f.person(team.head)?.senior) return { ok: false, reason: "head" };
      const buyers = new Set(buyersOf(f).map((x) => x.id));
      if (
        team.architects.some((id) => !is(id, "architect")) ||
        team.engineers.some((id) => !is(id, "site") || f.isProjectManager(id)) ||
        (!!team.manager && (!is(team.manager, "site") || !f.isProjectManager(team.manager))) ||
        team.procurement.some((id) => !is(id, "finance") && !buyers.has(id))
      )
        return { ok: false, reason: "people" };
      const credits = change.credits;
      const half = (n: number) => Number.isFinite(n) && n >= 0 && Math.round(n * 2) === n * 2;
      if (credits && (!half(credits.before) || !half(credits.during))) return { ok: false, reason: "hours" };
      const changed: TeamField[] = [];
      if (team.poc !== p.team.poc) changed.push("poc");
      if (team.head !== p.team.head) changed.push("head");
      if (!sameList(team.architects, p.team.architects)) changed.push("architects");
      if (!sameList(team.engineers, p.team.engineers)) changed.push("engineers");
      if ((team.manager ?? "") !== (p.team.manager ?? "")) changed.push("manager");
      if (!sameList(team.procurement, p.team.procurement)) changed.push("procurement");
      const hoursChanged = !!credits && (credits.before !== (p.credits?.before ?? 0) || credits.during !== (p.credits?.during ?? 0));
      if (hoursChanged) changed.push("hours");
      const teamChanged = changed.some((x) => x !== "hours");
      record({
        kind: "team.confirmed",
        projectId,
        team: teamChanged ? team : undefined,
        credits: hoursChanged && credits ? { before: credits.before, during: credits.during } : undefined,
        changed: changed.length ? changed : undefined,
        by,
      });
      return { ok: true, changed };
    },
    /** Whether `by` may remind this client from this tab: the house's point of contact, the admin or the Business Head. */
    mayRemind: (personId: PersonId, by: PersonId = actorFor("admin")): boolean => mayRemind(firm(), personId, by),
    /**
     * "Remind on WhatsApp" (D): records that a client who has not signed in was reminded
     * (invite.reminded); her "hasn't signed in" row hides for two more days. The screen opens the
     * WhatsApp link itself, at once, on the same press. Refused once she has signed in.
     */
    remindInvite: (personId: PersonId, by: PersonId = actorFor("admin")): boolean => {
      const f = firm();
      const wait = f.signInWaits.find((w) => w.personId === personId);
      if (!wait || !mayRemind(f, personId, by)) return false;
      record({ kind: "invite.reminded", personId, token: wait.token, projectId: wait.projectId, via: "whatsapp", by });
      return true;
    },
    /** "These are right" (E1): the client confirms her name, phone, email and site address. Her own house, from her tab. */
    confirmClientDetails: (projectId: ProjectId, by: PersonId = clientActorFor(projectId)): boolean => {
      const f = firm();
      const now = f.clientDetails(projectId, by);
      if (!now || !ownClientTab(f, projectId, by)) return false;
      // A blank detail is filled in through Save (changeClientDetails), never confirmed as it is.
      if (CLIENT_DETAIL_FIELDS.some((field) => !now[field].trim())) return false;
      record({ kind: "client.details-confirmed", projectId, personId: by, by });
      return true;
    },
    /**
     * The client saves her details (E1): only the fields that differ are recorded (none differing
     * records a confirmation). Her phone and email change everywhere the firm shows them, and her
     * houses keep her (client-match.ts). Her own house, from her tab.
     */
    changeClientDetails: (
      projectId: ProjectId,
      patch: Partial<Record<ClientDetailField, string>>,
      by: PersonId = clientActorFor(projectId),
    ): ClientDetailsResult => {
      const f = firm();
      const now = f.clientDetails(projectId, by);
      if (!now || !ownClientTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const clean: Partial<Record<ClientDetailField, string>> = {};
      for (const field of ["name", "phone", "email", "address"] as ClientDetailField[]) {
        const value = patch[field];
        if (value === undefined) continue;
        clean[field] = field === "name" ? value.trim().replace(/\s+/g, " ") : value.trim();
      }
      if (clean.name !== undefined && clean.name.length < 2) return { ok: false, reason: "name" };
      if (clean.phone !== undefined && !phoneKey(clean.phone)) return { ok: false, reason: "phone" };
      if (clean.email !== undefined && !/^\S+@\S+\.\S+$/.test(clean.email)) return { ok: false, reason: "email" };
      if (clean.address !== undefined && !clean.address) return { ok: false, reason: "address" };
      if (clean.email !== undefined && emailKey(clean.email) !== emailKey(now.email) && f.people.some((x) => x.id !== by && emailKey(x.email ?? "") === emailKey(clean.email ?? "")))
        return { ok: false, reason: "email-taken" };
      const changed = (Object.keys(clean) as ClientDetailField[]).filter((field) =>
        field === "email" ? emailKey(clean.email ?? "") !== emailKey(now.email) : clean[field] !== now[field],
      );
      if (changed.length === 0) {
        record({ kind: "client.details-confirmed", projectId, personId: by, by });
        return { ok: true, changed };
      }
      record({
        kind: "client.details-changed",
        projectId,
        personId: by,
        patch: Object.fromEntries(changed.map((field) => [field, clean[field] ?? ""])),
        from: Object.fromEntries(changed.map((field) => [field, now[field]])),
        by,
      });
      return { ok: true, changed };
    },
    /**
     * The client asks for her first design meeting (E2) at one of meetingSlots() (the next five
     * working days, 11:00 or 16:00), at the office or on a video call. Asking again replaces a
     * time not yet confirmed; refused once one is confirmed. Her own house, from her tab.
     */
    requestMeeting: (projectId: ProjectId, slot: string, mode: MeetingMode, by: PersonId = clientActorFor(projectId)): MeetingResult => {
      const f = firm();
      if (!f.clientDetails(projectId, by) || !ownClientTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      // A house past design has no first design meeting to ask for.
      if (!needsDesignMeeting(f.project(projectId))) return { ok: false, reason: "not-allowed" };
      if (mode !== "office" && mode !== "video") return { ok: false, reason: "mode" };
      if (!isOfferedSlot(slot, today())) return { ok: false, reason: "slot" };
      if (f.designMeeting(projectId)?.state === "confirmed") return { ok: false, reason: "booked" };
      const meetingId = `mt-${projectId}-e${getDemoSnapshot().events.length + 1}`;
      record({ kind: "meeting.requested", projectId, meetingId, slot, mode, by });
      return { ok: true, meetingId };
    },
    /** Whether `by` may confirm or move this house's meeting from this tab: its Project Head, point of contact or the admin. */
    mayDecideMeeting: (projectId: ProjectId, by: PersonId = actorFor()): boolean => mayDecideMeeting(firm(), projectId, by),
    /** Confirms the time the client asked for (E2). The Project Head, the point of contact or the admin. */
    confirmMeeting: (projectId: ProjectId, by: PersonId = actorFor()): MeetingResult => {
      const f = firm();
      const m = f.designMeeting(projectId);
      if (!m || m.state !== "requested" || m.closed) return { ok: false, reason: "none" };
      if (!mayDecideMeeting(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      // A time already gone cannot be confirmed: pick another (moveMeeting).
      if (m.lapsed || m.slot <= stampNow()) return { ok: false, reason: "slot" };
      record({ kind: "meeting.confirmed", projectId, meetingId: m.id, by });
      return { ok: true, meetingId: m.id };
    },
    /**
     * "Pick another time" (E2): a slot from meetingSlots(today(), MEETING_DAYS * 2), and the place
     * if it changes. It counts as confirmed. The Project Head, the point of contact or the admin.
     */
    moveMeeting: (projectId: ProjectId, slot: string, mode?: MeetingMode, by: PersonId = actorFor()): MeetingResult => {
      const f = firm();
      const m = f.designMeeting(projectId);
      // A request left unanswered on a house past design has no meeting to move (closed).
      if (!m || m.closed) return { ok: false, reason: "none" };
      if (!mayDecideMeeting(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      if (mode !== undefined && mode !== "office" && mode !== "video") return { ok: false, reason: "mode" };
      if (!isOfferedSlot(slot, today(), MEETING_DAYS * 2)) return { ok: false, reason: "slot" };
      record({ kind: "meeting.moved", projectId, meetingId: m.id, slot, mode: mode && mode !== m.mode ? mode : undefined, by });
      return { ok: true, meetingId: m.id };
    },
    /**
     * One file for a document Poetry needs (E3), as prepareDocumentFile (client-start.ts) made it:
     * name, size, type and a small picture for a photo. A picture that would not fit the tab is
     * left off (`thumbKept` false); the file still counts. Her own house, from her tab.
     */
    uploadDocument: (projectId: ProjectId, docId: string, file: DocumentFileInput, by: PersonId = clientActorFor(projectId)): DocumentUploadResult => {
      const f = firm();
      if (!f.clientDetails(projectId, by) || !ownClientTab(f, projectId, by)) return { ok: false, reason: "not-allowed" };
      const item = documentItem(docId);
      if (!item) return { ok: false, reason: "unknown" };
      const name = file.name?.trim().slice(0, 160) ?? "";
      if (!name || !acceptsType(item, file.type)) return { ok: false, reason: "type" };
      if (!(file.size >= 0) || file.size > 25 * 1024 * 1024) return { ok: false, reason: "too-large" };
      const docs = f.documentsFor(projectId, by);
      if ((docs?.items.find((i) => i.item.id === docId)?.files.length ?? 0) >= item.max) return { ok: false, reason: "too-many" };
      const snapshot = getDemoSnapshot();
      const thumb = file.thumb && validDocumentThumb(file.thumb) ? file.thumb : undefined;
      const room = documentFits(snapshot.events, JSON.stringify(snapshot).length, { ...file, name, thumb });
      if (!room.fits) return { ok: false, reason: "no-room" };
      const fileId = `doc-${projectId}-e${snapshot.events.length + 1}`;
      const keep = !!thumb && room.thumbFits;
      record({ kind: "document.uploaded", projectId, docId, file: { id: fileId, name, size: Math.round(file.size), type: file.type, thumb: keep ? thumb : undefined }, by });
      return { ok: true, fileId, thumbKept: keep };
    },
    /** The client takes a file back (E3). Her own house, from her tab. */
    removeDocument: (projectId: ProjectId, fileId: string, by: PersonId = clientActorFor(projectId)): boolean => {
      const f = firm();
      if (!ownClientTab(f, projectId, by)) return false;
      const file = f.documentsFor(projectId, by)?.items.flatMap((i) => i.files).find((x) => x.id === fileId);
      if (!file) return false;
      record({ kind: "document.removed", projectId, docId: file.docId, fileId, by });
      return true;
    },
  };
}

/**
 * The client's house writers (demo-core.tsx), refusing a house that is not the signed-in
 * client's: each screen passes the house she is looking at, taken when she pressed the button.
 * With nobody signed in (the development gallery) the sample's first client acts, as before.
 */
function clientHouseWriters(core: ReturnType<typeof useCoreDemo>) {
  const hers = (projectId: ProjectId): boolean => {
    const snapshot = getDemoSnapshot();
    if (!snapshot.session) return true;
    const me = sessionPersonOf(snapshot.session);
    return snapshot.session.role === "client" && !!me && firmOf(snapshot).isClientOf(projectId, me);
  };
  const guard =
    <R extends unknown[]>(write: (projectId: ProjectId, ...rest: R) => void) =>
    (projectId: ProjectId, ...rest: R): void => {
      if (hers(projectId)) write(projectId, ...rest);
    };
  return {
    decideDesign: guard(core.decideDesign),
    decideChange: guard(core.decideChange),
    approvePayment: guard(core.approvePayment),
    markPaymentMade: guard(core.markPaymentMade),
    requestDemandLetter: guard(core.requestDemandLetter),
    viewDesignItem: guard(core.viewDesignItem),
  };
}

/** The tab's state and every writer: the client's, the staff `record`, the BD and architect ones, specs and pricing, the chat, drawings, the site's, and the Projects page's. */
export function useDemo() {
  const core = useCoreDemo();
  // Every write passes the deactivated-person check (guardedRecord) on its way to the record.
  const record = guardedRecord(core.record);
  return {
    ...core,
    record,
    // Marking a thread read is a write too: only in the signed-in person's own name (F58).
    readThread: (projectId: ProjectId, by: PersonId) => {
      if (actsAsSignedIn(getDemoSnapshot(), by)) core.readThread(projectId, by);
    },
    ...clientHouseWriters(core),
    ...cleanStartWriters(record, core.saveTabAccount),
    ...deskWriters(record),
    ...pricingWriters(record),
    ...portalWriters(record),
    ...drawingWriters(record),
    ...siteWriters(record),
    ...procurementWriters(record),
    ...siteChangeWriters(record),
    ...instructionWriters(record),
    ...homeWriters(record),
    ...onboardWriters(record),
  };
}
