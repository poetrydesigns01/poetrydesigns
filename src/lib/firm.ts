/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { withGst } from "./demo-data";
import type { DemoState } from "./demo-store";
import {
  SEED_AWAITING_SIGNAL,
  isAccounts,
  postHolderId,
  DEFAULT_POSTS,
  POST_IDS,
  setLivePosts,
  type PostId,
  type PerformanceRow,
  type StageMaterialLine,
  type ProjectOwner,
  type ClientDetailField,
  EARLIER_BILLS,
  LOW_HOURS,
  firmCatalogue,
  templates as seedTemplates,
  mayActOnSite,
  managesSite,
  isProjectManager,
  isSiteEngineer,
  isProcurementLead,
  STAFF_ROLE_WORDS,
  type CatalogueEdit,
  type CatalogueItem,
  type CatalogueUnit,
  type CategoryId,
  type DeletedTarget,
  type CreditAddition,
  type Draft,
  type DraftId,
  type FirmEvent,
  type LogEntry,
  type MilestoneSeed,
  type MilestoneState,
  type Person,
  type PersonId,
  type PoSeed,
  type Pool,
  type Post,
  type ChatImage,
  type PhotoKind,
  type ProjectId,
  type ProjectSeed,
  type Receipt,
  type RequestLine,
  type RequestSeed,
  type StaffRole,
  type TaskSeed,
  type Template,
  type TimeEntry,
  type Vendor,
} from "./firm-data";
import {
  addDays,
  datePart,
  dayCount,
  daysBetween,
  dueWords,
  formatShortDate,
  formatStampShort,
  inr,
  inrSigned,
  listWords,
  percent,
} from "./format";
import { draftTeamProblem, type DraftTeamProblem } from "./draft-team";
import { POST_ROLE } from "./posts";
import {
  derivePortal,
  designTaskState,
  type ChatPost,
  type DesignStageView,
  type PaymentStageView,
  type SiteStageView,
  type TaskDrawingView,
  type TimelineView,
  type WorkOrderView,
} from "./portal";
import {
  allReceipts,
  derive,
  designTitleInLine,
  letterShort,
  newestFirst,
  recordLog,
  scheduleChangeOf,
  threadPosts,
  type Projection,
  type ScheduleChange,
} from "./projection";
import {
  defaultConstructionStart,
  generatePlan,
  instalmentDate,
  planProgress,
  projectCode,
  runningPlanAnchors,
  type PlanTeam,
  type PlanView,
  type ProjectPlan,
} from "./workflow-plan";
import {
  fallsInMilestone,
  instalmentOf,
  milestoneStage,
  WORKFLOW_TEMPLATE,
  type WorkflowStage,
  type WorkflowStageId,
  type WorkflowTemplate,
} from "./workflow-template";
import { ACCOUNTS } from "./demo-accounts";
import { BEFORE_PORTAL_WORDS } from "./clean-start";
import { closeOutTaskUpdate, deriveCloseOut, handoverEventOf, type CloseOutApi } from "./close-out";
import { houseEmails, isClientOfHouse } from "./client-match";
import { deriveDesk, type DeskApi } from "./desk";
import { applyDelegation, deriveHierarchy, type HierarchyApi } from "./hierarchy";
import { deriveHome, type HomeApi } from "./projects-home";
import { PROJECT_HREF } from "./project-routes";
import { moneyRowHref, stageRequestHref } from "./staff-routes";
import { deriveClientRequests, deskEvents, hoursBoughtInTab } from "./fees";
import { deriveProspects, draftStep1Of, type ProspectView } from "./prospects";
import { contractValue as contractOf, perimeterFromArea, type Priced } from "./estimate";
import { derivePricing, type PricingApi } from "./pricing";
import { deriveRateApprovals, draftRateApproval, type RateApi, type RateApprovalView } from "./rate-approval";
import { deriveDrawings, type DrawingsApi } from "./drawings";
import { deriveSite, progressEntries, reportedEntry, stageMaterialsOfType, type SiteApi } from "./site-stages";
import { instalmentName, receivedLeftWords, requestShortName, requestStatusWords, stageName, unitWords } from "./words";
import { REGISTER_PLAN_TASKS } from "./drawing-schedule";
import { SPEC_FOR_CATEGORY, type SpecId } from "./spec-sheets";
import { adoptState, clockTime, sampleDate, today as clockToday, thisWeek } from "./clock";
import { withoutReopenedStages } from "./stage-reopen";
import { orderKey, recordOrder } from "./record-order";
import { financialYear, nextUnder, numbersInOrder, yearPrefix } from "./doc-numbers";
import { activeDataset, type Dataset } from "./dataset";
import { sampleWords, seedRecords, type SeedSet } from "./seed";
import { deriveOnboarding, type OnboardApi } from "./onboard";
import { changeHoldsOf, countsInNetCost, deriveSiteChanges, siteChangeRecords, type SiteChangeApi } from "./site-changes";
import { deriveInstructions, instructionRecords, ordersInForce, orderSpansOf, type InstructionApi } from "./instructions";
import { materialsList as buildMaterialsList, stageOptions, type MaterialListLine, type StageOrderOptions } from "./materials-list";
import { projectSheetOf, type ProjectSheet } from "./project-sheet";
import { deriveInboxes, type InboxApi } from "./inboxes";
import { deriveRoleScreens, type RoleScreenApi } from "./role-screen";
import type { ProgressVideo } from "./site-data";

// The staff side's one pure derivation. Everything a register, a board or a ledger shows
// is worked out here from the seed in firm-data.ts and the events recorded in this tab.
// Iyer Residence's money comes from the client projection, so both sides always agree.

// The estimate arithmetic (4.5) is pure and kept in its own module; it is offered from here too.
export { estimate, estimateInputFor } from "./estimate";
export type { EstimateInput, EstimateResult, EstimateRow } from "./estimate";

/** Days after approval before a letter waiting for the bank counts as overdue. Sample threshold. */
const OVERDUE_AFTER_DAYS = 21;
/** Days a client approval may wait before the admin is told. */
const CLIENT_WAIT_DAYS = 7;
/** Days a request may go unseen before the admin is told. */
const UNSEEN_DAYS = 2;

// ---- Types ----

export type StripCell = {
  n: number;
  /** "Sign-up", "3", "5a". */
  label: string;
  state: "to-come" | "under-way" | "built" | "raised" | "approved" | "part-paid" | "paid";
  split?: "a" | "b";
  /** A split of this milestone is waiting for the client. */
  pendingSplit?: boolean;
  /** "Instalment 3, raised, with Meera". */
  words: string;
};

type MilestoneView = Omit<MilestoneSeed, "state"> & {
  state: MilestoneState;
  /** With GST. */
  total: number;
  /** With GST. */
  received: number;
  /** With GST: received from the bank and from the client. */
  bank: number;
  client: number;
  /** Set once a split is approved. */
  parts?: { label: string; amount: number; total: number }[];
  pendingSplit?: boolean;
  // Row n is instalment n and opens construction milestone n (workflow-template.ts).
  /** Construction milestone n's work. held: due to start, its instalment not received. Row 0: everything before construction. */
  work: "not-started" | "in-progress" | "done" | "held";
  workPercent: number;
  /** Planned start and end of milestone n (row 0: of pre-construction). */
  workStart: string;
  workEnd: string;
  workDoneOn?: string;
  /** The week instalment n falls due in (construction week; pre-construction week for the sign-up). */
  dueWeek: number;
  /** Monday of that week, as planned. */
  dueOn: string;
  /** The construction milestone the instalment falls inside; 0 before construction. */
  fallsIn: number;
  /** When that milestone (`fallsIn`) was finished, on the plan; the work an instalment's letter can point to. */
  fallsInDoneOn?: string;
};

export type ProjectView = Omit<ProjectSeed, "milestones" | "plan"> & {
  milestones: MilestoneView[];
  /**
   * Before GST: as signed plus every addendum (revised pricing and approved changes included).
   * The figure the instalments follow. Since 4 Dec the contract stays as signed: show this as the
   * "Net cost" (`netCost`), and only `signedContract` as the "Contract value".
   */
  contractValue: number;
  /** `contractValue` before GST, its GST and with GST: payments and demand letters are paid with GST. Label it "Net cost". */
  contract: Priced;
  /** The contract value as signed: before GST, its GST and with GST. The only figure labelled "Contract value". */
  signedContract: Priced;
  /** The Net cost: the signed contract value plus every addendum (`contract` under its own name; no other money). */
  netCost: Priced;
  /** The net cost differs from the signed contract value (an addendum was approved). */
  netCostChanged: boolean;
  valueHistory: { label: string; amount: number; at: string }[];
  /** 11 cells, or 12 after a split. */
  strip: StripCell[];
  /** "Building, stage 4". */
  stageWords: string;
  /** Before GST. */
  workDone: number;
  workDonePercent: number;
  /** Bills plus POs not yet billed, before GST. */
  costs: number;
  /** POs not yet billed, before GST. */
  committed: number;
  /** Bills, before GST. */
  spent: number;
  /** Receipts before GST plus hours bought, plus confirmed payments for client changes on site (before GST). */
  received: number;
  /** Null until milestone 1's work is done. */
  margin: number | null;
  marginPercent: number | null;
  cash: number;
  /** "Instalment 3, ₹10,27,780, with Meera", or "Stage 4, first floor block work, under way". */
  next: { n: number; words: string; amount?: number } | null;
  daysAtStage: number;
  /** The client as a turn word: "Meera" or "client". */
  clientWord: string;
  /** The plan generated from the workflow template, as it stands; null for a draft. */
  plan: PlanView | null;
  /** The construction milestone in hand (1 to 10), or null before and after construction. */
  currentMilestone: number | null;
  /**
   * The Project Head as at signing, whom the agreement names: the one a later head change
   * replaced (the earliest head.changed's `from`), else the head at opening. Undefined when the
   * deed names none: Iyer Residence's was signed before its head was chosen.
   */
  headAtSigning?: PersonId;
};

export type StampView = {
  /** The action alone: "PO uploaded". Use stampLine() for the full words. */
  words: string;
  at: string;
  by: PersonId;
  carbon?: {
    to: PersonId[];
    /** Recipients who are not people in the portal, such as other projects' clients. */
    others?: string[];
  };
};

type TurnItem = {
  /** Stable: "mr:MR-2026-0141", "pay:bhat:6", "task:t3". */
  id: string;
  projectId?: ProjectId;
  title: string;
  sentence: string;
  /** "3 days", "Due today", "Overdue", "With Meera". */
  margin: string;
  /** "2 days" under a "With ..." margin. */
  marginSub?: string;
  /** Draw the peg glyph: the client still has to speak. */
  client?: boolean;
  overdue?: boolean;
  days: number;
  href: string;
  action?: { label: string; href?: string };
  /** A second way to answer the same row, such as "Send back" beside "Accept". */
  alt?: { label: string; href?: string };
  figure?: string;
  /** Status words from the vocabulary, written once: ["PO in part", "Late for site"]. */
  status?: string[];
  /** The person's own work: shown under any project scope. */
  personal?: boolean;
  stamps: StampView[];
};

export type PoView = PoSeed & {
  vendor: string;
  /** The day the site marked this order received (audit F15: order by order); undefined while it is on its way. */
  receivedAt?: string;
  receivedBy?: PersonId;
  /** Before GST. */
  amount: number;
  gst: number;
  total: number;
  billed: boolean;
  lineWords: string[];
};

/**
 * A request's status as the office follows it. "With PM": a site engineer's request waiting on
 * the house's Project Manager's check; "Sent back": he returned it (Poetry, 19 Dec). Procurement
 * sees a request only once checked: its "New" is approved and not yet seen.
 */
export type RequestStatus = "With PM" | "Sent back" | "New" | "Seen" | "PO in part" | "PO uploaded" | "Delivered";

/**
 * An order of a request as the site may see it (Poetry, 19 Dec): when it was written, how much of
 * each line and whether it came. No vendor, no PO number on screen, no rate.
 */
export type SitePoView = Pick<PoView, "no" | "requestNo" | "at" | "receivedAt" | "receivedBy"> & { lines: { lineId: string; qty: number }[] };

/** A request as the site may see it: the request with its orders stripped of vendor, rates and money (siteRequestView). */
export type SiteRequestView = Omit<RequestView, "pos"> & { pos: SitePoView[] };

/** One sign-in, with its sign-out when there was one (Poetry, 19 Dec: logins tracked). */
export type SignInSession = { at: string; out?: string; account: string };

/** One chase of a request procurement has not ordered (request.escalated). */
export type RequestEscalation = { at: string; by: PersonId; byFirst: string; note?: string };

/** The Project Manager's check (Poetry, 19 Dec): waiting on him, done, or sent back. */
export type RequestApproval = "pending" | "approved" | "returned";

export type RequestView = RequestSeed & {
  projectName: string;
  /** The project's code ("CFS_504_MI"), the tag procurement and accounts read; "" until the project has one. */
  projectCode: string;
  /** Who raised it, in full: "Ravi Kumar". */
  raisedByName: string;
  /** The stage it is for (the same number as `n`): "Stage 4". */
  stageName: string;
  /** The stage's work: "First floor block work". */
  stageWork: string;
  /** Saved with no signal and not yet sent. */
  queued: boolean;
  sentAt: string;
  status: RequestStatus;
  late: boolean;
  /** @deprecated Site lines are never outside the estimate now; always false. */
  outside: boolean;
  /** Ordered so far, by line id. */
  ordered: Record<string, number>;
  /** "350 kg still to order", or null when every line is ordered. */
  stillToOrder: string | null;
  pos: PoView[];
  /** Days in the current status. */
  days: number;
  procurement: PersonId[];
  /** The house's Project Manager's check: pending, approved (or raised by him), returned. */
  approval: RequestApproval;
  /** The note the Project Manager approved with, if any. */
  approveNote?: string;
  /** The quantity to buy, by line id: what the Project Manager approved, else what was raised. */
  approvedQty: Record<string, number>;
  /** The quantity received so far, by line id (a receipt names less than ordered: "40 of 50"). */
  receivedQty: Record<string, number>;
  /** "40 of 50 bags received", one per short line, or null when nothing came short. */
  shortfall: string | null;
  /** Every chase of the request, oldest first. */
  escalations: RequestEscalation[];
  /** True while the time rule lets it be chased now (who may: firm.mayEscalate). */
  escalateReady: boolean;
  /** The house's Project Manager, who checks it (projectManagerOf), or null. */
  manager: PersonId | null;
  /** "Cement, OPC 53 grade, 50 bags", one per line. */
  lineWords: string[];
  /**
   * The request as the site follows it (Poetry, 19 Dec): saved (no signal, not sent), with-pm
   * (Sent, waiting on the Project Manager), returned (Sent back), approved (PM approved),
   * accepted (Seen, PO in part), dispatched (Ordered), received. "requested" is an older word
   * kept for saved records; it is no longer produced.
   */
  siteStatus: "saved" | "with-pm" | "returned" | "requested" | "approved" | "accepted" | "dispatched" | "received";
  /** "Saved, not sent", "With PM", "Sent back", "PM approved", "Accepted", "Ordered", "Received". */
  siteStatusWords: string;
  /** Its step on the five-step tracker (Sent · PM approved · Accepted · Ordered · Received), 1 to 5 (0 while saved and not sent). */
  siteStep: 0 | 1 | 2 | 3 | 4 | 5;
};

/** One photo or video update on a house as the site updates feed shows it (D10): never a text post. */
export type SiteFeedItem = {
  id: string;
  /** A week's (or a stage's) upload, or a photo post by the site team. */
  kind: "week" | "post";
  projectId: ProjectId;
  at: string;
  by: PersonId;
  byName: string;
  /** The poster's caption: the week's remarks, or the post's words. */
  caption: string;
  /** The construction stage it is about; null for a post that does not say. */
  stage: number | null;
  /** Photos from the device (data URLs or /public paths). */
  images: ChatImage[];
  /** The drawn site photos. */
  photos: PhotoKind[];
  videos: ProgressVideo[];
};

type LetterView = {
  letterNo: string;
  /** "0034". */
  short: string;
  projectId: ProjectId;
  projectName: string;
  n: number;
  milestoneName: string;
  raisedAt: string;
  raisedBy?: PersonId;
  acceptedAt?: string;
  approvedAt?: string;
  /** Before GST. */
  amount: number;
  /** With GST. */
  total: number;
  received: number;
  bank: number;
  client: number;
  state: "raised" | "approved" | "part-paid" | "paid";
  /** ["Part paid", "Overdue 18 days"]. */
  status: string[];
  overdueDays: number;
  /** Days with the client (raised) or since approval. */
  days: number;
  receipts: Receipt[];
};

/** Who struck a line out of the record, when, and why. */
type DeletedMark = { at: string; by: PersonId; reason: string };

/**
 * A catalogue material as it stands after the admin's changes, struck ones kept: `subs`
 * holds its live sizes and `deletedSubs` the struck ones, so an old request still reads.
 */
export type CatalogueLine = CatalogueItem & {
  deleted?: DeletedMark;
  deletedSubs: { name: string; deleted: DeletedMark }[];
};

export type BillView = {
  id: string;
  projectId: ProjectId;
  n: number;
  vendorId?: string;
  vendor: string;
  poNo?: string;
  billNo: string;
  /** Before GST. */
  amount: number;
  gst: number;
  on: string;
  enteredBy?: PersonId;
  enteredAt?: string;
  label: string;
  earlier: boolean;
  /** Set once the admin deletes the bill: it leaves spent and costs, and its PO is unbilled again. */
  deleted?: DeletedMark;
};

export type RevisionView = {
  id: string;
  projectId: ProjectId;
  item: string;
  amount: number;
  days: number;
  specSheet: string;
  raisedAt: string;
  raisedBy: PersonId;
  status: "approved" | "with-client" | "changes-asked" | "declined";
  /** "Approved, Addendum 2", "With Meera", "Meera asked for changes". */
  statusWords: string;
  heldUntil?: string;
  changeId?: string;
  addendum?: string;
  lands: { n: number; amount: number }[];
  fromRequest?: string;
};

export type TaskView = TaskSeed & {
  personName: string;
  assignedByName: string;
  projectName: string;
  hoursLogged: number;
  /** "Due today", "Overdue", ... or null for standing tasks. */
  due: string | null;
  overdue: boolean;
  /** The words for the row: "Due today", "With Vikram", "Sent back", "Accepted". */
  statusWords: string;
  /** The files of the latest hand-in ("window-detail.pdf"), for the reviewer; [] when none were sent. */
  files: string[];
};

type CreditView = {
  projectId: ProjectId;
  before: Pool;
  during: Pool;
  current: "before" | "during";
  left: number;
  low: boolean;
  over: number;
  added: CreditAddition[];
};

type CreditRequestView = {
  id: string;
  projectId: ProjectId;
  by: string;
  hours: number;
  at: string;
  days: number;
  open: boolean;
};

export type DraftView = Draft & {
  stepsDone: number;
  /** The next step to do, or null when all four are done. */
  nextStep: number | null;
  /** One sentence on what is missing. */
  missing: string;
  /**
   * Whether step 1 names an owner. Step 1 is done with the layout and plot number, but the
   * workspace opens only with an owner's name (it names the house and makes the code): until
   * then `missing` says "Add the owner's name in step 1 to open the workspace."
   */
  ownerNamed: boolean;
  opened: boolean;
  openedAt?: string;
  projectId?: ProjectId;
  /**
   * Filled in from a converted prospect's enquiry (step 1, the sign-up money); the rest is for
   * step 2, `specId` being the spec its category points to.
   */
  fromProspect?: { prospectId: string; category: CategoryId; specId: SpecId; plotArea: number; bedrooms: number; budget: number };
  /**
   * What a lead's sign-up fills in (A): shown in a step's fields with a quiet hint while that step
   * is not saved; BD reviews and presses Save as for any step (nothing here counts as saved).
   * Step 1 from the enquiry, step 2 the category, spec and plot area from the enquiry and the
   * spec sheet's rate (never a built-up area), step 3 the sign-up money from the conversion.
   */
  prefill?: DraftPrefill;
  /**
   * The workspace may open (C): steps 1 to 3 saved, an owner named, the rate not held, not opened
   * yet. Step 4 (the team) is optional: opened without it, the team is suggested; saved, everyone
   * on it must still hold their place (`teamProblem`).
   */
  canOpen: boolean;
  /** Someone on the saved team left or changed posts before the workspace opened: who, and what to choose again. Null once opened. */
  teamProblem: DraftTeamProblem | null;
  /** Steps 1 to 3 are saved and step 4 is not: show step 4 as optional ("The Head Architect can confirm the team later"). */
  teamOptional: boolean;
  /**
   * The step 2 rate against its spec sheet (rate-approval.ts); null until a spec is saved. When
   * `blocked`, the agreement (step 3) cannot be saved nor the workspace opened: a rate below the
   * sheet waits for the Business Head's approval. `missing` then names it.
   */
  rateApproval: RateApprovalView | null;
};

type ProjectSchedule = ScheduleChange & { projectId: ProjectId };

/** The hint beside a field filled in from a lead's sign-up. */
export type PrefillHint = "From the enquiry" | "From the estimate" | "From the sign-up" | "From the spec sheet";

/** The fields a lead's sign-up fills in, as the hints name them. */
export type PrefillField =
  | "clients"
  | "owners"
  | "phone"
  | "email"
  | "address"
  | "layout"
  | "plotNo"
  | "plotPerimeter"
  | "category"
  | "specId"
  | "plotArea"
  | "area"
  | "rate"
  | "signUp";

/** A draft's values from the lead it came from (DraftView.prefill). */
export type DraftPrefill = {
  prospectId: string;
  /** Step 1 as the enquiry gives it: the owner (name, phone, email), the layout code, plot no. when known and the locality. */
  step1: NonNullable<Draft["step1"]> & { owners: ProjectOwner[] };
  /**
   * Step 2: the category and its spec, the plot area, and the rate (the spec sheet's, or a shared
   * estimate's). `area` only from an estimate: never invented. No estimate is kept for a lead
   * before sign-up today, so `area` is undefined and the rate is the sheet's.
   */
  step2: { category: CategoryId; specId: SpecId; plotArea?: number; area?: number; rate: number | null };
  /** Step 3: the sign-up money, its date and UTR, from the conversion. */
  step3: { signUp?: { amount: number; on: string; reference: string } };
  /** The hint for each field filled in (a field left empty has none). */
  hints: Partial<Record<PrefillField, PrefillHint>>;
};

export type DesignView = {
  projectId: ProjectId;
  designId: string;
  title: string;
  version: number;
  status: "awaiting" | "approved" | "changes-requested";
  sentAt: string;
  by: string;
  /** Days with the client while awaiting. */
  days: number;
};

/** The firm's registers before the BD and architect refinement (desk.ts) is laid over them. */
/**
 * An invite link made for a person: a client per owner when her workspace opens, or a staff
 * member when added. The link is /invite/<token>; she signs in with `signInId` once she sets a password.
 */
export type InviteView = {
  token: string;
  personId: PersonId;
  name: string;
  first: string;
  role: Person["role"];
  /** The ID she signs in with ("aditi.kulkarni"). */
  signInId: string;
  phone: string;
  email: string;
  projectId?: ProjectId;
  projectName?: string;
  /** "/invite/<token>". */
  link: string;
  createdAt: string;
  createdBy: PersonId;
  /** The last time it was sent again. */
  resentAt?: string;
  /** When she first signed in (a stamp), or undefined while she has not. */
  signedInAt?: string;
};

export type FirmCore = OnboardApi & {
  /** The records the tab started from: "sample" or "empty" (lib/dataset.ts). */
  dataset: Dataset;
  /** The tab's day, the same as today() (lib/clock.ts). */
  today: string;
  /** Who holds each post (People > Posts). Read through postHolder(firm, post) in lib/posts.ts. */
  postHolders: Record<PostId, PersonId[]>;
  /** Every invite link made in this tab, oldest first. */
  invites: InviteView[];
  /** The invite a link's token names, or undefined. */
  inviteFor: (token: string) => InviteView | undefined;
  /** A person's newest invite, or undefined (the sample's people have none). */
  inviteOf: (personId: PersonId) => InviteView | undefined;
  /**
   * When a person first signed in (a stamp or date), or undefined. The sample's own client
   * sign-ins come from the record (`projectId` names the house whose date to give); anyone else's
   * from a sign-in made here through an invite. A co-owner with no sign-in has none.
   */
  signedInOn: (personId: PersonId, projectId?: ProjectId) => string | undefined;
  /** A person's sign-ins in this tab's record, newest first, each with its sign-out when there was one (Poetry, 19 Dec). */
  signInsOf: (personId: PersonId) => SignInSession[];
  /** A person's newest sign-in stamp, or undefined. */
  lastSignIn: (personId: PersonId) => string | undefined;
  /** Whether a person signed in on the tab's day. */
  signedInToday: (personId: PersonId) => boolean;
  /** Whether `viewer` sees `personId`'s sign-ins: the admin, or the Project Manager of a house the site engineer is on. */
  seesSignIns: (viewer: PersonId, personId: PersonId, projectId?: ProjectId) => boolean;
  /** Whether a Project Manager runs a house (managesSite in firm-data.ts): his own houses only. */
  managesSite: (personId: PersonId, projectId: ProjectId) => boolean;
  /** Whether `viewer` may chase a request now: its raiser or the house's Project Manager, under the time rule. */
  mayEscalate: (no: string, viewer: PersonId) => boolean;
  /** Whether `person` buys for a house (Poetry, 19 Dec): the procurement lead, or one of its procurement team, active. */
  buysFor: (projectId: ProjectId, person: PersonId) => boolean;
  /** Whether a person books crews for a house: procurement, even when they keep the accounts too (no order or money is written). */
  booksCrewsFor: (projectId: ProjectId, person: PersonId) => boolean;
  /** The day procurement gave stage n's green signal (or the sample's money counts as one), or null. */
  clearedOn: (projectId: ProjectId, n: number) => string | null;
  /** Why `by` may not give stage n's green signal now (GREEN_SIGNAL_WORDS), or null when he may. */
  greenSignalProblem: (projectId: ProjectId, n: number, by: PersonId) => GreenSignalProblem | null;
  /**
   * The "Get Poetry ready" lines looked over in this tab: marked done (setup.checked), or edited
   * (a template, a spec sheet, stage materials, the fee rule, a rack rate, a vendor or catalogue line).
   */
  setupChecked: string[];
  /** A project type's material list for construction stage n as new projects get it (Setup > Stage materials). */
  stageMaterialsFor: (category: CategoryId, n: number) => StageMaterialLine[];
  /** The appraisal records per person (the sample's before the record; none on empty data). */
  performance: PerformanceRow[];
  /** Training blocks per person (the sample's; none on empty data). */
  courses: SeedSet["courses"];
  /** The appraisal cycle: the sample's May to Nov 2026, or the six months to today on empty data. */
  appraisalPeriod: { from: string; to: string; label: string };
  /** The site tasks the sample began with (a request's task, for older requests). */
  siteTaskSeeds: SeedSet["siteTasks"];
  /** The onboarding draft a project came from, or undefined (running and sample projects have none, Kulkarni excepted). */
  draftOfProject: (projectId: ProjectId) => DraftView | undefined;
  people: Person[];
  projects: ProjectView[];
  requests: RequestView[];
  pos: PoView[];
  letters: LetterView[];
  bills: BillView[];
  revisions: RevisionView[];
  tasks: TaskView[];
  time: TimeEntry[];
  credits: CreditView[];
  creditRequests: CreditRequestView[];
  additions: CreditAddition[];
  posts: Post[];
  log: LogEntry[];
  drafts: DraftView[];
  /** Every vendor, deleted ones kept with `deleted` set: leave those out of any choice. */
  vendors: Vendor[];
  /** The catalogue to choose from: the admin's adds and renames in, deleted lines out. */
  catalogue: CatalogueItem[];
  /** The catalogue with deleted lines kept and marked, for the admin and for old requests. */
  catalogueAll: CatalogueLine[];
  /** The category templates after the admin's changes; a new project starts from these. */
  templates: Template[];
  /** "Your turn", ordered: overdue first, then by days waited, longest first. */
  turns: (person: PersonId, scope: ProjectId | "all") => TurnItem[];
  /** Admin "Waiting on you". */
  exceptions: TurnItem[];
  // Also worked out here, so no screen counts for itself.
  receipts: Receipt[];
  designs: DesignView[];
  scheduleChanges: ProjectSchedule[];
  /** The cottage's revised pricing in the older screens' words; the record itself is revisedPricingFor("iyer-cottage"). */
  cottage: { estimate: "waiting" | "approved"; schedule: "waiting" | "approved"; approvedAt?: string };
  nextRequestNo: string;
  nextPoNo: string;
  nextLetterNo: string;
  nextRevisionNo: string;
  stampsFor: (id: string) => StampView[];
  hoursThisWeek: (person: PersonId) => number;
  person: (id: PersonId) => Person | undefined;
  project: (id: ProjectId) => ProjectView | undefined;

  // ---- The redesigned portal (derived in portal.ts) ----
  /** The payment stages of a project, sign-up first: locked, due, payment made, received. */
  payments: (id: ProjectId) => PaymentStageView[];
  /** Every project's payment stages, for finance's Money in. */
  paymentStages: PaymentStageView[];
  /** Planned and expected dates per milestone, with the days client changes added. */
  timeline: (id: ProjectId) => TimelineView | null;
  /** Stage-wise design items: floor plan, 3D elevation, final cost estimate. */
  designStages: (id: ProjectId) => DesignStageView[];
  /** The project thread oldest first, with sides and ticks. */
  chat: (id: ProjectId) => ChatPost[];
  /** Posts from the other side since `side` last opened the thread. */
  unread: (id: ProjectId, side: "client" | "team") => number;
  /** The site engineer's tasks for the stage under way, or null. */
  siteStage: (id: ProjectId) => SiteStageView | null;
  /**
   * The site updates feed (D10): every photo and video upload on a house (weekly and stage
   * uploads, and the site team's photo posts), newest first. No text posts, nothing from the client.
   */
  siteFeed: (id: ProjectId) => SiteFeedItem[];
  /** The house's project sheet (PID): facts and its specification with no money in it; null for an unknown house. */
  projectSheet: (id: ProjectId) => ProjectSheet | null;
  /** Every material and size a stage's Order offers (materials-list.ts; Poetry's own list when it comes). */
  materialsList: MaterialListLine[];
  /** A stage's Order dropdown: its own list first, then the whole list. */
  stageOrderOptions: (id: ProjectId, n: number) => StageOrderOptions;
  /** Labour and services for site tasks, every project. */
  workOrders: WorkOrderView[];
  /** Drawings of building projects that are received or due within three weeks (drawings.ts). */
  siteDrawings: TaskDrawingView[];
  nextWorkOrderNo: string;

  // ---- Poetry's workflow (workflow-template.ts, workflow-plan.ts) ----
  /** The stages, tasks, owners, weeks and instalments every plan is generated from. */
  workflow: WorkflowTemplate;
  /** A project's plan: every task dated, owned and with its state. Null for a draft with no plan. */
  plan: (id: ProjectId) => PlanView | null;
  /** Every plan task given to a person, open ones first, across projects. */
  planTasksFor: (person: PersonId) => PlanView["tasks"];
} & PricingApi &
  RateApi &
  DrawingsApi &
  SiteApi &
  SiteChangeApi &
  InstructionApi &
  CloseOutApi &
  HierarchyApi<ProjectView>;

/** The registers with the BD and architect refinement from desk.ts laid over them. */
type FirmBase = FirmCore & DeskApi;

/**
 * Everything the staff screens read: the registers, the BD and architect refinement from
 * desk.ts, and the Projects page's cards (projects-home.ts), which count each person's Today rows.
 */
export type Firm = FirmBase & HomeApi & InboxApi & RoleScreenApi;

// ---- Small helpers ----

/** A vendor's areas, trimmed, blanks and repeats (any case) out: "Jayanagar , jayanagar" is one. */
export function cleanAreas(areas: string[]): string[] {
  const seen = new Set<string>();
  return areas
    .map((a) => a.trim().replace(/\s+/g, " "))
    .filter((a) => {
      const key = a.toLowerCase();
      if (!a || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
}

/** Whether a vendor serves a place ("Near this site"): any of its areas equals it, case and spaces aside. */
export function servesPlace(vendor: Pick<Vendor, "areas" | "area">, place: string): boolean {
  const key = place.trim().toLowerCase();
  return !!key && (vendor.areas ?? [vendor.area]).some((a) => a.trim().toLowerCase() === key);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function lowerFirst(text: string): string {
  // Names that start with capitals ("RCC work") keep them.
  if (/^[A-Z]{2}/.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * The work an instalment row stands on: the milestone it falls inside ("First floor block
 * work" for instalment 5), not the milestone it opens. Before construction, the row's name.
 */
function fallsInWords(m: { fallsIn: number; name: string }): string {
  const short = m.fallsIn > 0 ? milestoneStage(m.fallsIn)?.short : undefined;
  const words = short ?? m.name;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const SITE_STATUS_WORDS = {
  saved: "Saved, not sent",
  "with-pm": "With PM",
  returned: "Sent back",
  requested: "Requested",
  approved: "PM approved",
  accepted: "Accepted",
  dispatched: "Ordered",
  received: "Received",
} as const;

/**
 * A request's status as the site follows it (Poetry, 19 Dec): With PM until the house's Project
 * Manager checks it, PM approved (New to procurement), Accepted (Seen, PO in part), Ordered (PO
 * sent), Received; Sent back when he returned it.
 */
function siteStatusOf(queued: boolean, status: RequestStatus): Pick<RequestView, "siteStatus" | "siteStatusWords" | "siteStep"> {
  const siteStatus: RequestView["siteStatus"] =
    status === "Delivered"
      ? "received"
      : queued
        ? "saved"
        : status === "Sent back"
          ? "returned"
          : status === "With PM"
            ? "with-pm"
            : status === "PO uploaded"
              ? "dispatched"
              : status === "Seen" || status === "PO in part"
                ? "accepted"
                : "approved";
  const step = { saved: 0, "with-pm": 1, returned: 1, requested: 1, approved: 2, accepted: 3, dispatched: 4, received: 5 } as const;
  return { siteStatus, siteStatusWords: SITE_STATUS_WORDS[siteStatus], siteStep: step[siteStatus] };
}

/** How long after the Project Manager's check procurement may go without seeing a request before it may be chased, and how near its day. */
export const ESCALATE_AFTER_DAYS = 1;
export const ESCALATE_NEEDED_WITHIN_DAYS = 3;
/** The most a request line may ask for, as the order window caps it. */
export const REQUEST_QTY_MAX = 100000;

/** Whole days from a date or timestamp to the demo's day. */
export function daysSince(at: string): number {
  return Math.max(0, daysBetween(datePart(at), clockToday()));
}

/** Why a green signal may not be given (Poetry, 19 Dec): GREEN_SIGNAL_WORDS says each. */
export type GreenSignalProblem = "not-procurement" | "no-stage" | "not-paid" | "given" | "complete";

export const GREEN_SIGNAL_WORDS: Record<GreenSignalProblem, string> = {
  "not-procurement": "Only procurement gives the green signal",
  "no-stage": "There is no such stage",
  "not-paid": "The instalment is not in full yet",
  given: "The green signal is already given",
  complete: "The stage is complete",
};

/** "Today", "1 day", "3 days". */
export function ageWords(days: number): string {
  return days <= 0 ? "Today" : dayCount(days);
}

type Ev<K extends FirmEvent["kind"]> = Extract<FirmEvent, { kind: K }>;

// Which page a person reads a kind of row on.
function pageFor(person: PersonId, people: Person[], topic: "requests" | "money" | "costs" | "tasks" | "home"): string {
  const role = people.find((p) => p.id === person)?.role;
  if (role === "client") return topic === "money" ? "/client/payments" : "/client";
  // The site's requests live in their stages' Order material tabs and are listed on Tasks (Poetry, 19 Dec).
  if (role === "site") return topic === "requests" || topic === "tasks" ? "/staff/site/tasks" : "/staff/site";
  // Procurement and accounts work inside each project, by stage (Poetry, 19 Dec): a row with no
  // stage of its own opens their Today.
  if (role === "finance") return "/staff/finance";
  if (role === "architect") return topic === "tasks" ? "/staff/architect/tasks" : "/staff/architect";
  if (role === "bd") return "/staff/bd";
  return "/staff/admin";
}

function catalogueName(id: string, catalogue: CatalogueItem[]): string {
  return catalogue.find((item) => item.id === id)?.name ?? id;
}

/** "Cement, OPC 53 grade, 50 bags". */
function lineWords(line: RequestLine, catalogue: CatalogueItem[] = firmCatalogue): string {
  return `${catalogueName(line.material, catalogue)}, ${line.sub}, ${line.qty.toLocaleString("en-IN")} ${unitWords(line.unit)}`;
}

// ---- The admin's changes, read back ----
// The admin's writers give structured fields beside each sentence (`edit`, `target`,
// `template`, `patch.role`). Events recorded before they did are read from the sentences,
// whose words are fixed (see components/admin/admin-data.ts).

const ROLE_WORDS: Record<StaffRole, string> = STAFF_ROLE_WORDS;

/**
 * What the site team was called in sentences recorded before the role became the Project
 * Manager's ("Site engineers", "Site team"), and its members' name from 12 to 19 Dec ("Project
 * engineers"): older sentences still read.
 */
const EARLIER_ROLE_WORDS: Partial<Record<StaffRole, string[]>> = { site: ["Site engineers", "Site team", "Project engineers"] };

/** "Moved Ananya Rao from Architects to Site engineers." gives "site". */
function roleMovedTo(change: string): StaffRole | undefined {
  if (!change.startsWith("Moved ")) return undefined;
  return (Object.keys(ROLE_WORDS) as StaffRole[]).find((role) =>
    [ROLE_WORDS[role], ...(EARLIER_ROLE_WORDS[role] ?? [])].some((words) => change.endsWith(` to ${words}.`)),
  );
}

const UNIT_WORDS: CatalogueUnit[] = ["bags", "kg", "cu ft", "nos", "sq ft", "lengths"];

function catalogueEditOf(change: string, itemNamed: (name: string) => CatalogueItem | undefined): CatalogueEdit | undefined {
  let m: RegExpExecArray | null;
  if ((m = /^Added the material '(.+)', counted in (.+), to the catalogue\.$/.exec(change))) {
    const unit = UNIT_WORDS.find((u) => u === m?.[2]) ?? "nos";
    return { op: "add-item", name: m[1], unit };
  }
  if ((m = /^Added '(.+)' to (.+) in the catalogue\.$/.exec(change))) {
    const item = itemNamed(m[2]);
    return item ? { op: "add-sub", itemId: item.id, sub: m[1] } : undefined;
  }
  if ((m = /^Renamed the material '(.+)' to '(.+)' in the catalogue\.$/.exec(change))) {
    const item = itemNamed(m[1]);
    return item ? { op: "rename-item", itemId: item.id, to: m[2] } : undefined;
  }
  if ((m = /^Renamed '(.+)' to '(.+)' under (.+) in the catalogue\.$/.exec(change))) {
    const item = itemNamed(m[3]);
    return item ? { op: "rename-sub", itemId: item.id, from: m[1], to: m[2] } : undefined;
  }
  return undefined;
}

function catalogueTargetOf(what: string, itemNamed: (name: string) => CatalogueItem | undefined): DeletedTarget | undefined {
  let m: RegExpExecArray | null;
  if ((m = /^the material '(.+)' from the catalogue$/.exec(what))) {
    const item = itemNamed(m[1]);
    return item ? { kind: "catalogue-item", itemId: item.id } : undefined;
  }
  if ((m = /^'(.+)' from (.+) in the catalogue$/.exec(what))) {
    const item = itemNamed(m[2]);
    return item ? { kind: "catalogue-sub", itemId: item.id, sub: m[1] } : undefined;
  }
  return undefined;
}

/** "Changed the Farmhouse template: rate from ₹2,400 to ₹2,500 per sq ft; instalment 3 from 15% to 14%." (Older lines say "milestone".) */
function applyTemplateWords(t: Template, change: string): void {
  const colon = change.indexOf(": ");
  if (colon < 0) return;
  const rupees = (text: string) => Number(text.replace(/[₹,]/g, ""));
  const body = change.slice(colon + 2).replace(/\.$/, "");
  for (const part of body.split("; ")) {
    let m: RegExpExecArray | null;
    const row = (n: string) => t.milestones.find((x) => x.n === Number(n));
    if ((m = /^rate from (₹[\d,]+) to (₹[\d,]+) per sq ft$/.exec(part))) t.ratePerSqFt = rupees(m[2]);
    else if ((m = /^(?:milestone|instalment) (\d+) from (\d+)% to (\d+)%$/.exec(part))) {
      const r = row(m[1]);
      if (r) r.percent = Number(m[3]);
    } else if ((m = /^(?:milestone|instalment) (\d+) named '(.*)'$/.exec(part))) {
      const r = row(m[1]);
      if (r) r.name = m[2];
    } else if ((m = /^(?:milestone|instalment) (\d+) covers '(.*)'$/.exec(part))) {
      const r = row(m[1]);
      if (r) r.covers = m[2];
    }
  }
}

function copyTemplate(t: Template): Template {
  return { ...t, milestones: t.milestones.map((m) => ({ ...m })), partB: t.partB.map((b) => ({ ...b })) };
}

// ---- The derivation ----

/** An ISO date moved by whole months (the day kept, or the month's last). */
function addMonthsIso(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** People who sign in with the sample's own accounts (demo-accounts.ts). */
const SAMPLE_SIGN_INS = new Set<PersonId>(ACCOUNTS.map((a) => a.person));

/** "Kulkarni Residence" from "Aditi Kulkarni"; "New client" with no name. */
export function residenceName(client: string | undefined): string {
  const last = (client ?? "").trim().split(/\s+/).filter(Boolean).pop();
  return last ? `${last} Residence` : "New client";
}

/** The owners onboarding step 1 entered: each client, the first with the step's phone and email. */
function ownersOf(step1: Draft["step1"]): ProjectOwner[] {
  if (!step1) return [];
  if (step1.owners?.length) return step1.owners.map((o) => ({ ...o }));
  return step1.clients.filter((c) => c.trim()).map((name, i) => ({ name, phone: i === 0 ? step1.phone : "", email: i === 0 ? step1.email : "" }));
}

/**
 * What a converted lead fills in on a draft (DraftView.prefill), from the enquiry and the
 * sign-up. The rate is the spec sheet's, set once the sheets are worked out (deriveFirm).
 */
function draftPrefillOf(p: ProspectView): DraftPrefill {
  const step1 = draftStep1Of(p);
  const owners: ProjectOwner[] = p.owner.trim() ? [{ name: p.owner.trim(), phone: p.phone.trim(), email: p.email.trim() }] : [];
  const hints: DraftPrefill["hints"] = {};
  const enquiry = "From the enquiry" as const;
  if (owners.length) hints.clients = hints.owners = enquiry;
  if (step1.phone) hints.phone = enquiry;
  if (step1.email) hints.email = enquiry;
  if (step1.address) hints.address = enquiry;
  if (step1.layout) hints.layout = enquiry;
  if (step1.plotNo) hints.plotNo = enquiry;
  if (step1.plotPerimeter) hints.plotPerimeter = enquiry;
  hints.category = hints.specId = enquiry;
  if (p.plotArea > 0) hints.plotArea = enquiry;
  if (p.signUp) hints.signUp = "From the sign-up";
  return {
    prospectId: p.id,
    step1: { ...step1, owners },
    step2: { category: p.category, specId: SPEC_FOR_CATEGORY[p.category], plotArea: p.plotArea > 0 ? p.plotArea : undefined, rate: null },
    step3: { signUp: p.signUp ? { ...p.signUp } : undefined },
    hints,
  };
}

/** The construction milestone in hand on a house whose plan is done through `doneThrough` (the stage after it), or null when that is not a construction stage. */
function inHandAtPortal(doneThrough: WorkflowStageId | null): number | null {
  const stages = WORKFLOW_TEMPLATE.stages;
  const next = doneThrough ? stages.findIndex((s) => s.id === doneThrough) + 1 : 0;
  return stages[next]?.milestone ?? null;
}

/** The workflow stage finished when instalments up to `paidUpTo` are in: the construction stage before it, or design. */
function doneThroughFor(paidUpTo: number): WorkflowStageId | null {
  if (paidUpTo >= 2) return (milestoneStage(paidUpTo - 1)?.id as WorkflowStageId | undefined) ?? null;
  if (paidUpTo >= 1) return (WORKFLOW_TEMPLATE.stages.filter((s) => s.phase === "pre-construction").pop()?.id as WorkflowStageId | undefined) ?? null;
  return null;
}

/**
 * The stage in hand on a draft "already being built" with instalments up to `paidUpTo` in: the
 * one after doneThroughFor (construction stage `paidUpTo` once building; the first stage when
 * only the sign-up is in). Its plan is laid so this stage starts the week the workspace opens.
 */
export function underWayStageFor(paidUpTo: number): WorkflowStage {
  const stages = WORKFLOW_TEMPLATE.stages;
  const done = doneThroughFor(paidUpTo);
  const next = done ? stages.findIndex((s) => s.id === done) + 1 : 0;
  return stages[Math.min(Math.max(0, next), stages.length - 1)];
}

/** The later of two ISO dates. */
function laterDay(a: string, b: string): string {
  return a > b ? a : b;
}

/** The earlier of two ISO dates. */
function earlierDay(a: string, b: string): string {
  return a < b ? a : b;
}

/** A project a draft opens into when the seed has none: everything else comes from the draft as it opens. */
function blankProject(id: ProjectId, by: PersonId, category: CategoryId): ProjectSeed {
  return {
    id,
    code: "",
    layout: "",
    plotNo: "",
    name: "",
    category,
    place: "",
    address: "",
    maps: "",
    lat: 0,
    lng: 0,
    clients: [],
    clientEmail: "",
    builtUpArea: 0,
    ratePerSqFt: 0,
    plotPerimeter: 0,
    onboardedBy: by,
    originalValue: 0,
    revisions: [],
    team: { poc: by, head: "", architects: [], engineers: [], procurement: [] },
    handoff: "",
    phase: "draft",
    milestones: [],
    billsBefore: {},
  };
}

export function deriveFirm(state: DemoState, given?: Projection): Firm {
  // The clock and the seed tell this state's dataset and day (lib/clock.ts, lib/seed.ts).
  adoptState(state);
  // A stage reopened by its Project Manager reads open again (audit F39).
  const events: FirmEvent[] = withoutReopenedStages(state.events ?? []);
  const projection = given ?? derive(state);
  const of = <K extends FirmEvent["kind"]>(kind: K) => events.filter((e): e is Ev<K> => e.kind === kind);
  // Client changes on site and instructions to site, as recorded (site-changes.ts, instructions.ts):
  // read first, because they hold stages and an approved change's cost joins the Net cost.
  const changeRecords = siteChangeRecords(events);
  const { records: instructionRecs, holdStates } = instructionRecords(events);
  /** Before GST: the changes a client approved with a cost on a house. */
  const approvedChangeCost = (id: ProjectId) =>
    changeRecords.filter((c) => c.projectId === id && countsInNetCost(c)).reduce((s, c) => s + (c.amount ?? 0), 0);

  // A client's corrections, with what she was called and her email before each, for her houses.
  const detailMoves: { projectId: ProjectId; name: string; email: string; patch: Partial<Record<ClientDetailField, string>> }[] = [];
  // People, with anyone added and every change the admin made.
  const people: Person[] = seedRecords().people.map((p) => ({ ...p, access: [...p.access], teams: [...p.teams] }));
  for (const e of events) {
    if (e.kind === "person.added") people.push({ ...e.person });
    else if (e.kind === "person.changed") {
      const p = people.find((x) => x.id === e.person);
      if (!p) continue;
      if (e.patch) Object.assign(p, e.patch);
      const moved = e.patch?.role ? undefined : roleMovedTo(e.change);
      if (moved) p.role = moved;
    } else if (e.kind === "access.given") {
      const p = people.find((x) => x.id === e.personId);
      if (p && !p.access.includes(e.access)) p.access.push(e.access);
    } else if (e.kind === "member.added") {
      const p = people.find((x) => x.id === e.personId);
      if (p && !p.teams.includes(e.team)) p.teams.push(e.team);
    } else if (e.kind === "client.details-changed") {
      // A client's own correction (Getting started): her name, phone and email here; the houses
      // that name her follow below (detailMoves), so she still signs in for them.
      const p = people.find((x) => x.id === e.personId);
      if (!p || p.role !== "client") continue;
      detailMoves.push({ projectId: e.projectId, name: p.name, email: p.email ?? "", patch: e.patch });
      if (e.patch.name) {
        p.name = e.patch.name;
        p.first = e.patch.name.split(/\s+/)[0] ?? p.first;
      }
      if (e.patch.phone) p.phone = e.patch.phone;
      if (e.patch.email) p.email = e.patch.email;
    }
  }
  const nameOf = (id: PersonId) => people.find((p) => p.id === id)?.name ?? id;
  const firstOf = (id: PersonId) => people.find((p) => p.id === id)?.first ?? id;

  // The firm's posts: today's holders to start with, then whoever the admin named on People.
  // The helpers in firm-data.ts (isBusinessHead, isProjectManager, ...) answer from these.
  const postHolders = {} as Record<PostId, PersonId[]>;
  for (const post of POST_IDS) postHolders[post] = DEFAULT_POSTS[post].filter((id) => people.some((p) => p.id === id));
  for (const e of of("posts.set")) postHolders[e.post] = e.people.filter((id) => people.some((p) => p.id === id));
  // A post is held only by someone in the role it needs (an older state may have moved the holder).
  for (const post of POST_IDS) postHolders[post] = postHolders[post].filter((id) => people.find((p) => p.id === id)?.role === POST_ROLE[post]);
  // The accountant's work (Money in, confirming, letters, bills) follows the Accountant post and
  // nothing else: its holder has the finance access, and nobody else does.
  for (const p of people) {
    const accountant = p.role === "finance" && postHolders.accountant.includes(p.id);
    if (accountant && !p.access.includes("finance")) p.access = [...p.access, "finance"];
    else if (!accountant && p.access.includes("finance")) p.access = p.access.filter((a) => a !== "finance");
  }
  setLivePosts(postHolders);
  const postFirstOr = (post: PostId, words: string) => {
    const id = postHolderId(post);
    return id ? firstOf(id) : words;
  };

  // Vendors, with any the admin deleted kept and marked. Their rates move with each PO below.
  const vendors: Vendor[] = [...seedRecords().vendors, ...of("vendor.added").map((e) => e.vendor)].map((v) => ({
    ...v,
    // Older records name one area only: it serves that area (Poetry, 19 Dec).
    areas: cleanAreas(v.areas ?? [v.area]),
    rates: v.rates.map((r) => ({ ...r })),
  }));
  for (const e of of("vendor.areas-set")) {
    const vendor = vendors.find((v) => v.id === e.vendorId);
    if (vendor) vendor.areas = cleanAreas(e.areas);
  }
  for (const e of of("record.deleted")) {
    const target = e.target;
    const id = target?.kind === "vendor" ? target.vendorId : vendors.find((v) => e.what === `vendor '${v.name}'`)?.id;
    const vendor = vendors.find((v) => v.id === id);
    if (vendor && !vendor.deleted) vendor.deleted = { at: e.at, by: e.by, reason: e.reason };
  }
  const vendorName = (id?: string) => vendors.find((v) => v.id === id)?.name ?? "";

  // The category templates as the admin left them. A project opened here starts from these.
  const liveTemplates: Template[] = seedTemplates.map(copyTemplate);
  for (const e of of("template.changed")) {
    const i = liveTemplates.findIndex((t) => t.id === e.templateId);
    if (i < 0) continue;
    if (e.template) liveTemplates[i] = copyTemplate({ ...e.template, id: e.templateId });
    else applyTemplateWords(liveTemplates[i], e.change);
  }
  const templateOf = (id: CategoryId) => liveTemplates.find((t) => t.id === id) ?? liveTemplates[0];

  // Drafts, with the steps saved here and whether the workspace was opened. A prospect who
  // paid the sign-up (prospect.converted) fills in the sign-up money; the rest of what the lead
  // told us waits in `prefill` for BD to review and save, step by step (nothing counts as saved).
  const converted = deriveProspects(events).filter((p) => p.status === "converted" && p.draftId);
  // A draft discarded before it opened (F51) is gone from every list; its record line stays.
  const discarded = new Set(of("draft.discarded").map((e) => e.draftId));
  const draftSeeds: Draft[] = [
    ...seedRecords().drafts,
    ...of("draft.created").map((e): Draft => ({ id: e.draftId, startedAt: e.at, by: e.by })),
  ].filter((d) => !discarded.has(d.id));
  const activeId = (id: PersonId | undefined) => !!id && !!people.find((x) => x.id === id)?.active;
  const drafts: DraftView[] = draftSeeds.map((seed) => {
    const draft: Draft = { ...seed };
    const prospect = converted.find((p) => p.draftId === seed.id);
    if (prospect) {
      if (!draft.startedAt) {
        draft.startedAt = prospect.convertedAt ?? "";
        draft.by = prospect.advisor;
      }
      if (prospect.signUp && !draft.step3?.signUp) draft.step3 = { ...(draft.step3 ?? {}), signUp: { ...prospect.signUp } };
    }
    // A draft whose BD person was deactivated goes on with whoever took their leads (the lead's
    // advisor now), else the Business Head, else anyone in BD: never with someone who cannot sign in.
    if (draft.by && !activeId(draft.by)) {
      const bd = people.find((x) => x.active && x.role === "bd")?.id;
      draft.by = [prospect?.advisor, ...(postHolders.businessHead ?? [])].find(activeId) ?? bd ?? draft.by;
    }
    for (const e of of("draft.saved")) {
      if (e.draftId !== seed.id) continue;
      if (!draft.startedAt) draft.startedAt = e.at;
      const key = `step${e.step}` as "step1" | "step2" | "step3" | "step4";
      (draft as Record<string, unknown>)[key] = { ...((draft[key] as object | undefined) ?? {}), ...e.data };
    }
    const opened = of("workspace.opened").find((e) => e.draftId === seed.id);
    // Step 1 holds the client and the site, layout and plot number included (they make the code).
    const siteDone = draft.step1?.layout && draft.step1?.plotNo ? draft.step1 : undefined;
    const done = [siteDone, draft.step2, draft.step3?.agreementFile ? draft.step3 : undefined, draft.step4?.head ? draft.step4 : undefined];
    const stepsDone = done.filter(Boolean).length;
    const nextIndex = done.findIndex((step) => !step);
    // A rate below the spec sheet holds the agreement and the opening until the Business Head approves it.
    // The sample's own drafts read as they always have: their values, with no "From the ..." words.
    const prefill = prospect ? (SEED_DRAFT_IDS.has(seed.id) ? { ...draftPrefillOf(prospect), hints: {} } : draftPrefillOf(prospect)) : undefined;
    const rateApproval = opened ? null : draftRateApproval(draft, events, firstOf, prefill?.step1.clients[0]);
    const rateHeld = !!rateApproval?.blocked && (nextIndex < 0 || nextIndex >= 2);
    const head = postFirstOr("businessHead", "the Business Head");
    // Step 1 is done with the layout and plot number; opening the workspace also needs an owner's name.
    const ownerNamed = !!draft.step1 && (draft.step1.clients.some((c) => c.trim()) || !!draft.step1.owners?.some((o) => o.name.trim()));
    // Steps 1 to 3 make the workspace ready to open; the team (step 4) is optional (C).
    const throughAgreement = nextIndex < 0 || nextIndex === 3;
    const teamProblem = opened || !draft.step4?.head ? null : draftTeamProblem({ person: (id) => people.find((x) => x.id === id), isProjectManager }, draft.step4);
    const missing = rateHeld
      ? rateApproval?.state === "requested"
        ? `The rate is with ${head} for approval.`
        : rateApproval?.state === "declined"
          ? `${head} declined the rate.`
          : `The rate needs ${head}’s approval.`
      : nextIndex === 0
        ? "The client and site are not entered."
        : nextIndex === 1
          ? "The category and estimate are not entered."
          : nextIndex === 2
            ? "The signed agreement is not uploaded."
            : !ownerNamed
              ? "Add the owner's name in step 1 to open the workspace."
              : teamProblem
                ? `${teamProblem.words}. ${teamProblem.fix}`
                : nextIndex === 3
                  ? "Ready to open. The Head Architect can confirm the team later."
                  : "Ready to open.";
    return {
      ...draft,
      stepsDone,
      nextStep: nextIndex < 0 ? null : nextIndex + 1,
      missing,
      ownerNamed,
      opened: !!opened,
      openedAt: opened?.at,
      projectId: opened?.projectId,
      fromProspect: prospect
        ? {
            prospectId: prospect.id,
            category: prospect.category,
            specId: SPEC_FOR_CATEGORY[prospect.category],
            plotArea: prospect.plotArea,
            bedrooms: prospect.bedrooms,
            budget: prospect.budget,
          }
        : undefined,
      prefill,
      canOpen: !opened && throughAgreement && ownerNamed && !rateApproval?.blocked && !teamProblem,
      teamProblem,
      teamOptional: nextIndex === 3,
      rateApproval,
    };
  });

  // Project seeds with this tab's openings and team changes; revised pricing is laid over them below.
  // A draft opened here whose project the seed does not have starts from a blank project; a
  // running project brought in here (project.added) comes with its own seed.
  const projectSeeds: ProjectSeed[] = [...seedRecords().projects];
  for (const e of of("workspace.opened")) {
    if (projectSeeds.some((p) => p.id === e.projectId)) continue;
    const draft = drafts.find((d) => d.id === e.draftId);
    projectSeeds.push(blankProject(e.projectId, draft?.by ?? e.by, draft?.step2?.category ?? "city-villa"));
  }
  for (const e of of("project.added")) if (!projectSeeds.some((p) => p.id === e.project.id)) projectSeeds.push(e.project);
  const openingHeads = new Map<ProjectId, PersonId>();
  const seeds: ProjectSeed[] = projectSeeds.map((seed) => {
    const p: ProjectSeed = {
      ...seed,
      team: {
        ...seed.team,
        architects: [...seed.team.architects],
        engineers: [...seed.team.engineers],
        procurement: [...seed.team.procurement],
      },
      milestones: seed.milestones.map((m) => ({ ...m })),
      revisions: [...seed.revisions],
      specId: seed.specId ?? seedRecords().projectSpecs[seed.id]?.specId,
      owners: seed.owners?.map((o) => ({ ...o })),
    };
    {
      const opened = of("workspace.opened").find((e) => e.projectId === p.id);
      const draft = opened ? drafts.find((d) => d.id === opened.draftId) : undefined;
      if (opened && draft) {
        // Built-up area x rate is the contract value; add-ons go on top.
        const value = contractOf(draft.step2?.area ?? p.builtUpArea, draft.step2?.rate ?? p.ratePerSqFt, draft.step2?.addOns ?? []).amount;
        const template = templateOf(draft.step2?.category ?? p.category);
        if (draft.step2?.category) p.category = draft.step2.category;
        if (draft.step2?.specId) p.specId = draft.step2.specId;
        // The code from the layout and plot number BD entered, and the first client's initials.
        p.layout = (draft.step1?.layout || p.layout).toUpperCase();
        p.plotNo = draft.step1?.plotNo || p.plotNo;
        p.address = draft.step1?.address || p.address;
        // The owners by name: step 1's clients, else its owner rows (openWorkspace needs one).
        const named = (draft.step1?.clients ?? []).filter((c) => c.trim());
        const names = named.length > 0 ? named : ownersOf(draft.step1).map((o) => o.name.trim()).filter(Boolean);
        if (names.length > 0) p.clients = names;
        p.name = p.name || draft.step1?.name || residenceName(p.clients[0]);
        p.clientEmail = p.clientEmail || draft.step1?.email || "";
        p.owners = ownersOf(draft.step1);
        if (draft.step1?.loanBank) p.loanBank = draft.step1.loanBank;
        if (draft.step1?.maps) {
          p.maps = draft.step1.maps;
          p.lat = draft.step1.lat;
          p.lng = draft.step1.lng;
        }
        // Total: a draft recorded opened with no owner name (before openWorkspace asked for one)
        // gets no code rather than breaking every screen.
        p.code = projectCode(p.layout, p.plotNo, names[0] ?? p.clients[0] ?? "");
        p.phase = "invited";
        p.onboardedOn = opened.at;
        p.invitedAt = opened.at;
        p.signedOn = draft.step3?.signedOn ?? datePart(opened.at);
        p.originalValue = value;
        p.builtUpArea = draft.step2?.area ?? p.builtUpArea;
        p.ratePerSqFt = draft.step2?.rate ?? p.ratePerSqFt;
        // The compound wall as step 2 priced it: step 1's perimeter, else from the plot area.
        p.plotPerimeter = draft.step1?.plotPerimeter || perimeterFromArea(draft.step2?.plotArea ?? 0) || p.plotPerimeter;
        // The plot area BD entered sets the band of the drawing timelines.
        p.plotArea = draft.step2?.plotArea || p.plotArea;
        // The team step 4 saved, else (opened without it) the team the portal suggested (C).
        const team = draft.step4?.head ? draft.step4 : opened.suggested ? { ...opened.suggested.team, credits: opened.suggested.credits } : draft.step4;
        if (team?.credits) p.credits = { ...team.credits };
        if (team?.head) p.team.head = team.head;
        if (team?.poc) p.team.poc = team.poc;
        if (team?.architects) p.team.architects = [...team.architects];
        if (team?.engineers) p.team.engineers = [...team.engineers];
        if (team?.procurement) p.team.procurement = [...team.procurement];
        if (team && "manager" in team && team.manager) p.team.manager = team.manager;
        p.milestones = [
          { n: 0, name: "Sign-up", covers: "Advance on signing the agreement, so design work can begin.", percent: 5 },
          ...template.milestones,
        ].map((row) => ({ ...row, amount: Math.round((value * row.percent) / 100), state: "to-come" as const }));
        // "Already being built": the instalments paid before the portal are paid (each with a
        // receipt "Before the portal", below), the stages before them done, and nothing before
        // the opening is owed (portalFrom). The plan is laid as for a running project: the stage
        // in hand starts the week the workspace opens, every stage before it in the past, so no
        // later instalment falls due at once.
        if (draft.step1?.underWay) {
          const paidUpTo = Number(draft.step1.paidUpTo ?? 0);
          const on = datePart(opened.at);
          const planStart = earlierDay(p.signedOn || on, on);
          const anchors = runningPlanAnchors(underWayStageFor(paidUpTo), 0, on, planStart);
          const laid = { preStart: anchors.preStart, constructionStart: anchors.constructionStart ?? defaultConstructionStart(anchors.preStart) };
          p.portalFrom = on;
          if (paidUpTo >= 1) p.phase = "building";
          // Each paid instalment is dated in its week of that plan, between the signing and the opening.
          for (const m of p.milestones)
            if (m.n <= paidUpTo) Object.assign(m, { state: "paid" as const, paidOn: laterDay(planStart, earlierDay(instalmentDate(laid, m.n), on)) });
          p.credits = { before: p.credits?.before ?? 0, during: p.credits?.during ?? 0, usedBefore: Number(draft.step1.usedBefore ?? 0) };
          p.plan = {
            ...anchors,
            generatedAt: opened.at,
            generatedBy: opened.by,
            progress: { doneThrough: doneThroughFor(paidUpTo) },
          };
        }
      }
    }
    // The Project Head the agreement was signed with (the seed's, or the one step 4 named), before
    // any change below: the deed names this one, never a later head (headAtSigning).
    if (p.team.head) openingHeads.set(p.id, p.team.head);
    // The team as it stands, every change in the order it was made: the admin's (a new Project
    // Head, a member added), the Project Head's architects (assigned, or an invitation accepted,
    // and removed), and a project handed down a line by its head (hierarchy.ts).
    let suggestedTeam = of("workspace.opened").some((e) => e.projectId === p.id && !!e.suggested);
    for (const e of events) {
      if (e.kind === "head.changed") {
        if (e.projectId === p.id) p.team.head = e.to;
      } else if (e.kind === "work.passed") {
        // A leaving Project Manager's houses name the one who takes them (People > Deactivate).
        if (e.managing?.includes(p.id) && p.team.manager === e.from) p.team.manager = e.to;
      } else if (e.kind === "team.confirmed") {
        // The Head Architect (or the admin) confirms the suggested team, as it is or changed: the
        // first confirmation stands for the team the agreement was opened with.
        if (e.projectId !== p.id || !suggestedTeam) continue;
        suggestedTeam = false;
        if (e.team) {
          p.team.poc = e.team.poc;
          p.team.head = e.team.head;
          p.team.architects = [...e.team.architects];
          p.team.engineers = [...e.team.engineers];
          p.team.procurement = [...e.team.procurement];
          if (e.team.manager) p.team.manager = e.team.manager;
          if (p.team.head) openingHeads.set(p.id, p.team.head);
        }
        if (e.credits) p.credits = { ...(p.credits ?? {}), before: e.credits.before, during: e.credits.during };
      } else if (e.kind === "member.added") {
        if (!e.sites.includes(p.id)) continue;
        const list = e.team === "Studio" ? p.team.architects : e.team === "Site" ? p.team.engineers : p.team.procurement;
        if (!list.includes(e.personId)) list.push(e.personId);
      } else if (e.kind === "project.architect-assigned") {
        if (e.projectId === p.id && !p.team.architects.includes(e.personId)) p.team.architects.push(e.personId);
      } else if (e.kind === "project.architect-removed") {
        if (e.projectId === p.id) p.team.architects = p.team.architects.filter((id) => id !== e.personId);
      } else if (e.kind === "project.delegated") {
        if (e.projectId === p.id) applyDelegation(p.team, e);
      } else if (e.kind === "person.added" && e.projects?.includes(p.id)) {
        const who = e.person;
        if (who.role === "bd") p.team.poc = who.id;
        else if (who.role === "architect") {
          if (who.senior && !p.team.head) p.team.head = who.id;
          else if (!p.team.architects.includes(who.id)) p.team.architects.push(who.id);
        } else if (who.role === "site") {
          if (!p.team.engineers.includes(who.id)) p.team.engineers.push(who.id);
        } else if (who.role === "finance" && !p.team.procurement.includes(who.id)) p.team.procurement.push(who.id);
      }
    }
    for (const e of of("milestone.revised")) {
      if (e.projectId !== p.id) continue;
      const m = p.milestones.find((x) => x.n === e.n);
      if (m) m.expected = e.to;
    }
    return p;
  });
  // A client's corrections to her details (Getting started): every house she is a client of
  // follows her new name, phone and email (so she still signs in for it), and the house she
  // corrected takes the site address.
  for (const move of detailMoves) {
    const oldMail = move.email.trim().toLowerCase();
    for (const p of seeds) {
      const hers = (!!oldMail && houseEmails(p).has(oldMail)) || p.id === move.projectId;
      if (!hers) continue;
      const isHer = (o: ProjectOwner) => (!!oldMail && o.email.trim().toLowerCase() === oldMail) || (!o.email.trim() && o.name === move.name);
      if (move.patch.email && oldMail && p.clientEmail.trim().toLowerCase() === oldMail) p.clientEmail = move.patch.email;
      if (move.patch.name) p.clients = p.clients.map((c) => (c === move.name ? move.patch.name! : c));
      if (p.owners)
        p.owners = p.owners.map((o) =>
          isHer(o)
            ? { name: move.patch.name ?? o.name, phone: move.patch.phone ?? o.phone, email: move.patch.email ?? o.email }
            : o,
        );
      if (move.patch.address && p.id === move.projectId) p.address = move.patch.address;
    }
  }
  // An owner the house opened without an email, given one later (BD or the admin): she signs in for it.
  for (const e of of("owner.email-added")) {
    const p = seeds.find((x) => x.id === e.projectId);
    if (!p) continue;
    const owners = p.owners?.length ? p.owners : p.clients.map((name, i) => ({ name, phone: "", email: i === 0 ? p.clientEmail : "" }));
    if (!owners.some((o) => o.name === e.owner)) owners.push({ name: e.owner, phone: "", email: "" });
    p.owners = owners.map((o) => (o.name === e.owner && !o.email.trim() ? { ...o, email: e.email } : o));
    if (!p.clientEmail.trim() && e.owner === p.clients[0]) p.clientEmail = e.email;
  }
  // Specs and revised pricing: an approved revised pricing becomes the next addendum, sets the
  // final area and re-spreads the instalments not yet billed (pricing.ts).
  const pricing = derivePricing({ events, seeds, drafts, people });
  pricing.applyTo(seeds);
  // A lead's draft starts at its spec sheet's rate (as the sheets stand, edits included).
  for (const d of drafts)
    if (d.prefill) {
      const sheet = pricing.api.spec(d.prefill.step2.specId) as { rate?: number } | undefined;
      const rate = sheet?.rate;
      if (typeof rate === "number" && rate > 0) {
        d.prefill.step2.rate = rate;
        if (!SEED_DRAFT_IDS.has(d.id)) d.prefill.hints.rate = "From the spec sheet";
      }
    }
  // Part B's compound wall and sump are Poetry's rack rates (Setup > Rack rates): the templates
  // read them, so onboarding and the templates show one figure. One not entered says so.
  const wallRack = pricing.api.rackRate("compound-wall");
  const sumpRack = pricing.api.rackRate("sump");
  const entered = (n: number | null | undefined): n is number => typeof n === "number" && n > 0;
  for (const t of liveTemplates)
    t.partB = t.partB.map((item) =>
      item.id === "compound"
        ? {
            ...item,
            formula: entered(wallRack.rate) && entered(wallRack.fixed) ? `perimeter × ${inr(wallRack.rate)} + ${inr(wallRack.fixed)}` : "No rack rate yet",
            perimeterRate: entered(wallRack.rate) ? wallRack.rate : undefined,
            fixed: entered(wallRack.fixed) ? wallRack.fixed : undefined,
          }
        : item.id === "sump"
          ? { ...item, formula: entered(sumpRack.rate) ? inr(sumpRack.rate) : "No rack rate yet", fixed: entered(sumpRack.rate) ? sumpRack.rate : undefined }
          : item,
    );
  // Rates below their spec sheet: drafts and signed projects, and who may ask or decide.
  const rates = deriveRateApprovals({ events, drafts, seeds, people });
  const cottagePricing = pricing.api.revisedPricingFor("iyer-cottage");
  const seedOf = (id: ProjectId) => seeds.find((p) => p.id === id);
  const projectName = (id: ProjectId) => seedOf(id)?.name ?? id;
  // The project's clients who are people here (the seed's, or added in this tab), first named
  // first. Decided by who each is, not her name (client-match.ts): another client who shares a
  // name never signs in for this project nor gets its invite rows.
  const clientPeopleOf = (id: ProjectId): Person[] => {
    const p = seedOf(id);
    if (!p) return [];
    return people.filter((x) => isClientOfHouse(p, x)).sort((a, b) => p.clients.indexOf(a.name) - p.clients.indexOf(b.name));
  };
  // A client who can sign in: the sample's own account, or an invite made here.
  const invitedIds = new Set(of("invite.created").map((e) => e.personId));
  // Houses whose client was invited through a link made in this tab (the sample's have none).
  const tabInvitedProjects = new Set(of("invite.created").flatMap((e) => (e.projectId ? [e.projectId] : [])));
  // The day a person first signed in, as the record has it: a sign-in made here through an invite,
  // or for the sample's own clients the first of their houses' sign-in days.
  const firstSignIn = (id: PersonId): string | undefined => {
    const who = people.find((x) => x.id === id);
    if (who?.role === "client" && SAMPLE_SIGN_INS.has(id)) {
      const day = seeds
        .filter((p) => !!p.clientSignedInOn && isClientOfHouse(p, who))
        .map((p) => p.clientSignedInOn!)
        .sort()[0];
      if (day) return day;
    }
    return state.signedIn?.[id];
  };
  // A client who signed in through her invite in this tab moves her project out of "invited". One
  // who signs in already (a second house) is in from the day the house was opened.
  for (const p of seeds) {
    if (p.phase !== "invited" || p.clientSignedInOn) continue;
    const first = clientPeopleOf(p.id)
      .map((x) => firstSignIn(x.id))
      .filter((d): d is string => !!d)
      .sort()[0];
    if (first) {
      p.clientSignedInOn = p.invitedAt && first < p.invitedAt ? p.invitedAt : first;
      p.phase = "in-design";
    }
  }
  const canSignIn = (id: PersonId) => invitedIds.has(id) || SAMPLE_SIGN_INS.has(id);
  const clientWord = (id: ProjectId) => {
    const first = clientPeopleOf(id).find((x) => canSignIn(x.id));
    return first ? first.first : "client";
  };
  // Who buys for a project: the procurement person the lead put on it, else the lead himself.
  const procurementFor = (id: ProjectId): PersonId[] => {
    const team = (seedOf(id)?.team.procurement ?? []).filter((x) => people.find((p) => p.id === x)?.active !== false);
    return [team.find((x) => !isProcurementLead(x)) ?? team[0] ?? postHolderId("procurementLead") ?? ""].filter(Boolean);
  };

  // The catalogue as the admin left it. A deleted line drops out of every choice but still
  // names the old requests that used it.
  const catalogueAll: CatalogueLine[] = firmCatalogue.map((item) => ({ ...item, subs: [...item.subs], deletedSubs: [] }));
  const itemNamed = (name: string) => catalogueAll.find((item) => item.name === name && !item.deleted);
  const itemById = (id: string) => catalogueAll.find((item) => item.id === id);
  for (const e of events) {
    if (e.kind === "catalogue.changed") {
      const edit = e.edit ?? catalogueEditOf(e.change, itemNamed);
      if (!edit) continue;
      if (edit.op === "add-item") {
        if (!itemNamed(edit.name)) catalogueAll.push({ id: `added-${e.id}`, name: edit.name, unit: edit.unit, subs: [], deletedSubs: [] });
        continue;
      }
      const item = itemById(edit.itemId);
      if (!item) continue;
      if (edit.op === "add-sub") {
        if (!item.subs.includes(edit.sub)) item.subs.push(edit.sub);
      } else if (edit.op === "rename-item") item.name = edit.to;
      else {
        const i = item.subs.indexOf(edit.from);
        if (i >= 0) item.subs[i] = edit.to;
        if (item.usual === edit.from) item.usual = edit.to;
      }
    } else if (e.kind === "record.deleted") {
      const target = e.target ?? catalogueTargetOf(e.what, itemNamed);
      const mark = { at: e.at, by: e.by, reason: e.reason };
      if (target?.kind === "catalogue-item") {
        const item = itemById(target.itemId);
        if (item && !item.deleted) item.deleted = mark;
      } else if (target?.kind === "catalogue-sub") {
        const item = itemById(target.itemId);
        const i = item ? item.subs.indexOf(target.sub) : -1;
        if (!item || i < 0) continue;
        item.subs.splice(i, 1);
        item.deletedSubs.push({ name: target.sub, deleted: mark });
        if (item.usual === target.sub) item.usual = undefined;
      }
    }
  }
  const catalogue: CatalogueItem[] = catalogueAll
    .filter((item) => !item.deleted)
    .map((item) => ({ id: item.id, name: item.name, unit: item.unit, subs: [...item.subs], usual: item.usual }));

  // Each house's Project Manager (the same rule as projectManagerOf in drawings.ts): its named
  // manager while active and a Project Manager, else a Project Manager on its engineers, else the post's first holder.
  const housePmOf = (projectId: ProjectId): PersonId | null => {
    const p = seedOf(projectId);
    if (!p) return null;
    const active = (id: PersonId | undefined) => !!id && !!people.find((x) => x.id === id)?.active;
    const holders = postHolders.projectManager.filter(active);
    // The named manager only while he still holds the post (the rule managesSite keeps).
    if (p.team.manager && holders.includes(p.team.manager)) return p.team.manager;
    return p.team.engineers.find((id) => holders.includes(id)) ?? holders[0] ?? null;
  };

  // Requests and orders. A request raised by its house's Project Manager counts as checked when
  // raised; a site engineer's waits for his check (Poetry, 19 Dec).
  type RawRequest = RequestSeed & {
    queued: boolean;
    sentAt: string;
    approvedLines: Record<string, number>;
    approveNote?: string;
    escalations: RequestEscalation[];
  };
  const rawRequests: RawRequest[] = [
    ...seedRecords().requests.map((r) => ({ ...r, queued: false, sentAt: r.at, approvedLines: {}, escalations: [] })),
    ...of("request.raised").map((e) => ({
      no: e.no,
      projectId: e.projectId,
      n: e.n,
      by: e.by,
      at: e.at,
      neededBy: e.neededBy,
      lines: e.lines,
      queued: !!e.queued,
      sentAt: e.queued ? "" : e.at,
      taskId: e.taskId,
      fromStage: e.fromStage,
      note: e.note,
      // Decided when raised (the flag the store sets); only records older than the flag ask now.
      ...((e.checked ?? housePmOf(e.projectId) === e.by) ? { approvedAt: e.at, approvedBy: e.by } : {}),
      approvedLines: {},
      escalations: [],
    })),
  ];
  // Received order by order (audit F15): a receipt names its order, or (older records) takes in
  // every order written by then. The request is delivered once every line is ordered in full
  // and every order is in.
  const orderReceipts: { no: string; po?: string; at: string; by: PersonId; index: number; lines?: { lineId: string; qty: number }[] }[] = [];
  for (const [index, e] of events.entries()) {
    const r = "no" in e ? rawRequests.find((x) => x.no === e.no) : undefined;
    if (!r) continue;
    if (e.kind === "request.sent") {
      r.queued = false;
      r.sentAt = e.at;
    } else if (e.kind === "request.approved" && !r.approvedAt && !r.returnedAt) {
      r.approvedAt = e.at;
      r.approvedBy = e.by;
      r.approveNote = e.note;
      for (const l of e.lines ?? []) if (r.lines.some((x) => x.id === l.lineId) && l.qty > 0) r.approvedLines[l.lineId] = l.qty;
    } else if (e.kind === "request.returned" && !r.approvedAt && !r.returnedAt) {
      r.returnedAt = e.at;
      r.returnedBy = e.by;
      r.returnNote = e.note;
    } else if (e.kind === "request.escalated") {
      r.escalations.push({ at: e.at, by: e.by, byFirst: firstOf(e.by), note: e.note });
    } else if (e.kind === "request.seen" && !r.seenAt) {
      r.seenAt = e.at;
      r.seenBy = e.by;
    } else if (e.kind === "request.delivered" && !r.deliveredAt) {
      orderReceipts.push({ no: r.no, po: e.po, at: e.at, by: e.by, index, lines: e.lines });
    }
  }
  const rawPos: PoSeed[] = [...seedRecords().pos, ...of("po.linked").map((e) => e.po)];
  // An older receipt with no order named takes in the orders recorded before it (the seed's are before every event).
  const poIndex = new Map(of("po.linked").map((e) => [e.po.no, events.indexOf(e)]));
  const receiptOf = (po: PoSeed) => orderReceipts.find((x) => x.no === po.requestNo && (x.po ? x.po === po.no : (poIndex.get(po.no) ?? -1) < x.index));
  // What is to be bought of a line: the Project Manager's quantity, else what was raised.
  const approvedQtyOf = (r: RawRequest, line: RequestLine) => r.approvedLines[line.id] ?? line.qty;
  for (const r of rawRequests) {
    const mine = rawPos.filter((po) => po.requestNo === r.no);
    if (r.deliveredAt || mine.length === 0) continue;
    const full = r.lines.every((line) => sum(mine.flatMap((po) => po.lines.filter((l) => l.lineId === line.id).map((l) => l.qty))) >= approvedQtyOf(r, line));
    const ins = mine.map(receiptOf);
    if (!full || ins.some((x) => !x)) continue;
    const lastIn = ins.reduce((a, b) => (b && a && b.at > a.at ? b : a));
    r.deliveredAt = lastIn?.at;
    r.deliveredBy = lastIn?.by;
  }

  // A linked PO sets its vendor's last rate for each material and size it bought.
  for (const e of of("po.linked")) {
    const vendor = vendors.find((v) => v.id === e.po.vendorId);
    const request = rawRequests.find((r) => r.no === e.po.requestNo);
    if (!vendor || !request) continue;
    for (const l of e.po.lines) {
      const line = request.lines.find((x) => x.id === l.lineId);
      if (!line) continue;
      const i = vendor.rates.findIndex((r) => r.material === line.material && r.sub === line.sub);
      const rate = { material: line.material, sub: line.sub, rate: l.rate, unit: i >= 0 ? vendor.rates[i].unit : line.unit, on: datePart(e.po.at) };
      if (i >= 0) vendor.rates[i] = rate;
      else vendor.rates.push(rate);
    }
  }

  const bills: BillView[] = [];
  for (const p of seeds) {
    for (const [n, amount] of Object.entries(p.billsBefore)) {
      if (!amount) continue;
      bills.push({
        id: `b-${p.id}-${n}`,
        projectId: p.id,
        n: Number(n),
        vendor: "Several vendors",
        billNo: "Earlier bills",
        amount,
        gst: Math.round(amount * 0.18),
        on: p.billsBeforeOn ?? sampleDate("2026-10-31"),
        label: p.billsBeforeOn ? `Earlier bills, entered on ${formatShortDate(p.billsBeforeOn)}` : sampleWords(EARLIER_BILLS),
        earlier: true,
      });
    }
  }
  for (const b of seedRecords().bills) {
    bills.push({ ...b, vendor: b.vendorName ?? vendorName(b.vendorId), earlier: false });
  }
  for (const e of of("bill.entered")) {
    bills.push({
      id: `b-${e.id}`,
      projectId: e.projectId,
      n: e.n,
      vendorId: e.vendorId,
      vendor: vendorName(e.vendorId),
      poNo: e.poNo,
      billNo: e.billNo,
      amount: e.amount,
      gst: e.gst,
      on: e.on,
      enteredBy: e.by,
      enteredAt: e.at,
      label: `${e.billNo}, ${vendorName(e.vendorId)}`,
      earlier: false,
    });
  }

  // A bill the admin deleted stays as a struck line and leaves the figures.
  for (const e of of("record.deleted")) {
    const target = e.target;
    const bill =
      target?.kind === "bill"
        ? bills.find((b) => b.id === target.billId)
        : bills.find(
            (b) =>
              !b.earlier &&
              e.what === `bill ${b.billNo} from ${b.vendor} on ${projectName(b.projectId)}, ${inr(b.amount)} before GST`,
          );
    if (bill && !bill.earlier && !bill.deleted) bill.deleted = { at: e.at, by: e.by, reason: e.reason };
  }
  const liveBills = bills.filter((b) => !b.deleted);

  const pos: PoView[] = rawPos.map((po) => {
    const amount = sum(po.lines.map((l) => l.qty * l.rate));
    const gst = Math.round(sum(po.lines.map((l) => (l.qty * l.rate * l.gstPercent) / 100)));
    const request = rawRequests.find((r) => r.no === po.requestNo);
    // A PO whose only bill was deleted is unbilled again.
    const billed =
      liveBills.some((b) => b.poNo === po.no) || (!!po.billNo && !bills.some((b) => b.poNo === po.no && b.deleted));
    const isSeed = seedRecords().pos.some((s) => s.no === po.no);
    // The day this order came in: its own receipt, or a seeded request's delivery.
    const got = receiptOf(po);
    const receivedAt = got?.at ?? (request?.deliveredAt && request.deliveredAt >= po.at ? request.deliveredAt : undefined);
    const receivedBy = got?.by ?? (receivedAt ? request?.deliveredBy : undefined);
    // A live order's bill comes with the goods.
    const billIn = po.billIn ?? (!isSeed ? receivedAt : undefined);
    return {
      ...po,
      receivedAt,
      receivedBy,
      billIn,
      vendor: vendorName(po.vendorId),
      amount,
      gst,
      total: amount + gst,
      billed,
      lineWords: po.lines.map((l) => {
        const line = request?.lines.find((x) => x.id === l.lineId);
        return line
          ? `${catalogueName(line.material, catalogueAll)}, ${line.sub}, ${l.qty.toLocaleString("en-IN")} ${unitWords(line.unit)} at ${inr(l.rate)}`
          : `${l.qty} at ${inr(l.rate)}`;
      }),
    };
  });

  const requests: RequestView[] = rawRequests.map((r) => {
    const { approvedLines, approveNote, escalations, ...seedLike } = r;
    const mine = pos.filter((po) => po.requestNo === r.no);
    const ordered: Record<string, number> = {};
    const approvedQty: Record<string, number> = {};
    const receivedQty: Record<string, number> = {};
    for (const line of r.lines) {
      ordered[line.id] = sum(mine.flatMap((po) => po.lines.filter((l) => l.lineId === line.id).map((l) => l.qty)));
      approvedQty[line.id] = approvedLines[line.id] ?? line.qty;
      receivedQty[line.id] = 0;
    }
    // Received order by order: a receipt that names quantities counts those, else the order in full.
    const counted = new Set<object>();
    for (const po of mine) {
      if (!po.receivedAt) continue;
      const got = receiptOf(po);
      if (got?.lines) {
        if (counted.has(got)) continue;
        counted.add(got);
        for (const l of got.lines) if (l.lineId in receivedQty) receivedQty[l.lineId] += Math.max(0, l.qty);
      } else for (const l of po.lines) if (l.lineId in receivedQty) receivedQty[l.lineId] += l.qty;
    }
    const orderedIn = (lineId: string) => sum(mine.filter((po) => po.receivedAt).flatMap((po) => po.lines.filter((l) => l.lineId === lineId).map((l) => l.qty)));
    const shortLines = r.lines.filter((line) => orderedIn(line.id) > 0 && receivedQty[line.id] < orderedIn(line.id));
    const short = r.lines.filter((line) => ordered[line.id] < approvedQty[line.id]);
    const approval: RequestApproval = r.returnedAt ? "returned" : r.approvedAt ? "approved" : "pending";
    const status: RequestStatus = r.deliveredAt
      ? "Delivered"
      : approval === "returned"
        ? "Sent back"
        : approval === "pending"
          ? "With PM"
          : mine.length > 0 && short.length === 0
            ? "PO uploaded"
            : mine.length > 0
              ? "PO in part"
              : r.seenAt
                ? "Seen"
                : "New";
    const lastPo = mine[mine.length - 1];
    const since =
      status === "Delivered"
        ? r.deliveredAt ?? r.at
        : status === "PO uploaded"
          ? lastPo?.at ?? r.at
          : status === "Seen"
            ? r.seenAt ?? r.at
            : status === "Sent back"
              ? r.returnedAt ?? r.at
              : status === "New"
                ? r.approvedAt && r.approvedAt > (r.sentAt || r.at) ? r.approvedAt : r.sentAt || r.at
                : r.sentAt || r.at;
    // May be chased (Assumption 8): checked, not fully ordered, sent; a day since the check with
    // nobody in procurement seeing it, or needed within three days; a day since the last chase.
    const lastChase = escalations.at(-1);
    const toOrder = !r.deliveredAt && short.length > 0;
    const escalateReady =
      approval === "approved" &&
      !r.queued &&
      toOrder &&
      ((!r.seenAt && !!r.approvedAt && daysSince(r.approvedAt) >= ESCALATE_AFTER_DAYS) || daysBetween(clockToday(), r.neededBy) <= ESCALATE_NEEDED_WITHIN_DAYS) &&
      (!lastChase || daysSince(lastChase.at) >= 1);
    return {
      ...seedLike,
      projectName: projectName(r.projectId),
      projectCode: seedOf(r.projectId)?.code ?? "",
      raisedByName: people.find((x) => x.id === r.by)?.name ?? r.by,
      stageName: `Stage ${r.n}`,
      stageWork: milestoneStage(r.n)?.short ?? "",
      status,
      late: !r.deliveredAt && daysBetween(r.neededBy, clockToday()) > 0,
      // Only the architect recommends changes; a site line never asks for a cost revision.
      outside: false,
      ordered,
      stillToOrder:
        mine.length > 0 && short.length > 0
          ? `${listWords(short.map((line) => `${(approvedQty[line.id] - ordered[line.id]).toLocaleString("en-IN")} ${unitWords(line.unit)}`))} still to order`
          : null,
      pos: mine,
      days: daysSince(since),
      procurement: procurementFor(r.projectId),
      lineWords: r.lines.map((line) => lineWords({ ...line, qty: approvedQty[line.id] }, catalogueAll)),
      approval,
      ...(approveNote ? { approveNote } : {}),
      approvedQty,
      receivedQty,
      shortfall:
        shortLines.length > 0
          ? listWords(shortLines.map((line) => `${receivedQty[line.id].toLocaleString("en-IN")} of ${orderedIn(line.id).toLocaleString("en-IN")} ${unitWords(line.unit)} received`))
          : null,
      escalations,
      escalateReady,
      manager: housePmOf(r.projectId),
      ...siteStatusOf(r.queued, status),
    };
  });

  // Money in. The sign-up money BD enters in onboarding step 3 counts as received once the
  // workspace is opened, so payments, the plan's sign-up task and cash agree.
  const onboardingReceipts: Receipt[] = [];
  for (const d of drafts) {
    const opened = of("workspace.opened").find((e) => e.draftId === d.id);
    if (!opened) continue;
    const signUp = d.step3?.signUp;
    const signUpIn = !!signUp && signUp.amount > 0 && !!signUp.on;
    // What the sign-up money paid, per instalment: a token larger than the sign-up instalment
    // pays the rest of it towards instalment 1 (and on), so paid and left always add up to the
    // total and nothing is asked for twice.
    const applied = new Map<number, number>();
    if (signUp && signUpIn) {
      const rows = [...(seedOf(opened.projectId)?.milestones ?? [])].sort((a, b) => a.n - b.n);
      let left = signUp.amount;
      rows.forEach((m, i) => {
        if (left <= 0) return;
        const total = withGst(m.amount).total;
        const part = i === rows.length - 1 || total <= 0 ? left : Math.min(left, total);
        if (part <= 0) return;
        applied.set(m.n, part);
        left -= part;
      });
      if (rows.length === 0) applied.set(0, signUp.amount);
      for (const [n, amount] of applied)
        onboardingReceipts.push({
          id: n === 0 ? `r-${opened.projectId}-0-onboarding` : `r-${opened.projectId}-${n}-onboarding`,
          projectId: opened.projectId,
          n,
          amount,
          source: "client",
          reference: signUp.reference || "Sign-up",
          on: signUp.on,
          by: opened.by,
        });
    }
    // "Already being built": each instalment up to the one paid before the portal is received in
    // full, "Before the portal", on the day its row was marked paid (what step 3's sign-up money
    // did not cover).
    if (!d.step1?.underWay) continue;
    const paidUpTo = Number(d.step1.paidUpTo ?? 0);
    for (const m of seedOf(opened.projectId)?.milestones ?? []) {
      if (m.n > paidUpTo) continue;
      const already = applied.get(m.n) ?? 0;
      const owed = withGst(m.amount).total - already;
      if (owed <= 0) continue;
      onboardingReceipts.push({
        id: `r-${opened.projectId}-${m.n}-before`,
        projectId: opened.projectId,
        n: m.n,
        amount: owed,
        source: "client",
        reference: BEFORE_PORTAL_WORDS,
        on: m.paidOn ?? datePart(opened.at),
        by: opened.by,
      });
    }
  }
  const receipts = [...allReceipts(events), ...onboardingReceipts];
  // Receipts recorded in this tab: an instalment they complete waits for procurement's green signal.
  const liveReceiptIds = new Set(of("receipt.recorded").map((e) => e.receipt.id));
  const additions: CreditAddition[] = [...seedRecords().additions, ...of("credits.added").map((e) => e.addition)];

  // Milestones, live: amounts, receipts and the state each one has reached.
  // Iyer's waiting milestone follows the client projection, which reads `paymentApproved`.
  const iyerWaiting = (projectId: ProjectId, n: number) =>
    projectId === "iyer" && projection.milestones.find((m) => m.id === n)?.status === "awaiting-approval";
  // "Payment made" by the client counts as the older approval: the letter then waits for the
  // money to be confirmed in.
  const clientPaid = (projectId: ProjectId, n: number) =>
    of("payment.client-paid").find((e) => e.projectId === projectId && e.n === n);
  const approvedHere = (projectId: ProjectId, n: number) =>
    (iyerWaiting(projectId, n)
      ? state.paymentApproved
      : of("payment.approved").some((e) => e.projectId === projectId && e.n === n)) || !!clientPaid(projectId, n);
  const scheduleChanges: ProjectSchedule[] = [];

  // Plans: generated from the workflow template for each project, again when the admin
  // generates one (plan.generated), with tasks given to someone else (plan.task-assigned).
  const teamFor = (p: ProjectSeed): PlanTeam => ({
    client: clientPeopleOf(p.id).find((x) => canSignIn(x.id))?.id ?? null,
    // The BD person who holds the client, who may not be the one who filled in the onboarding.
    business: p.team.poc,
    finance: postHolderId("accountant") ?? "",
    architect: p.team.head,
    designer: p.team.architects[0] ?? p.team.head,
    // The house's site engineer, else its Project Manager (19 Dec), else its Project Head.
    site: p.team.engineers[0] ?? housePmOf(p.id) ?? p.team.head,
  });
  const planOf = (p: ProjectSeed): ProjectPlan | null => {
    let lastGenerated = -1;
    events.forEach((e, i) => {
      if (e.kind === "plan.generated" && e.projectId === p.id) lastGenerated = i;
    });
    const generated = lastGenerated >= 0 ? (events[lastGenerated] as Ev<"plan.generated">) : undefined;
    if (!p.plan && !generated) return null;
    // Re-generating starts the allocations again from the team.
    const assigned: Record<string, PersonId> = generated ? {} : { ...(p.plan?.assigned ?? {}) };
    events.forEach((e, i) => {
      if (e.kind === "plan.task-assigned" && e.projectId === p.id && i > lastGenerated) assigned[e.taskId] = e.to;
    });
    return generatePlan({
      projectId: p.id,
      code: p.code,
      preStart: generated?.preStart ?? p.plan?.preStart ?? p.signedOn ?? clockToday(),
      constructionStart: generated ? generated.constructionStart : p.plan?.constructionStart,
      team: teamFor(p),
      generatedAt: generated?.at ?? p.plan?.generatedAt ?? clockToday(),
      generatedBy: generated?.by ?? p.plan?.generatedBy ?? postHolderId("admin") ?? "",
      assigned,
    });
  };
  const planViews = new Map<ProjectId, PlanView>();
  // The weekly site uploads: a stage's newest one gives its percent.
  const weeklyEntries = progressEntries(events);
  // Where each live event stands in the record (from 1; the sample's own, before it, are 0):
  // "newer" between a week's upload and a task's update goes by this order, not by the stamp's
  // minute, so an update and an upload in the same minute still read in the order made (F11).
  const eventIndex = new Map(events.map((e, i) => [e.id, i + 1]));
  const weekIndex = (entryId: string) => (entryId.startsWith("wk-") ? (eventIndex.get(entryId.slice(3)) ?? 0) : 0);

  const projectViews: ProjectView[] = seeds.map((p) => {
    const amountOf = (n: number) =>
      p.id === "iyer"
        ? projection.milestones.find((m) => m.id === n)?.agreedAmount ?? 0
        : p.milestones.find((m) => m.n === n)?.amount ?? 0;
    const split = p.milestones.length > 0 ? scheduleChangeOf(p.id, events, amountOf) : null;
    if (split) scheduleChanges.push({ ...split, projectId: p.id });

    // The plan as it stands: instalments received, stages the site marked done, task updates, the
    // site's weekly figure for a stage and the client's design decisions.
    const rawPlan = planOf(p);
    const paidOn = (n: number): string | null => {
      const seed = p.milestones.find((m) => m.n === n);
      if (!seed) return null;
      const total = withGst(amountOf(n)).total;
      const mine = receipts.filter((r) => r.projectId === p.id && r.n === n);
      if (total <= 0 || sum(mine.map((r) => r.amount)) < total) return null;
      // The day the last of it came in (the booking amount is listed after later receipts).
      const lastOn = mine.map((r) => (r.on ? datePart(r.on) : "")).sort().pop();
      return lastOn || datePart(seed.paidOn || clockToday());
    };
    // Procurement's green signal (Poetry, 19 Dec), in order: the signal given here; else, for money
    // the sample or a house's opening brought in, the day it was paid in full (every stage open
    // before stays open), except the sample's one stage waiting for it; else none.
    const clearedOn = (n: number): string | null => {
      if (n < 1) return paidOn(n);
      const given = of("stage.cleared").find((e) => e.projectId === p.id && e.n === n);
      if (given) return datePart(given.at);
      const paid = paidOn(n);
      if (!paid || SEED_AWAITING_SIGNAL.some((x) => x.projectId === p.id && x.n === n)) return null;
      const live = receipts.some((r) => r.projectId === p.id && r.n === n && liveReceiptIds.has(r.id));
      return live ? null : paid;
    };
    const plan = rawPlan
      ? planProgress(rawPlan, p.plan && p.portalFrom ? { ...p.plan.progress, finishedBy: addDays(p.portalFrom, -1) } : p.plan?.progress, {
          today: clockToday(),
          paidOn,
          clearedOn,
          // A house brought in while being built (F29): the stage in hand was opened before the
          // portal, even when its own instalment is entered as owed or part paid.
          openedBefore: (n) => (p.portalFrom && n === inHandAtPortal(p.plan?.progress.doneThrough ?? null) ? p.portalFrom : null),
          stageDoneOn: (n) => {
            const done = of("stage.done").find((e) => e.projectId === p.id && e.n === n);
            return done ? datePart(done.at) : null;
          },
          // One figure per stage (audit F11): the site's newest word on it, a week's upload, or a
          // task moved after that upload (then the tasks' own figures).
          stagePercent: (n) => {
            const week = reportedEntry(weeklyEntries, p.id, n);
            if (!week) return null;
            const moved = of("site-task.progress").some((e) => e.projectId === p.id && (eventIndex.get(e.id) ?? 0) > weekIndex(week.id) && rawPlan.tasks.find((t) => t.id === e.taskId)?.milestone === n);
            return moved ? null : week.percent;
          },
          taskUpdate: (taskId) => {
            // After stage 10: the final inspection and the handover close the plan's two close-out tasks.
            const closed = closeOutTaskUpdate(events, p.id, taskId);
            if (closed) return closed;
            const update = [...of("site-task.progress")].reverse().find((e) => e.taskId === taskId);
            // A stage of one site task: a week's upload after the task's own update is its figure too.
            const task = rawPlan.tasks.find((t) => t.id === taskId);
            const only = task?.milestone != null && task.track === "engineering" && rawPlan.tasks.filter((t) => t.milestone === task.milestone && t.track === "engineering").length === 1;
            const week = only && task.milestone != null ? reportedEntry(weeklyEntries, p.id, task.milestone) : null;
            if (week && (!update || weekIndex(week.id) > (eventIndex.get(update.id) ?? 0))) return { percent: week.percent, at: week.at };
            return update ? { percent: update.percent, at: update.at } : null;
          },
          designOf: (templateId) => {
            // The final estimation is the project's revised pricing once there is one: under way
            // once sent, done when the client approves it.
            const revised = templateId === "fa-estimate" ? pricing.api.revisedPricingFor(p.id) : null;
            if (revised?.state === "approved" && revised.approvedAt)
              return { state: "done", startedOn: datePart(revised.sentAt ?? revised.createdAt), doneOn: datePart(revised.approvedAt) };
            if (revised && revised.state !== "draft") return { state: "in-progress", startedOn: datePart(revised.sentAt ?? revised.createdAt) };
            return designTaskState(p.id, templateId, events);
          },
        })
      : null;
    if (plan) planViews.set(p.id, plan);
    if (plan) {
      // A new client's house is building from the day stage 1 may open: every stage before
      // construction done (the design approved, sheet by sheet) and instalment 1 received.
      const designDone = plan.stages.filter((s) => s.phase === "pre-construction").every((s) => s.state === "done");
      if (p.phase === "in-design" && designDone && paidOn(1)) p.phase = "building";
      // After stage 10: the final inspection (from it on, no weekly photos are asked for), then
      // the handover, which marks the house Handed over like one finished before the portal.
      const inspection = plan.stages.find((s) => s.id === "inspection");
      const built = plan.stages.every((s) => s.milestone === null || s.state === "done");
      if (built && inspection?.state === "done") p.inspectedOn = inspection.doneOn;
      const handedOver = handoverEventOf(events, p.id);
      if (handedOver && p.phase === "building") {
        p.phase = "handed-over";
        p.handedOverOn = handedOver.on;
      }
    }
    const stageOf = (n: number) => plan?.stages.find((s) => (n === 0 ? s.id === "initiation" : s.milestone === n));

    const milestones: MilestoneView[] = [];
    for (const seed of p.milestones) {
      const amount = amountOf(seed.n);
      const total = withGst(amount).total;
      const mine = receipts.filter((r) => r.projectId === p.id && r.n === seed.n);
      const received = sum(mine.map((r) => r.amount));
      const bank = sum(mine.filter((r) => r.source === "bank").map((r) => r.amount));
      // Instalment n falls due inside milestone n-1: that milestone's "done" is the one that
      // bears on it (milestone n itself cannot be done before instalment n is paid).
      const fallsIn = fallsInMilestone(seed.n);
      const done = fallsIn > 0 ? of("stage.done").find((e) => e.projectId === p.id && e.n === fallsIn) : undefined;
      const raised = of("payment.raised").find((e) => e.projectId === p.id && e.n === seed.n);
      const accepted = of("stage.accepted").find((e) => e.projectId === p.id && e.n === seed.n);
      const approved = of("payment.approved").find((e) => e.projectId === p.id && e.n === seed.n);
      const wasRaised = ["raised", "approved", "part-paid", "paid"].includes(seed.state) || !!raised;
      const wasApproved = ["approved", "part-paid", "paid"].includes(seed.state) || approvedHere(p.id, seed.n);
      // Instalment n falls due in its week inside milestone n-1, or as soon as that milestone is done.
      const inst = instalmentOf(seed.n);
      const dueOn = plan ? instalmentDate(plan, seed.n) : (seed.doneOn ?? p.signedOn ?? clockToday());
      const fallsInStage = fallsIn > 0 ? plan?.stages.find((s) => s.milestone === fallsIn) : undefined;
      const dueReached =
        !!plan && seed.n > 0 && (daysBetween(dueOn, clockToday()) >= 0 || fallsInStage?.state === "done" || !!done);
      const wasDone = (seed.state !== "under-way" && seed.state !== "to-come") || dueReached;
      let state: MilestoneState = seed.state;
      if (wasRaised) state = received >= total ? "paid" : received > 0 ? "part-paid" : wasApproved ? "approved" : "raised";
      else if (received >= total && total > 0) state = "paid";
      else if (seed.n === 0 && received > 0) state = "part-paid";
      // A house opened here with nothing paid at booking: the sign-up is due from the day the
      // workspace opened, so its letter can be raised (and then paid and recorded) like any other.
      else if (seed.n === 0 && of("workspace.opened").some((e) => e.projectId === p.id)) state = "done";
      else if (wasDone) state = "done";
      else if (fallsInStage?.state === "current") state = "under-way";
      else state = "to-come";
      // Row n's own work: construction milestone n (row 0: everything before construction).
      const workStage = seed.n === 0 ? undefined : stageOf(seed.n);
      const preStages = plan?.stages.filter((s) => s.phase === "pre-construction") ?? [];
      const work: MilestoneView["work"] =
        seed.n === 0
          ? preStages.length > 0 && preStages.every((s) => s.state === "done")
            ? "done"
            : preStages.some((s) => s.state !== "upcoming")
              ? "in-progress"
              : "not-started"
          : workStage?.state === "done"
            ? "done"
            : workStage?.state === "current"
              ? "in-progress"
              : workStage?.state === "held"
                ? "held"
                : "not-started";
      const workStart = seed.n === 0 ? (preStages[0]?.plannedStart ?? dueOn) : (workStage?.plannedStart ?? dueOn);
      const workEnd = seed.n === 0 ? (preStages[preStages.length - 1]?.plannedEnd ?? dueOn) : (workStage?.plannedEnd ?? dueOn);
      const startedOn = seed.startedOn ?? (seed.n === 0 ? preStages[0]?.startedOn : workStage?.startedOn);
      const view: MilestoneView = {
        ...seed,
        amount,
        state,
        total,
        received,
        bank,
        client: received - bank,
        doneOn: seed.doneOn ?? done?.at,
        doneBy: seed.doneBy ?? done?.by,
        acceptedAt:
          seed.acceptedAt ?? accepted?.at ?? (p.id === "iyer" ? projection.milestones.find((m) => m.id === seed.n)?.acceptedAt : undefined),
        raisedAt: seed.raisedAt ?? raised?.at,
        raisedBy: seed.raisedBy ?? raised?.by,
        approvedAt:
          seed.approvedAt ??
          (p.id === "iyer" ? projection.milestones.find((m) => m.id === seed.n)?.approvedAt : approved?.at) ??
          clientPaid(p.id, seed.n)?.at,
        letterNo: seed.letterNo ?? raised?.letterNo,
        paidOn: seed.paidOn ?? (state === "paid" && mine.length > 0 ? mine[mine.length - 1].on : undefined),
        startedOn,
        photos: seed.photos ?? done?.photos,
        work,
        workPercent: seed.n === 0 ? (work === "done" ? 100 : 0) : (workStage?.percent ?? 0),
        workStart,
        workEnd,
        workDoneOn: seed.n === 0 ? undefined : workStage?.doneOn,
        dueWeek: inst?.week ?? 1,
        dueOn,
        fallsIn,
        fallsInDoneOn: fallsInStage?.state === "done" ? fallsInStage.doneOn : undefined,
      };
      if (split && split.n === seed.n) {
        if (split.status === "approved") {
          view.parts = split.amounts.map((a, i) => ({
            label: `${seed.n}${i === 0 ? "a" : "b"}`,
            amount: a,
            total: split.totals[i],
          }));
        } else if (split.status === "waiting") view.pendingSplit = true;
      }
      milestones.push(view);
    }

    // An approved client change on site with a cost joins the Net cost (paid by its own link, not the instalments).
    const contractValue =
      (p.id === "iyer" ? projection.agreedValue : p.originalValue + sum(p.revisions.map((r) => r.amount))) + approvedChangeCost(p.id);
    const valueHistory = [
      { label: "Signed", amount: p.originalValue, at: p.signedOn ?? "" },
      ...p.revisions.map((r) => ({ label: r.label, amount: r.amount, at: r.approvedAt })),
      ...changeRecords
        .filter((c) => c.projectId === p.id && countsInNetCost(c))
        .map((c) => ({ label: `Site change, ${lowerFirst(c.what)}`, amount: c.amount ?? 0, at: c.decidedAt ?? "" })),
    ];
    if (p.id === "iyer") {
      for (const change of projection.changes) {
        const original = seedRecords().changes.find((c) => c.id === change.id);
        if (change.status !== "approved" || original?.status !== "pending") continue;
        valueHistory.push({
          label: `${change.addendum}, ${lowerFirst(change.title)}`,
          amount: change.cost,
          at: state.changeDecisions[change.id]?.at ?? change.decidedOn ?? "",
        });
      }
    }

    const builtStates: MilestoneState[] = ["done", "raised", "approved", "part-paid", "paid"];
    // An approved change with a cost is work done (and so in the margin) once it is earned: its
    // payment confirmed, the same day it joins Received and Cash, or its stage built.
    const changesEarned = sum(
      changeRecords
        .filter((c) => c.projectId === p.id && countsInNetCost(c) && (!!c.confirmed || plan?.stages.find((s) => s.milestone === c.n)?.state === "done"))
        .map((c) => c.amount ?? 0),
    );
    const workDone = sum(milestones.filter((m) => builtStates.includes(m.state)).map((m) => m.amount)) + changesEarned;
    const myBills = liveBills.filter((b) => b.projectId === p.id);
    const spent = sum(myBills.map((b) => b.amount));
    const committed = sum(pos.filter((po) => po.projectId === p.id && !po.billed).map((po) => po.amount));
    const costs = spent + committed;
    const receivedBefore =
      sum(
        receipts
          .filter((r) => r.projectId === p.id)
          .map((r) => {
            const m = milestones.find((x) => x.n === r.n);
            return m && m.total > 0 ? Math.round((r.amount * m.amount) / m.total) : 0;
          }),
      ) +
      sum(additions.filter((a) => a.projectId === p.id).map((a) => a.amount)) +
      // A client change's payment, once procurement confirms it (before GST): it is in the Net
      // cost from her approval, and in Received and Cash from the day the money is confirmed.
      sum(changeRecords.filter((c) => c.projectId === p.id && countsInNetCost(c) && !!c.confirmed).map((c) => c.amount ?? 0));
    const building = milestones.find((m) => m.n === 1);
    const marginShown = !!building && builtStates.includes(building.state);
    const margin = marginShown ? workDone - costs : null;

    const strip: StripCell[] = [];
    for (const m of milestones) {
      const cellState: StripCell["state"] =
        m.state === "paid" && m.work === "in-progress" ? "under-way" : m.state === "done" ? "built" : m.state;
      const words = (label: string) =>
        `${label}, ${
          {
            "to-come": m.expected ? `expected ${m.expected}` : "to come",
            "under-way": "under way",
            built: "built, payment not raised",
            raised: `raised, with ${clientWord(p.id)}`,
            approved: "approved, waiting for the bank",
            "part-paid": "part paid",
            paid: "paid",
          }[cellState]
        }`;
      if (m.parts) {
        m.parts.forEach((part, i) =>
          strip.push({
            n: m.n,
            label: part.label,
            state: cellState,
            split: i === 0 ? "a" : "b",
            words: words(`Instalment ${part.label}`),
          }),
        );
      } else {
        strip.push({
          n: m.n,
          label: m.n === 0 ? "Sign-up" : String(m.n),
          state: cellState,
          pendingSplit: m.pendingSplit || undefined,
          words: words(m.n === 0 ? "Sign-up" : `Instalment ${m.n}`),
        });
      }
    }

    const currentMilestone = plan?.currentMilestone ?? null;
    const underWay = currentMilestone !== null ? milestones.find((m) => m.n === currentMilestone) : undefined;
    const currentStage = plan?.stages.find((s) => s.id === plan.currentStage);
    // Building with every construction stage done: the close-out stage in hand, else the last one.
    const closeOutStages = plan?.stages.filter((s) => s.phase === "close-out") ?? [];
    const allBuilt = !!plan && plan.stages.some((s) => s.milestone !== null) && plan.stages.every((s) => s.milestone === null || s.state === "done");
    const closeOut =
      currentMilestone !== null
        ? undefined
        : currentStage?.phase === "close-out"
          ? currentStage
          : allBuilt
            ? (closeOutStages.find((s) => s.state !== "done") ?? closeOutStages[closeOutStages.length - 1])
            : undefined;
    const stageWords =
      p.phase === "draft"
        ? "Draft"
        : p.phase === "invited"
          ? p.clientSignedInOn
            ? "In design"
            : "Invited, not signed in yet"
          : p.phase === "in-design"
            ? currentStage
              ? `In design, ${lowerFirst(currentStage.short)}`
              : "In design"
            : p.phase === "handed-over"
              ? "Handed over"
              : closeOut
                ? // Past the ten stages: the close-out stage by its work ("Final inspection", "Handover").
                  closeOut.short
                : `Building, stage ${currentMilestone ?? Math.min(10, milestones.filter((m) => builtStates.includes(m.state)).length)}`;
    const daysAtStage = daysSince(
      p.phase === "building" ? (underWay?.startedOn ?? underWay?.workStart ?? p.signedOn ?? clockToday()) : (p.invitedAt ?? p.onboardedOn ?? clockToday()),
    );

    const openMoney = milestones.find((m) => m.state === "raised" || m.state === "approved" || m.state === "part-paid");
    let next: ProjectView["next"] = null;
    if (openMoney) {
      const overdue = openMoney.approvedAt ? daysSince(openMoney.approvedAt) - OVERDUE_AFTER_DAYS : 0;
      const tail =
        openMoney.state === "raised"
          ? `with ${clientWord(p.id)}`
          : openMoney.state === "part-paid"
            ? `part paid, ${inr(openMoney.total - openMoney.received)} to come${overdue > 0 ? `, overdue ${dayCount(overdue)}` : ""}`
            : overdue > 0
              ? `with the bank, overdue ${dayCount(overdue)}`
              : "with the bank";
      next = {
        n: openMoney.n,
        words: `${openMoney.n === 0 ? "Sign-up" : `Instalment ${openMoney.n}`}, ${inr(openMoney.total)}, ${tail}`,
        amount: openMoney.total,
      };
    } else if (underWay) {
      next = {
        n: underWay.n,
        words: `${stageName(underWay.n)}, ${lowerFirst(milestoneStage(underWay.n)?.short ?? underWay.name)}, ${
          underWay.work === "held" ? "waiting for its instalment" : "under way"
        }`,
      };
    }

    return {
      ...p,
      milestones,
      contractValue,
      contract: withGst(contractValue),
      signedContract: withGst(p.originalValue),
      netCost: withGst(contractValue),
      netCostChanged: contractValue !== p.originalValue,
      valueHistory,
      strip,
      stageWords,
      workDone,
      workDonePercent: contractValue > 0 ? Math.round((workDone / contractValue) * 100) : 0,
      costs,
      committed,
      spent,
      received: receivedBefore,
      margin,
      marginPercent: margin === null || workDone === 0 ? null : Math.round((margin / workDone) * 100),
      cash: receivedBefore - spent,
      next,
      daysAtStage,
      clientWord: clientWord(p.id),
      plan,
      currentMilestone,
      headAtSigning:
        p.id === "iyer" ? undefined : (of("head.changed").find((e) => e.projectId === p.id)?.from ?? openingHeads.get(p.id)) || undefined,
    };
  });
  const projectOf = (id: ProjectId) => projectViews.find((p) => p.id === id);

  // Letters: every raised milestone with a demand letter.
  const letters: LetterView[] = [];
  for (const p of projectViews) {
    for (const m of p.milestones) {
      if (!m.letterNo || !["raised", "approved", "part-paid", "paid"].includes(m.state)) continue;
      const overdueDays =
        m.state === "approved" || m.state === "part-paid"
          ? Math.max(0, (m.approvedAt ? daysSince(m.approvedAt) : 0) - OVERDUE_AFTER_DAYS)
          : 0;
      const status: string[] =
        m.state === "raised"
          ? ["Raised"]
          : m.state === "paid"
            ? ["Paid"]
            : m.state === "part-paid"
              ? overdueDays > 0
                ? ["Part paid", `Overdue ${dayCount(overdueDays)}`]
                : ["Part paid"]
              : overdueDays > 0
                ? [`Overdue ${dayCount(overdueDays)}`]
                : ["Approved, waiting for the bank"];
      letters.push({
        letterNo: m.letterNo,
        short: letterShort(m.letterNo),
        projectId: p.id,
        projectName: p.name,
        n: m.n,
        milestoneName: m.name,
        raisedAt: m.raisedAt ?? "",
        raisedBy: m.raisedBy,
        acceptedAt: m.acceptedAt,
        approvedAt: m.approvedAt,
        amount: m.amount,
        total: m.total,
        received: m.received,
        bank: m.bank,
        client: m.client,
        state: m.state as LetterView["state"],
        status,
        overdueDays,
        days: daysSince(m.state === "raised" ? m.raisedAt ?? clockToday() : m.approvedAt ?? m.raisedAt ?? clockToday()),
        receipts: receipts.filter((r) => r.projectId === p.id && r.n === m.n),
      });
    }
  }

  // Cost revisions: the seed, the client's decisions on Iyer's, and any raised here.
  const revisions: RevisionView[] = seedRecords().revisions.map((r) => {
    const change = projection.changes.find((c) => c.id === r.changeId);
    const status: RevisionView["status"] =
      change?.status === "approved"
        ? "approved"
        : change?.status === "changes-asked"
          ? "changes-asked"
          : change?.status === "declined"
            ? "declined"
            : "with-client";
    return {
      ...r,
      status,
      addendum: change?.addendum,
      statusWords:
        status === "approved"
          ? `Approved${change?.addendum ? `, ${change.addendum}` : ""}`
          : status === "changes-asked"
            ? `${clientWord(r.projectId) === "client" ? "The client" : clientWord(r.projectId)} asked for changes`
            : status === "declined"
              ? "Declined"
              : `With ${clientWord(r.projectId)}`,
    };
  });
  // Each revision raised here is numbered under the year it was raised in ("CR-2027-001").
  const liveRevisionIds = numbersInOrder(
    "CR",
    of("revision.raised").map((e) => e.at),
    seedRecords().revisions.map((r) => r.id),
    3,
  );
  const revisionIdOf = new Map<string, string>();
  of("revision.raised").forEach((e, i) => {
    const id = liveRevisionIds[i];
    revisionIdOf.set(e.id, id);
    revisions.push({
      id,
      projectId: e.projectId,
      item: e.item,
      amount: e.amount,
      days: e.days,
      specSheet: e.specSheet,
      raisedAt: e.at,
      raisedBy: e.by,
      status: "with-client",
      statusWords: `With ${clientWord(e.projectId)}`,
      heldUntil: e.heldUntil,
      lands: e.lands,
      fromRequest: e.fromRequest,
    });
  });

  // Tasks, with this tab's assignments, hand-ins and hours.
  const time: TimeEntry[] = [...seedRecords().time, ...of("time.logged").map((e) => e.entry)];
  const rawTasks: TaskSeed[] = [...seedRecords().tasks, ...of("task.assigned").map((e) => e.task)].map((t) => ({ ...t }));
  // Who did a task before it was handed on (work.passed): their logged hours stay on it.
  const earlierDoers = new Map<string, PersonId[]>();
  // The files each hand-in sent (its note), the latest hand-in's.
  const handedFiles = new Map<string, string[]>();
  for (const e of events) {
    if (e.kind === "work.passed") {
      for (const t of rawTasks) {
        if (e.tasks?.includes(t.id) && t.person === e.from) {
          earlierDoers.set(t.id, [...(earlierDoers.get(t.id) ?? []), e.from]);
          t.person = e.to;
        }
        if (e.reviews?.includes(t.id) && t.assignedBy === e.from) t.assignedBy = e.to;
      }
      continue;
    }
    if (e.kind !== "task.submitted" && e.kind !== "task.accepted" && e.kind !== "task.sent-back") continue;
    const t = rawTasks.find((x) => x.id === e.taskId);
    if (!t) continue;
    if (e.kind === "task.submitted") {
      t.status = "submitted";
      t.submittedAt = e.at;
      handedFiles.set(t.id, (e.note ?? "").split(",").map((x) => x.trim()).filter(Boolean));
    } else if (e.kind === "task.accepted") {
      t.status = "accepted";
      t.acceptedAt = e.at;
    } else {
      t.status = "revision";
      t.note = e.note ?? t.note;
    }
  }
  const tasks: TaskView[] = rawTasks.map((t) => {
    const open = t.status === "planned" || t.status === "in-progress" || t.status === "revision";
    const due = t.dueAt ? dueWords(t.dueAt) : null;
    const overdue = open && due === "Overdue";
    // Consultation time is logged by anyone on the team; other tasks by their owner.
    const logged = time.filter(
      (x) => x.taskId === t.id && (t.kind === "consultation" || x.person === t.person || !!earlierDoers.get(t.id)?.includes(x.person)),
    );
    return {
      ...t,
      files: handedFiles.get(t.id) ?? [],
      personName: nameOf(t.person),
      assignedByName: nameOf(t.assignedBy),
      projectName: projectName(t.projectId),
      hoursLogged: logged.length > 0 ? sum(logged.map((x) => x.hours)) : t.loggedHours,
      due,
      overdue,
      statusWords:
        t.status === "submitted"
          ? `With ${firstOf(t.assignedBy)}`
          : t.status === "accepted"
            ? "Accepted"
            : t.status === "revision"
              ? overdue
                ? "Overdue"
                : "Sent back"
              : due ?? "In progress",
    };
  });

  // Advisory hours per project. Iyer's are the client's own figures.
  const creditSeeds = [
    ...seedRecords().credits,
    // A project opened or brought in here: the hours onboarding set, and those used before the portal.
    ...seeds
      .filter((p) => p.credits && !seedRecords().credits.some((c) => c.projectId === p.id))
      .map((p) => ({
        projectId: p.id,
        before: { granted: p.credits?.before ?? 0, used: p.credits?.usedBefore ?? 0 },
        during: { granted: p.credits?.during ?? 0, used: 0 },
        constructionStarted: p.phase === "building" || p.phase === "handed-over",
      })),
  ];
  const credits: CreditView[] = creditSeeds.map((seed) => {
    if (seed.projectId === "iyer") {
      const c = projection.credits;
      return {
        projectId: "iyer",
        before: c.before,
        during: c.during,
        current: "during",
        left: c.left,
        low: c.low,
        over: c.over,
        added: c.added,
      };
    }
    const before = { ...seed.before };
    const during = { ...seed.during };
    const added: CreditAddition[] = [];
    // Hours paid for here through an architect fee (client request, head's approval, fee received).
    for (const bought of hoursBoughtInTab(events))
      if (bought.projectId === seed.projectId) (seed.constructionStarted ? during : before).granted += bought.hours;
    for (const addition of seedRecords().additions) {
      if (addition.projectId !== seed.projectId) continue;
      added.push(addition);
      (addition.pool === "before" ? before : during).granted += addition.hours;
    }
    for (const e of events) {
      if (e.kind === "credits.added" && e.addition.projectId === seed.projectId) {
        added.push(e.addition);
        (e.addition.pool === "before" ? before : during).granted += e.addition.hours;
      } else if (e.kind === "credits.edited" && e.projectId === seed.projectId) {
        (e.pool === "before" ? before : during).granted = e.to;
      } else if (e.kind === "time.logged" && e.entry.consultation && e.entry.projectId === seed.projectId) {
        (seed.constructionStarted ? during : before).used += e.entry.hours;
      }
    }
    const pool = seed.constructionStarted ? during : before;
    const left = pool.granted - pool.used;
    // A handed-over project's hours are closed, so they are never low.
    const closed = seedOf(seed.projectId)?.phase === "handed-over";
    return {
      projectId: seed.projectId,
      before,
      during,
      current: seed.constructionStarted ? "during" : "before",
      left,
      low: !closed && left <= LOW_HOURS,
      over: Math.max(0, pool.used - pool.granted),
      added,
    };
  });

  // Hours asked for are client requests now (fees.ts), routed to the Project Head; listed here
  // for the older hours screens, `open` until the head decides and the fee is settled.
  const hourRequests = deriveClientRequests(deskEvents(events), (id) => {
    // The Project Head as the team stands now (the admin's change or the Head Architect's hand-down).
    const seed = seedOf(id) ?? seedRecords().projects.find((x) => x.id === id);
    const head = seed?.team.head;
    return head ? { head, client: seed?.clients[0] ?? "Client" } : undefined;
  }).filter((r) => r.type === "hours");
  const legacyRequests = [
    ...of("credits.requested").map((e) => ({
      id: `hours:${e.id}`,
      projectId: e.projectId,
      by: nameOf(e.by),
      hours: e.hours,
      at: e.at,
    })),
    ...(state.creditsRequested &&
    !of("credits.requested").some((e) => e.projectId === "iyer") &&
    !hourRequests.some((r) => r.projectId === "iyer")
      ? [{ id: "hours:iyer-asked", projectId: "iyer" as ProjectId, by: seedOf("iyer")?.clients[0] ?? "Client", hours: 5, at: `${clockToday()}T09:00` }]
      : []),
  ].map((r) => ({
    ...r,
    days: daysSince(r.at),
    open: !additions.some((a) => a.projectId === r.projectId && a.at >= r.at),
  }));
  const creditRequests: CreditRequestView[] = [
    ...hourRequests.map((r) => ({
      id: `hours:${r.id}`,
      projectId: r.projectId,
      by: r.askedBy,
      hours: r.hours ?? 0,
      at: r.raisedAt,
      days: daysSince(r.raisedAt),
      open: r.open,
    })),
    ...legacyRequests,
  ];

  // Designs with the client, on every project.
  const designViews: DesignView[] = [
    ...projection.designs.map((d) => ({
      projectId: "iyer" as ProjectId,
      designId: d.design.id,
      title: d.design.title,
      version: d.latest.version,
      status: d.status,
      sentAt: d.latest.uploadedOn,
      by: d.latest.uploadedBy,
      days: d.status === "awaiting" ? daysSince(d.latest.uploadedOn) : 0,
    })),
    ...seedRecords().designSummaries.map((d) => {
      const upload = [...of("design.uploaded")].reverse().find((e) => e.projectId === d.projectId && e.designId === d.designId);
      const sentAt = upload?.at ?? d.sentAt;
      return {
        projectId: d.projectId,
        designId: d.designId,
        title: d.title,
        version: upload?.version ?? d.version,
        status: d.status,
        sentAt,
        by: nameOf(upload?.by ?? d.by),
        days: d.status === "awaiting" ? daysSince(sentAt) : 0,
      };
    }),
  ];

  const posts = threadPosts(events);
  const log = recordLog(events);

  // ---- Stamps: each thing's history, newest first ----

  const stamps = new Map<string, StampView[]>();
  const stamp = (key: string, view: StampView) => {
    const list = stamps.get(key) ?? [];
    list.push(view);
    stamps.set(key, list);
  };
  const projectTeam = (id: ProjectId): PersonId[] => {
    const p = seedOf(id);
    if (!p) return [];
    return [...new Set<PersonId>([p.team.poc, p.team.head, ...p.team.architects, ...p.team.engineers, ...p.team.procurement])];
  };
  // Who a project's emails go to: its clients who sign in; the others by name (people the portal does not know).
  const clientsOf = (id: ProjectId): { to: PersonId[]; others: string[] } => {
    const known = clientPeopleOf(id);
    return {
      to: known.filter((x) => canSignIn(x.id)).map((x) => x.id),
      others: (seedOf(id)?.clients ?? []).filter((name) => !known.some((x) => x.name === name)),
    };
  };
  const accountant = postHolderId("accountant");
  const admin = postHolderId("admin");
  const withIds = (...ids: (PersonId | null | undefined)[]): PersonId[] => ids.filter((x): x is PersonId => !!x);

  for (const r of requests) {
    const key = `mr:${r.no}`;
    const procurement = procurementFor(r.projectId);
    const raisedEvent = of("request.raised").find((e) => e.no === r.no);
    // A site engineer's request goes to the house's Project Manager first; procurement has it once he checks it (19 Dec).
    const checkedOnRaise = !!r.approvedAt && r.approvedAt <= r.at;
    const firstTo = checkedOnRaise || !r.manager ? procurement : [r.manager];
    if (raisedEvent?.queued) stamp(key, { words: "Saved with no signal", at: r.at, by: r.by });
    else
      stamp(key, {
        words: "Sent",
        at: r.at,
        by: r.by,
        carbon: { to: firstTo },
      });
    const sent = of("request.sent").find((e) => e.no === r.no);
    if (sent)
      stamp(key, {
        words: "Sent",
        at: sent.at,
        by: sent.by,
        carbon: { to: firstTo },
      });
    if (r.approvedAt && r.approvedBy && !checkedOnRaise) stamp(key, { words: "PM approved", at: r.approvedAt, by: r.approvedBy, carbon: { to: procurement } });
    if (r.returnedAt && r.returnedBy) stamp(key, { words: "Sent back", at: r.returnedAt, by: r.returnedBy, carbon: { to: [r.by] } });
    for (const x of r.escalations) stamp(key, { words: "Escalated", at: x.at, by: x.by, carbon: { to: procurement } });
    if (r.seenAt && r.seenBy) stamp(key, { words: "Seen", at: r.seenAt, by: r.seenBy });
    // A PO after which some line is still short is a PO in part; the one that completes
    // every line is the PO uploaded.
    const orderedSoFar: Record<string, number> = {};
    for (const po of [...r.pos].sort((a, b) => a.at.localeCompare(b.at))) {
      for (const l of po.lines) orderedSoFar[l.lineId] = (orderedSoFar[l.lineId] ?? 0) + l.qty;
      const complete = r.lines.every((line) => (orderedSoFar[line.id] ?? 0) >= line.qty);
      stamp(key, {
        words: complete ? "PO uploaded" : "PO uploaded in part",
        at: po.at,
        by: po.by,
        carbon: { to: [r.by] },
      });
    }
    if (r.deliveredAt && r.deliveredBy) stamp(key, { words: "Delivered", at: r.deliveredAt, by: r.deliveredBy });
  }

  for (const p of projectViews) {
    for (const m of p.milestones) {
      const key = `pay:${p.id}:${m.n}`;
      if (m.doneOn && m.doneBy && m.n > 0)
        stamp(key, {
          words: "Stage done",
          at: m.doneOn,
          by: m.doneBy,
          carbon: { to: [p.team.head] },
        });
      if (m.raisedAt && m.raisedBy) {
        const client = clientsOf(p.id);
        stamp(key, {
          words: "Payment raised",
          at: m.raisedAt,
          by: m.raisedBy,
          carbon: {
            to: [...client.to, ...withIds(accountant)],
            others: client.others,
          },
        });
      }
      // Only Iyer Residence's client acts carry her name before the record; other clients act outside the sample.
      const iyerClient = p.id === "iyer" ? clientsOf(p.id).to[0] : undefined;
      if (iyerClient && m.acceptedAt)
        stamp(key, {
          words: "Stage accepted",
          at: m.acceptedAt,
          by: iyerClient,
          carbon: { to: withIds(p.team.head, accountant) },
        });
      if (iyerClient && m.approvedAt)
        stamp(key, {
          words: "Approved",
          at: m.approvedAt,
          by: iyerClient,
          carbon: { to: withIds(accountant, p.team.head) },
        });
      let running = 0;
      for (const r of receipts.filter((x) => x.projectId === p.id && x.n === m.n)) {
        running += r.amount;
        if (r.reference === "Earlier payment") continue;
        const client = clientsOf(p.id);
        stamp(key, {
          words: `${running >= m.total ? "Paid" : "Part paid"}, ${inr(r.amount)} from the ${r.source === "bank" ? "bank" : "client"}`,
          // A receipt's own date has no time; the moment it was recorded does.
          at: of("receipt.recorded").find((e) => e.receipt.id === r.id)?.at ?? r.on,
          by: r.by,
          // The client and the Project Head are told money came in, on every project.
          carbon: {
            to: [...client.to, p.team.head],
            others: client.others,
          },
        });
      }
    }
  }

  for (const t of tasks) {
    const key = `task:${t.id}`;
    const assigned = of("task.assigned").find((e) => e.task.id === t.id);
    if (t.kind === "work")
      stamp(key, {
        words: "Assigned",
        at: assigned?.at ?? t.assignedOn,
        by: t.assignedBy,
        carbon: assigned ? { to: [t.person] } : undefined,
      });
    if (t.submittedAt && !events.some((e) => e.kind === "task.submitted" && e.taskId === t.id))
      stamp(key, { words: "Submitted", at: t.submittedAt, by: t.person });
    if (t.acceptedAt && !events.some((e) => e.kind === "task.accepted" && e.taskId === t.id))
      stamp(key, { words: "Accepted", at: t.acceptedAt, by: t.assignedBy });
  }
  for (const e of events) {
    if (e.kind === "task.submitted" || e.kind === "task.accepted" || e.kind === "task.sent-back") {
      const t = tasks.find((x) => x.id === e.taskId);
      if (!t) continue;
      const to = e.kind === "task.submitted" ? t.assignedBy : t.person;
      stamp(`task:${t.id}`, {
        words: e.kind === "task.submitted" ? "Submitted" : e.kind === "task.accepted" ? "Accepted" : "Sent back",
        at: e.at,
        by: e.by,
        // A hand-in lands in the reviewer's own register; a decision on the owner's task list.
        carbon: { to: [to] },
      });
    } else if (e.kind === "bill.entered" && e.poNo) {
      stamp(`bill:${e.poNo}`, { words: "Bill entered", at: e.at, by: e.by });
    } else if (e.kind === "revision.raised") {
      const client = clientsOf(e.projectId);
      const rowId = `rev:${revisionIdOf.get(e.id) ?? e.id}`;
      const team = projectTeam(e.projectId).filter((id) => id !== e.by);
      const view: StampView = {
        words: "Cost revision raised",
        at: e.at,
        by: e.by,
        carbon: {
          // The client first, then the procurement lead, then the rest of the team.
          to: [...client.to, ...team.filter((id) => isProcurementLead(id)), ...team.filter((id) => !isProcurementLead(id))],
          others: client.others,
        },
      };
      stamp(rowId, view);
      if (e.fromRequest) stamp(`flag:${e.fromRequest}`, view);
    } else if (e.kind === "schedule.proposed") {
      const view: StampView = {
        words: "Split proposed",
        at: e.at,
        by: e.by,
        carbon: clientsOf(e.projectId).to.length > 0 ? { to: clientsOf(e.projectId).to } : undefined,
      };
      stamp(`sched:${e.projectId}:${e.n}`, view);
      const note = seedRecords().registerNotes.find((x) => x.projectId === e.projectId && x.n === e.n);
      if (note) stamp(note.id, view);
    } else if (e.kind === "schedule.decided") {
      const head = seedOf(e.projectId)?.team.head || postHolderId("headArchitect");
      stamp(`sched:${e.projectId}:${e.n}`, {
        words: e.status === "approved" ? "Split approved" : "Changes asked",
        at: e.at,
        by: e.by,
        carbon: { to: withIds(head, accountant) },
      });
    } else if (e.kind === "draft.saved") {
      stamp(`draft:${e.draftId}`, { words: `Step ${e.step} saved`, at: e.at, by: e.by });
    } else if (e.kind === "workspace.opened") {
      const client = clientsOf(e.projectId);
      const head = seedOf(e.projectId)?.team.head;
      stamp(`draft:${e.draftId}`, {
        words: "Workspace opened and invite sent",
        at: e.at,
        by: e.by,
        // The admin is copied too, so the new project reaches her board.
        carbon: {
          to: [...new Set<PersonId>([...client.to, ...withIds(head, admin)])],
          others: client.others,
        },
      });
    } else if (e.kind === "invite.resent" && e.projectId) {
      const client = clientsOf(e.projectId);
      stamp(`invite:${e.projectId}`, {
        words: "Invite sent again",
        at: e.at,
        by: e.by,
        carbon: { to: client.to, others: client.others },
      });
    } else if (e.kind === "credits.requested") {
      stamp(`hours:${e.id}`, {
        words: "Asked for more hours",
        at: e.at,
        by: e.by,
        carbon: { to: withIds(postHolderId("businessHead"), admin) },
      });
    } else if (e.kind === "credits.added") {
      const client = clientsOf(e.addition.projectId);
      const request = creditRequests.find((r) => r.projectId === e.addition.projectId && r.at <= e.at);
      const view: StampView = {
        words: `${e.addition.hours} hours added`,
        at: e.at,
        by: e.by,
        carbon: {
          to: [...client.to, ...withIds(accountant)],
          others: client.others,
        },
      };
      if (request) stamp(request.id, view);
    } else if (e.kind === "design.uploaded") {
      const client = clientsOf(e.projectId);
      stamp(`design:${e.projectId}:${e.designId}`, {
        words: `Version ${e.version} uploaded`,
        at: e.at,
        by: e.by,
        carbon: {
          to: client.to,
          others: client.others,
        },
      });
    } else if (e.kind === "design.decided") {
      const head = seedOf(e.projectId)?.team.head || postHolderId("headArchitect") || "";
      const design = projection.designs.find((d) => d.design.id === e.designId);
      const uploader = people.find((p) => p.name === design?.latest.uploadedBy)?.id;
      const to = [...new Set<PersonId>([...(uploader ? [uploader] : []), head])];
      stamp(`design:${e.projectId}:${e.designId}`, {
        words: e.status === "approved" ? "Approved" : "Changes asked",
        at: e.at,
        by: e.by,
        carbon: { to },
      });
    } else if (e.kind === "change.decided") {
      const revision = seedRecords().revisions.find((r) => r.changeId === e.changeId);
      if (!revision) continue;
      const to: PersonId[] = withIds(postHolderId("headArchitect"), postHolderId("procurementLead"), accountant, admin);
      stamp(`rev:${revision.id}`, {
        words: e.status === "approved" ? "Approved" : e.status === "changes-asked" ? "Changes asked" : "Declined",
        at: e.at,
        by: e.by,
        carbon: { to },
      });
    }
  }
  for (const r of seedRecords().revisions) {
    if (r.raisedAt.length > 10) stamp(`rev:${r.id}`, { words: "Cost revision raised", at: r.raisedAt, by: r.raisedBy });
  }
  for (const p of projectViews) {
    if (p.invitedAt && p.phase === "invited" && !p.clientSignedInOn && !of("workspace.opened").some((e) => e.projectId === p.id))
      stamp(`invite:${p.id}`, { words: "Invite sent", at: p.invitedAt, by: p.onboardedBy });
  }
  for (const [, list] of stamps) list.splice(0, list.length, ...newestFirst(list));
  const stampsFor = (id: string) => stamps.get(id) ?? [];

  // ---- Registers ----

  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const inScope = (item: TurnItem, scope: ProjectId | "all") =>
    item.personal || scope === "all" || item.projectId === scope;
  const order = (items: TurnItem[]) =>
    items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => Number(!!b.item.overdue) - Number(!!a.item.overdue) || b.item.days - a.item.days || a.index - b.index)
      .map(({ item }) => item);
  const withStamps = (item: Omit<TurnItem, "stamps">): TurnItem => ({ ...item, stamps: stampsFor(item.id) });
  // A row's own stamp gives the time and the name, so its sentence leaves them out.
  const stamped = (id: string, words: string) => stampsFor(id).some((s) => s.words === words);
  const projectLink = (id: ProjectId) => `/staff/projects/${id}`;

  function taskRow(t: TaskView): TurnItem {
    return withStamps({
      id: `task:${t.id}`,
      projectId: t.projectId,
      title: t.title,
      sentence:
        t.status === "revision"
          ? `${t.projectName}. ${firstOf(t.assignedBy)} sent it back. ${t.note ?? ""}`.trim()
          : `${t.projectName}. ${t.deliverable}.`,
      margin: t.due ?? "Today",
      overdue: t.overdue,
      days: t.dueAt ? Math.max(0, -daysBetween(clockToday(), datePart(t.dueAt))) : 0,
      href: pageFor(t.person, people, "tasks"),
      action: { label: t.status === "planned" ? "Start" : "Hand in" },
      status: t.status === "revision" ? ["Sent back"] : undefined,
      personal: true,
    });
  }

  function requestRow(r: RequestView, forProcurement: boolean): TurnItem {
    const raiser = personOf(r.by);
    // One name per status (New, Seen, PO in part, PO sent, Delivered), as the request's step bar says it.
    const status: string[] = [requestStatusWords(r.status)];
    if (r.late) status.push("Late for site");
    return withStamps({
      id: `mr:${r.no}`,
      projectId: r.projectId,
      title: `${forProcurement ? r.no : requestShortName(r.no)}, ${r.lineWords[0]}${r.lines.length > 1 ? ` and ${r.lines.length - 1} more` : ""}`,
      sentence: forProcurement
        ? `${r.projectCode ? `${r.projectCode} · ` : ""}${r.projectName}, stage ${r.n}. ${raiser?.name ?? r.by}, ${raiser?.phone ?? ""}. Needed by ${formatShortDate(r.neededBy)}.${
            r.stillToOrder ? ` ${r.stillToOrder.charAt(0).toUpperCase()}${r.stillToOrder.slice(1)}.` : ""
          }`
        : `${r.projectName}, stage ${r.n}. Needed by ${formatShortDate(r.neededBy)}.${
            r.stillToOrder ? ` ${r.stillToOrder.charAt(0).toUpperCase()}${r.stillToOrder.slice(1)}.` : ""
          }`,
      margin: ageWords(r.days),
      overdue: r.late,
      days: r.days,
      href: stageRequestHref(r),
      action: forProcurement
        ? { label: r.status === "New" ? "Mark seen" : "Link a PO", href: stageRequestHref(r) }
        : { label: "Mark received" },
      status,
    });
  }

  function letterRow(l: LetterView): TurnItem {
    // Part received: what is left is the figure, and the status says what came in and what is
    // left, the words Money in and the client read.
    const part = l.received > 0 && l.received < l.total;
    return withStamps({
      id: `pay:${l.projectId}:${l.n}`,
      projectId: l.projectId,
      title: `${l.projectName}, letter ${l.short}`,
      sentence: `${instalmentName(l.n)}, approved ${l.approvedAt ? formatShortDate(datePart(l.approvedAt)) : ""}.${
        l.received > 0 ? ` ${inr(l.total - l.received)} still to come.` : ""
      }`,
      margin: l.overdueDays > 0 ? "Overdue" : ageWords(l.days),
      overdue: l.overdueDays > 0,
      days: l.days,
      href: moneyRowHref(l.projectId, l.n),
      action: { label: "Record money in", href: moneyRowHref(l.projectId, l.n) },
      figure: inr(part ? l.total - l.received : l.total),
      status: part ? l.status.map((s) => (s === "Part paid" ? receivedLeftWords(l.received, l.total) : s)) : l.status,
    });
  }

  function buildTurns(person: PersonId): TurnItem[] {
    const me = personOf(person);
    if (!me) return [];
    const items: TurnItem[] = [];

    // Own open tasks due by tomorrow, and hand-ins waiting for this person's review.
    for (const t of tasks) {
      if (t.kind !== "work") continue;
      const open = t.status === "planned" || t.status === "in-progress" || t.status === "revision";
      if (t.person === person && open && t.dueAt && daysBetween(clockToday(), datePart(t.dueAt)) <= 1) items.push(taskRow(t));
      if (t.assignedBy === person && t.status === "submitted") {
        const days = daysSince(t.submittedAt ?? clockToday());
        items.push(
          withStamps({
            id: `task:${t.id}`,
            projectId: t.projectId,
            title: `Review ${firstOf(t.person)}'s ${t.short ?? lowerFirst(t.title)}`,
            sentence:
              stamped(`task:${t.id}`, "Submitted") || !t.submittedAt
                ? `${t.projectName}.`
                : `${t.projectName}. Submitted ${formatStampShort(t.submittedAt)}.`,
            margin: ageWords(days),
            days,
            href: pageFor(person, people, "tasks"),
            action: { label: "Accept" },
            alt: { label: "Send back" },
            personal: true,
          }),
        );
      }
    }

    if (me.role === "site") {
      for (const p of projectViews) {
        // Whoever may act on the site marks its stages complete: its engineers, and its Project Manager.
        if (!mayActOnSite(p, me, (id) => !!personOf(id)?.active)) continue;
        for (const m of p.milestones) {
          if (m.work !== "in-progress" || !m.siteNote || of("stage.done").some((e) => e.projectId === p.id && e.n === m.n)) continue;
          items.push(
            withStamps({
              id: `stage:${p.id}:${m.n}`,
              projectId: p.id,
              title: `${p.name}, ${lowerFirst(m.name)}`,
              sentence: `${m.siteNote.charAt(0).toUpperCase()}${m.siteNote.slice(1)}. Mark the stage done.`,
              margin: ageWords(daysSince(m.siteNoteOn ?? m.startedOn ?? clockToday())),
              days: daysSince(m.siteNoteOn ?? m.startedOn ?? clockToday()),
              href: PROJECT_HREF.stage(p.id, m.n, "work"),
              action: { label: "Mark stage done", href: PROJECT_HREF.stage(p.id, m.n, "work") },
              personal: true,
            }),
          );
        }
      }
      // A request whose engineer was deactivated is the house's engineers' to receive now.
      const siteOwns = (r: RequestView) =>
        r.by === person || (!personOf(r.by)?.active && !!projectViews.find((p) => p.id === r.projectId)?.team.engineers.includes(person));
      // An order on its way, even while the rest is still to order (F15: received order by order).
      for (const r of requests)
        if (siteOwns(r) && !r.deliveredAt && !r.queued && r.pos.some((po) => !po.receivedAt)) items.push(requestRow(r, false));
    }

    if (me.role === "architect") {
      for (const p of projectViews) {
        if (p.team.head !== person) continue;
        // Stages marked done wait for their payment to be raised.
        for (const m of p.milestones) {
          if (m.state !== "done") continue;
          const days = daysSince(m.doneOn ?? clockToday());
          items.push(
            withStamps({
              id: `pay:${p.id}:${m.n}`,
              projectId: p.id,
              title: `Raise the demand letter for ${p.name} instalment ${m.n}`,
              sentence: stamped(`pay:${p.id}:${m.n}`, "Stage done")
                ? `${fallsInWords(m)}, done.`
                : `${instalmentName(m.n)}, due the week of ${formatShortDate(m.dueOn)}${m.fallsIn > 0 ? `, in stage ${m.fallsIn}` : ""}, from ${formatShortDate(
                    datePart(m.doneOn ?? m.dueOn),
                  )}.`,
              margin: ageWords(days),
              days,
              href: PROJECT_HREF.stages(p.id),
              action: { label: "Raise payment", href: PROJECT_HREF.stages(p.id) },
              figure: inr(m.total),
            }),
          );
        }
        // A cost revision or split sent back by the client.
        for (const r of revisions) {
          if (r.projectId !== p.id || r.status !== "changes-asked") continue;
          items.push(
            withStamps({
              id: `rev:${r.id}`,
              projectId: p.id,
              title: `${p.clientWord !== "client" ? p.clientWord : "The client"} asked for changes to ${lowerFirst(r.item)}`,
              sentence: `${r.id}. Revise the price or the specification and raise it again.`,
              margin: "Today",
              days: 0,
              href: PROJECT_HREF.revision(p.id),
              action: { label: "Revise", href: PROJECT_HREF.revision(p.id) },
            }),
          );
        }
        const split = scheduleChanges.find((s) => s.projectId === p.id && s.status === "changes-asked");
        if (split)
          items.push(
            withStamps({
              id: `sched:${p.id}:${split.n}`,
              projectId: p.id,
              title: `${p.clientWord !== "client" ? p.clientWord : "The client"} asked for changes to the split of instalment ${split.n}`,
              sentence: split.comment ?? "Look again at the two parts.",
              margin: "Today",
              days: 0,
              href: PROJECT_HREF.stages(p.id),
              action: { label: "Revise split", href: PROJECT_HREF.stages(p.id) },
            }),
          );
      }
      // Notes left in this person's register, until they act on them.
      for (const note of seedRecords().registerNotes) {
        if (note.for !== person) continue;
        const acted = of("schedule.proposed").some((e) => e.projectId === note.projectId && e.n === note.n);
        if (acted) continue;
        const days = daysSince(note.on);
        items.push(
          withStamps({
            id: note.id,
            projectId: note.projectId,
            title: `Propose a split of ${projectName(note.projectId)} instalment ${note.n}`,
            sentence: note.text,
            margin: ageWords(days),
            days,
            href: PROJECT_HREF.stages(note.projectId),
            action: { label: "Propose a split", href: PROJECT_HREF.stages(note.projectId) },
          }),
        );
      }
      // Designs she asked to change go back to whoever uploaded them.
      for (const d of projection.designs) {
        if (d.status !== "changes-requested" || personOf(person)?.name !== d.latest.uploadedBy) continue;
        items.push(
          withStamps({
            id: `design:iyer:${d.design.id}`,
            projectId: "iyer",
            title: `${clientWord("iyer")} asked for changes to ${designTitleInLine(d.design.title)}, version ${d.latest.version}`,
            sentence: d.latest.comment ?? "Upload the next version.",
            margin: "Today",
            days: 0,
            href: PROJECT_HREF.design("iyer", d.design.id),
            action: { label: "Upload next version", href: PROJECT_HREF.design("iyer", d.design.id) },
          }),
        );
      }
    }

    if (me.role === "finance") {
      for (const r of requests) {
        if (r.queued || !(r.status === "New" || r.status === "Seen" || r.status === "PO in part")) continue;
        const team = seedOf(r.projectId)?.team.procurement ?? [];
        if (!team.includes(person)) continue;
        items.push(requestRow(r, true));
      }
      if (me.access.includes("finance")) {
        for (const l of letters) if (l.state === "approved" || l.state === "part-paid") items.push(letterRow(l));
        for (const po of pos) {
          if (po.billed || !po.billIn) continue;
          const days = daysSince(po.billIn);
          items.push(
            withStamps({
              id: `bill:${po.no}`,
              projectId: po.projectId,
              title: `Enter the bill for ${po.no}`,
              sentence: `${projectName(po.projectId)}, ${po.vendor}. The bill reached the office on ${formatShortDate(datePart(po.billIn))}.`,
              margin: ageWords(days),
              days,
              href: moneyRowHref(po.projectId, po.n),
              action: { label: "Enter bill", href: moneyRowHref(po.projectId, po.n) },
              figure: inr(po.amount),
            }),
          );
        }
      }
    }

    if (me.role === "bd") {
      for (const d of drafts) {
        // A prospect who paid the sign-up waits on BD from that day, before any step is saved.
        if (d.by !== person || d.opened || (d.stepsDone === 0 && !d.fromProspect)) continue;
        const name = d.step1?.name || (d.id === "kulkarni" ? "Kulkarni Eco Home" : d.step1?.clients[0] ?? d.prefill?.step1.clients[0] ?? "New client");
        const days = daysSince(d.startedAt || clockToday());
        items.push(
          withStamps({
            id: `draft:${d.id}`,
            projectId: d.id === "kulkarni" ? "kulkarni" : undefined,
            title: name,
            sentence: `${d.stepsDone} of 4 steps done. ${d.missing}`,
            margin: ageWords(days),
            days,
            href: `/staff/bd/onboard/${d.id}`,
            action: { label: "Continue", href: `/staff/bd/onboard/${d.id}` },
            status: ["Draft"],
          }),
        );
      }
      // Hours asked for go to the Project Head now (fees.ts); BD sees a request only once it
      // is escalated (desk.ts attentionFor). An invitation is the client's own BD person's to chase.
      for (const p of projectViews) {
        if (p.phase !== "invited" || p.clientSignedInOn || !p.invitedAt || p.team.poc !== person) continue;
        // A client invited through a link made here is chased by the "hasn't signed in" row
        // instead (Today, desk.ts) once it comes due, two days after the invite or the last
        // reminder; until then, and until she is first reminded, this row keeps the house in view.
        if (tabInvitedProjects.has(p.id) && onboarding.signInWaits.some((w) => w.projectId === p.id && (w.due || w.remindedAt))) continue;
        const days = daysSince(p.invitedAt);
        items.push(
          withStamps({
            id: `invite:${p.id}`,
            projectId: p.id,
            title: p.name,
            sentence: `Invited ${days === 0 ? "today" : `${dayCount(days)} ago`}, not signed in yet.`,
            margin: ageWords(days),
            days,
            href: projectLink(p.id),
            action: { label: "Resend invite" },
            status: ["Invited, not signed in yet"],
          }),
        );
      }
    }

    if (me.role === "admin") items.push(...exceptions);
    return items;
  }

  // ---- Admin exceptions ----

  const exceptions: TurnItem[] = [];
  const live = projectViews.filter((p) => p.phase !== "draft");
  const overdueLetters = letters.filter((l) => l.overdueDays > 0);
  const cashShort = new Set<ProjectId>();
  for (const p of live) {
    if (p.cash < 0 && p.margin !== null && p.margin > 0) {
      cashShort.add(p.id);
      const worst = overdueLetters.filter((l) => l.projectId === p.id).sort((a, b) => b.overdueDays - a.overdueDays)[0];
      exceptions.push(
        withStamps({
          id: `ex:cash:${p.id}`,
          projectId: p.id,
          title: `${p.name} is short of cash by ${inr(-p.cash)}, though its margin so far is ${percent(p.marginPercent ?? 0)}.`,
          sentence: worst ? `Letter ${worst.short} is overdue ${dayCount(worst.overdueDays)}.` : "Bills are ahead of the money received.",
          margin: worst ? "Overdue" : "Today",
          overdue: !!worst,
          days: worst?.days ?? 0,
          href: `${projectLink(p.id)}/money`,
          figure: inrSigned(p.cash),
        }),
      );
    }
  }
  for (const p of live) {
    if (p.margin === null || p.margin >= 0) continue;
    exceptions.push(
      withStamps({
        id: `ex:margin:${p.id}`,
        projectId: p.id,
        title: `${p.name} is losing money on the work done so far: ${inrSigned(p.margin)}, ${percent(p.marginPercent ?? 0)}.`,
        sentence: p.costNote ?? "Costs so far are above the value of the work done.",
        margin: "Today",
        days: 0,
        href: `${projectLink(p.id)}/money`,
      }),
    );
  }
  for (const l of overdueLetters) {
    if (cashShort.has(l.projectId)) continue;
    exceptions.push(
      withStamps({
        id: `ex:letter:${l.projectId}:${l.n}`,
        projectId: l.projectId,
        title:
          l.state === "part-paid"
            ? `${l.projectName} letter ${l.short}, ${receivedLeftWords(l.received, l.total)}, is overdue ${dayCount(l.overdueDays)}.`
            : `${l.projectName} letter ${l.short} is overdue ${dayCount(l.overdueDays)}, waiting for the bank.`,
        sentence:
          l.state === "part-paid"
            ? `${inr(l.total - l.received)} from the client is still to come.`
            : `${inr(l.total)} is approved and not yet paid.`,
        margin: "Overdue",
        overdue: true,
        days: l.days,
        href: moneyRowHref(l.projectId, l.n),
      }),
    );
  }
  for (const r of requests) {
    if (r.queued || r.status !== "New" || r.days < UNSEEN_DAYS) continue;
    exceptions.push(
      withStamps({
        id: `ex:unseen:${r.no}`,
        projectId: r.projectId,
        title: `${r.projectName}: ${r.no} has not been seen for ${dayCount(r.days)}.`,
        sentence: `${r.lineWords.join("; ")}. Needed by ${formatShortDate(r.neededBy)}.`,
        margin: ageWords(r.days),
        days: r.days,
        href: stageRequestHref(r),
      }),
    );
  }
  // Client approvals waiting too long. A cost revision's price is held for a set time, so it
  // only counts once that has passed.
  for (const d of designViews) {
    if (d.status !== "awaiting" || d.days <= CLIENT_WAIT_DAYS) continue;
    const p = projectOf(d.projectId);
    exceptions.push(
      withStamps({
        id: `ex:client:${d.projectId}:${d.designId}`,
        projectId: d.projectId,
        title: `${p?.name}: ${designTitleInLine(d.title)}, version ${d.version}, has waited ${dayCount(d.days)} for ${
          p?.clientWord && p.clientWord !== "client" ? p.clientWord : "the client"
        }.`,
        sentence: `${d.by} sent it on ${formatShortDate(datePart(d.sentAt))}.`,
        margin: `With ${p?.clientWord ?? "client"}`,
        marginSub: ageWords(d.days),
        client: true,
        days: d.days,
        href: projectLink(d.projectId),
      }),
    );
  }
  for (const l of letters) {
    if (l.state !== "raised" || l.days <= CLIENT_WAIT_DAYS) continue;
    const p = projectOf(l.projectId);
    exceptions.push(
      withStamps({
        id: `ex:client:pay:${l.projectId}:${l.n}`,
        projectId: l.projectId,
        title: `${l.projectName}: the payment for instalment ${l.n} has waited ${dayCount(l.days)} for ${
          p?.clientWord && p.clientWord !== "client" ? p.clientWord : "the client"
        }.`,
        sentence: `Letter ${l.short}, ${inr(l.total)}.`,
        margin: `With ${p?.clientWord ?? "client"}`,
        marginSub: ageWords(l.days),
        client: true,
        days: l.days,
        href: projectLink(l.projectId),
      }),
    );
  }
  for (const r of revisions) {
    if (r.status !== "with-client" || !r.heldUntil || daysBetween(r.heldUntil, clockToday()) <= 0) continue;
    exceptions.push(
      withStamps({
        id: `ex:client:rev:${r.id}`,
        projectId: r.projectId,
        title: `${projectName(r.projectId)}: ${r.id} is past its held price of ${formatShortDate(r.heldUntil)}.`,
        sentence: `${r.item}, +${inr(r.amount)}.`,
        margin: "Overdue",
        overdue: true,
        days: daysSince(r.heldUntil),
        href: projectLink(r.projectId),
      }),
    );
  }
  for (const note of seedRecords().registerNotes) {
    if (of("schedule.proposed").some((e) => e.projectId === note.projectId && e.n === note.n)) continue;
    const days = daysSince(note.on);
    if (days <= CLIENT_WAIT_DAYS) continue;
    exceptions.push(
      withStamps({
        id: `ex:split:${note.projectId}:${note.n}`,
        projectId: note.projectId,
        title: `${projectName(note.projectId)}: a split of instalment ${note.n} has waited ${dayCount(days)} for the Project Head.`,
        sentence: note.text,
        margin: ageWords(days),
        days,
        href: PROJECT_HREF.stages(note.projectId),
      }),
    );
  }

  const turnsCache = new Map<PersonId, TurnItem[]>();

  // ---- Drawings: each project's register from its type's list, uploads and receipts in the
  // app, engineers' flags and the gate that holds site work until its drawings are received ----
  const drawingsApi = deriveDrawings({ events, projects: projectViews, people });

  // ---- The redesigned portal: payments, timeline, design stages, chat and site tasks ----
  const portal = derivePortal({
    events,
    projects: projectViews,
    requests,
    receipts,
    people,
    catalogue: catalogueAll,
    posts,
    changes: projection.changes,
    plans: planViews,
    drawings: drawingsApi,
  });
  // Reads and posts compare in the order they were recorded (record-order.ts): stamps are to the
  // minute, so a reply in the minute she opened the chat is still unread.
  const chatOrder = recordOrder(events);
  const lastRead = (id: ProjectId, side: "client" | "team") =>
    [
      ...seedThreadReadsFor(id).map((r) => ({ by: r.by, at: orderKey(r.at, 0) })),
      ...events.filter((e) => e.kind === "thread.read" && e.projectId === id).map((e) => ({ by: e.by, at: chatOrder(`p-${e.id}`, e.at) })),
    ]
      .filter((r) => (side === "client") === (people.find((x) => x.id === r.by)?.role === "client"))
      .reduce((latest, r) => (r.at > latest ? r.at : latest), "");

  // ---- The Project Manager's module: the stage board, clocks, stage materials, weekly photos and scores ----
  // Client changes and stop, hold or pause orders hold a stage; its due date moves by the client's days.
  const siteApi = deriveSite({
    events,
    projects: projectViews,
    people,
    payments: (id) => portal.payments.get(id) ?? [],
    requests,
    catalogue,
    holds: (id, n) => ({ changes: changeHoldsOf(changeRecords, id, n), orders: ordersInForce(instructionRecs, id, n), orderSpans: orderSpansOf(instructionRecs, id, n) }),
  });

  // ---- Client changes on site and instructions to site ----
  const clientPersonOf = (id: ProjectId, by: PersonId) => {
    const who = people.find((x) => x.id === by);
    const name = who?.name ?? projectOf(id)?.clients[0] ?? "The client";
    return { name, first: who?.first ?? name.split(/\s+/)[0] ?? name };
  };
  const isHouseClient = (id: ProjectId, by: PersonId) => {
    const p = projectOf(id);
    return !!p && isClientOfHouse(p, people.find((x) => x.id === by));
  };
  const siteChangesApi = deriveSiteChanges({
    events,
    records: changeRecords,
    projects: projectViews,
    people,
    stageOf: siteApi.stageOf,
    isClientOf: isHouseClient,
    projectManagerOf: drawingsApi.projectManagerOf,
  });
  const instructionsApi = deriveInstructions({
    events,
    records: instructionRecs,
    holdStates,
    changes: changeRecords,
    projects: projectViews,
    people,
    catalogue,
    projectManagerOf: drawingsApi.projectManagerOf,
    clientName: clientPersonOf,
    stageOpen: (projectId, n) => siteApi.stageOf(projectId, n)?.state === "open",
  });
  // ---- After stage 10: the final inspection and the handover ----
  const closeOutApi = deriveCloseOut({
    events,
    projects: projectViews,
    people,
    stageBoard: siteApi.stageBoard,
    payments: (id) => portal.payments.get(id) ?? [],
    projectManagerOf: drawingsApi.projectManagerOf,
  });
  const allMaterials = buildMaterialsList({ catalogue, stageMaterialsFor: (category, n) => stageMaterialsOfType(category, n, events) });
  // The site updates feed: uploads, and the site team's own photo posts (never a text post).
  const siteRole = (id: PersonId) => people.find((x) => x.id === id)?.role === "site";
  // The thread's one-line notes of the weekly uploads (projection.ts weekPost): the feed shows the uploads themselves.
  const weekPostIds = new Set([...seedRecords().progress.map((e) => `p-${e.id}`), ...of("progress.posted").map((e) => `p-${e.id}`)]);
  const siteFeed = (id: ProjectId): SiteFeedItem[] => {
    const weeks: SiteFeedItem[] = siteApi.weeklyProgress(id).entries.map((e) => ({
      id: e.id,
      kind: "week",
      projectId: id,
      at: e.at,
      by: e.by,
      byName: e.byName,
      caption: e.remarks,
      stage: e.stage,
      images: e.images,
      photos: e.photos,
      videos: e.videos,
    }));
    const photoPosts: SiteFeedItem[] = posts
      .filter((x) => x.projectId === id && x.kind === "post" && siteRole(x.by) && (x.photos.length > 0 || (x.images?.length ?? 0) > 0) && !weekPostIds.has(x.id))
      .map((x) => ({
        id: x.id,
        kind: "post",
        projectId: id,
        at: x.at,
        by: x.by,
        byName: nameOf(x.by),
        caption: x.text,
        stage: null,
        images: x.images ?? [],
        photos: x.photos,
        videos: [],
      }));
    return [...weeks, ...photoPosts].sort((a, b) => b.at.localeCompare(a.at));
  };
  // The client chat (D9): the site's and finance's own posts are not in it (system notes stay).
  const outOfClientChat = (by: PersonId) => {
    const role = people.find((x) => x.id === by)?.role;
    return role === "site" || role === "finance";
  };
  const clientChat = (id: ProjectId) => (portal.chats.get(id) ?? []).filter((x) => x.kind !== "post" || !outOfClientChat(x.by));

  // ---- Sign-ins: the day each person first signed in ----
  // A sign-in made here from an invite is stamped when the password is set (state.signedIn). The
  // sample's own client sign-ins began before the record: their day is the project's
  // clientSignedInOn (that project's, when one is named, else her first: firstSignIn). A client
  // with no sign-in of her own (Arjun, a co-owner with no account) has none.
  const signedInOn = (personId: PersonId, projectId?: ProjectId): string | undefined => {
    const who = personOf(personId);
    const house = projectId ? projectOf(projectId) : undefined;
    if (house?.clientSignedInOn && who?.role === "client" && SAMPLE_SIGN_INS.has(personId) && isClientOfHouse(house, who)) return house.clientSignedInOn;
    return firstSignIn(personId);
  };

  // ---- Sign-ins (Poetry, 19 Dec: logins tracked) ----
  // Every sign-in and sign-out kept in this tab's record (signed-in, signed-out), after the
  // sample's own (seedSignIns). Per tab only: the server keeps no record of them.
  const sessionCache = new Map<PersonId, SignInSession[]>();
  const signInsOf = (personId: PersonId): SignInSession[] => {
    const known = sessionCache.get(personId);
    if (known) return known;
    // The sample's own, oldest first, none later than this minute (today's morning sign-in has not
    // happened yet at seven); then this tab's, in the order recorded (always after the sample's).
    const now = `${clockToday()}T${clockTime()}`;
    const marks = [
      ...seedRecords()
        .signIns.filter((s) => s.by === personId && s.at <= now)
        .map((s) => ({ kind: s.kind, at: s.at, account: s.account }))
        .sort((a, b) => a.at.localeCompare(b.at)),
      ...events.flatMap((e) => ((e.kind === "signed-in" || e.kind === "signed-out") && e.by === personId ? [{ kind: e.kind, at: e.at, account: e.account }] : [])),
    ];
    const sessions: SignInSession[] = [];
    for (const m of marks) {
      if (m.kind === "signed-in") sessions.push({ at: m.at, account: m.account });
      else {
        const open = sessions.at(-1);
        if (open && !open.out) open.out = m.at;
      }
    }
    const newestFirst = sessions.reverse();
    sessionCache.set(personId, newestFirst);
    return newestFirst;
  };
  const lastSignIn = (personId: PersonId): string | undefined => signInsOf(personId)[0]?.at;
  const signedInToday = (personId: PersonId): boolean => datePart(lastSignIn(personId) ?? "") === clockToday();
  const activePerson = (id: PersonId) => !!personOf(id)?.active;
  const managesSiteOf = (personId: PersonId, projectId: ProjectId): boolean => managesSite(personId, projectOf(projectId), activePerson);
  /**
   * Who sees when a site engineer signed in (Poetry, 19 Dec): the admin, and the Project Manager
   * of a house the engineer is on (that house when one is named). Never another engineer.
   */
  const seesSignIns = (viewer: PersonId, personId: PersonId, projectId?: ProjectId): boolean => {
    const me = personOf(viewer);
    if (!me || !me.active) return false;
    if (me.role === "admin") return true;
    if (me.role !== "site" || !isProjectManager(viewer) || !isSiteEngineer(personOf(personId))) return false;
    const houses = projectId ? projectViews.filter((p) => p.id === projectId) : projectViews;
    return houses.some((p) => p.team.engineers.includes(personId) && managesSite(viewer, p, activePerson));
  };
  /** Whether `viewer` may chase a request now (Assumption 8): its raiser or the house's Project Manager, while the time rule allows. */
  const mayEscalate = (no: string, viewer: PersonId): boolean => {
    const r = requests.find((x) => x.no === no);
    if (!r || !r.escalateReady || !activePerson(viewer)) return false;
    return r.by === viewer || r.manager === viewer;
  };

  /** Whether `person` books crews for a house: the procurement lead, or on its procurement team (active). */
  const booksCrewsFor = (projectId: ProjectId, person: PersonId): boolean => {
    const me = personOf(person);
    if (!me?.active || me.role !== "finance") return false;
    return isProcurementLead(person) || !!seedOf(projectId)?.team.procurement.includes(person);
  };
  /** Whether `person` buys for a house: the same, less anyone who keeps the accounts (they raise no orders). */
  const buysFor = (projectId: ProjectId, person: PersonId): boolean => {
    const me = personOf(person);
    return booksCrewsFor(projectId, person) && !!me && !isAccounts(me);
  };
  const clearedOnOf = (projectId: ProjectId, n: number): string | null =>
    planViews.get(projectId)?.stages.find((s) => s.milestone === n)?.clearedOn ?? null;
  /** The green signal's rule (Assumption 19): procurement, instalment n in full, the stage not complete and not cleared yet, n from 1 to 10. */
  const greenSignalProblem = (projectId: ProjectId, n: number, by: PersonId): GreenSignalProblem | null => {
    if (!buysFor(projectId, by)) return "not-procurement";
    const stage = planViews.get(projectId)?.stages.find((s) => s.milestone === n);
    if (!Number.isInteger(n) || n < 1 || n > 10 || !stage) return "no-stage";
    if (stage.state === "done") return "complete";
    if (stage.clearedOn || stage.openedBefore) return "given";
    const pay = portal.payments.get(projectId)?.find((x) => x.n === n);
    if (!pay || pay.state !== "paid") return "not-paid";
    return null;
  };

  // ---- Invites: one link a person, the newest kept; signed in once the tab records a sign-in ----
  const invites: InviteView[] = [];
  events.forEach((e, at) => {
    if (e.kind !== "invite.created") return;
    const who = personOf(e.personId);
    if (!who) return;
    // Sent again: a resend recorded after this invite, by the record's order (two stamps in one
    // minute, or a tab open past midnight, would not tell which came first).
    const resent = events
      .slice(at + 1)
      .filter((x): x is Ev<"invite.resent"> => x.kind === "invite.resent" && (x.personId === e.personId || x.token === e.token))
      .pop();
    invites.push({
      token: e.token,
      personId: e.personId,
      name: who.name,
      first: who.first,
      role: who.role,
      signInId: e.signInId,
      phone: who.phone,
      email: who.email,
      projectId: e.projectId,
      projectName: e.projectId ? projectOf(e.projectId)?.name : undefined,
      link: `/invite/${e.token}`,
      createdAt: e.at,
      createdBy: e.by,
      resentAt: resent?.at,
      signedInAt: signedInOn(e.personId),
    });
  });

  const hierarchy = deriveHierarchy(people, projectViews);
  const onboarding = deriveOnboarding({ events, people, projects: projectViews, invites, assignedProjects: hierarchy.assignedProjects });
  const core: FirmCore = {
    dataset: state.dataset ?? activeDataset(),
    today: clockToday(),
    postHolders,
    performance: seedRecords().performance,
    courses: seedRecords().courses,
    appraisalPeriod: seedRecords().appraisalPeriod.from
      ? seedRecords().appraisalPeriod
      : { from: `${addMonthsIso(clockToday(), -6).slice(0, 8)}01`, to: clockToday(), label: "Last 6 months" },
    siteTaskSeeds: seedRecords().siteTasks,
    stageMaterialsFor: (category, n) => stageMaterialsOfType(category, n, events),
    setupChecked: [
      ...new Set([
        ...of("setup.checked").map((e) => e.key),
        ...events.flatMap((e): string[] =>
          e.kind === "template.changed" || e.kind === "drawing-template.added" || e.kind === "drawing-template.edited"
            ? ["types"]
            : e.kind.startsWith("spec.")
              ? ["specs"]
              : e.kind === "stage-materials.set"
                ? ["materials"]
                : e.kind === "fee-rule.set"
                  ? ["fees"]
                  : e.kind === "rack-rate.set"
                    ? ["rack"]
                    : e.kind === "vendor.added" || e.kind === "catalogue.changed"
                      ? ["vendors"]
                      : e.kind === "posts.set"
                        ? ["people"]
                        : [],
        ),
      ]),
    ],
    invites,
    inviteFor: (token) => invites.find((i) => i.token === token),
    inviteOf: (personId) => invites.filter((i) => i.personId === personId).pop(),
    signedInOn,
    signInsOf,
    lastSignIn,
    signedInToday,
    seesSignIns,
    managesSite: managesSiteOf,
    mayEscalate,
    buysFor,
    booksCrewsFor,
    clearedOn: clearedOnOf,
    greenSignalProblem,
    draftOfProject: (projectId) => drafts.find((d) => (d.projectId ?? projectOfDraft(d.id)) === projectId),
    people,
    projects: projectViews,
    requests,
    pos,
    letters,
    bills,
    revisions,
    tasks,
    time,
    credits,
    creditRequests,
    additions,
    posts,
    log,
    drafts,
    vendors,
    catalogue,
    catalogueAll,
    templates: liveTemplates,
    turns: (person, scope) => {
      if (!turnsCache.has(person)) turnsCache.set(person, order(buildTurns(person)));
      return (turnsCache.get(person) ?? []).filter((item) => inScope(item, scope));
    },
    exceptions,
    receipts,
    designs: designViews,
    scheduleChanges,
    cottage: {
      estimate: cottagePricing?.state === "approved" ? "approved" : "waiting",
      schedule: cottagePricing?.scheduleState === "approved" ? "approved" : "waiting",
      approvedAt: cottagePricing?.approvedAt,
    },
    // Numbers given out today carry today's year (demand letters the financial year): lib/doc-numbers.ts.
    nextRequestNo: nextUnder(yearPrefix("MR", clockToday()), requests.map((r) => r.no), 4),
    nextPoNo: nextUnder(yearPrefix("PO", clockToday()), pos.map((po) => po.no), 4),
    nextLetterNo: nextUnder(`PD/DL/${financialYear(clockToday())}/`, letters.map((l) => l.letterNo), 4),
    nextRevisionNo: nextUnder(yearPrefix("CR", clockToday()), revisions.map((r) => r.id), 3),
    stampsFor,
    hoursThisWeek: (person) =>
      // Monday to the Sunday that ends the week: hours logged on a Sunday count too.
      sum(time.filter((t) => t.person === person && t.date >= thisWeek().from && t.date <= thisWeek().end).map((t) => t.hours)),
    person: personOf,
    project: projectOf,
    payments: (id) => portal.payments.get(id) ?? [],
    paymentStages: [...portal.payments.values()].flat(),
    timeline: (id) => portal.timelines.get(id) ?? null,
    designStages: (id) => portal.designStages.get(id) ?? [],
    chat: clientChat,
    unread: (id, side) => {
      const since = lastRead(id, side);
      return clientChat(id).filter((p) => p.side !== "system" && p.side !== side && chatOrder(p.id, p.at) > since).length;
    },
    siteStage: (id) => portal.sites.get(id) ?? null,
    siteFeed,
    projectSheet: (id) => {
      const p = projectOf(id);
      return p ? projectSheetOf(p, pricing.api.projectSpec(id)) : null;
    },
    materialsList: allMaterials,
    stageOrderOptions: (id, n) => {
      const own = siteApi.stageMaterials(id)?.stage === n ? (siteApi.stageMaterials(id)?.lines ?? []) : stageMaterialsOfType(projectOf(id)?.category ?? "city-villa", n, events);
      return stageOptions(allMaterials, own);
    },
    workOrders: portal.workOrders,
    nextWorkOrderNo: portal.nextWorkOrderNo,
    workflow: WORKFLOW_TEMPLATE,
    plan: (id) => planViews.get(id) ?? null,
    planTasksFor: (person) => {
      const order = { "in-progress": 0, "not-started": 1, locked: 2, done: 3 } as const;
      return [...planViews.values()]
        // The register's drawings stand for the design track's drawing tasks (drawingTasksFor).
        .flatMap((plan) => plan.tasks.filter((t) => t.assignee === person && !REGISTER_PLAN_TASKS.has(t.templateId)))
        .sort((a, b) => order[a.state] - order[b.state] || a.plannedStart.localeCompare(b.plannedStart));
    },
    ...pricing.api,
    ...rates,
    ...drawingsApi,
    ...siteApi,
    ...siteChangesApi,
    ...instructionsApi,
    ...closeOutApi,
    ...hierarchy,
    ...onboarding,
  };
  // The Projects page's cards read the finished firm (they count each person's Today rows), so
  // they are worked out on demand, from the firm itself; so are the inboxes and the role screens.
  const firm: Firm = { ...core, ...deriveDesk(core, events), ...deriveHome(() => firm), ...deriveInboxes(() => firm, events), ...deriveRoleScreens(() => firm) };
  return firm;
}

function seedThreadReadsFor(id: ProjectId): { by: PersonId; at: string }[] {
  return seedRecords().threadReads.filter((r) => r.projectId === id).map((r) => ({ by: r.by, at: r.at }));
}

/** The draft ids BD can open, for static params. "new-3" is Kavya's draft for Ritu Bhandari. */
export const DRAFT_IDS: DraftId[] = ["kulkarni", "new-3"];

/** The sample's own drafts: they keep the posts rule for step 4 and show no "From the ..." hints. */
export const SEED_DRAFT_IDS: ReadonlySet<DraftId> = new Set(DRAFT_IDS);

/** The project a draft opens into: only Kulkarni Eco Home has one waiting. */
export function projectOfDraft(id: DraftId): ProjectId | null {
  return id === "kulkarni" ? "kulkarni" : null;
}

/**
 * Who a role's screens show when the person signed in does not hold that role (demo-store
 * staffViewerOf): the holder of the role's post (the Business Head, the Head Architect, a Project
 * Manager, the procurement lead, the admin), else the role's first active person, else "".
 */
export function defaultViewer(role: StaffRole, people: Person[] = seedRecords().people): PersonId {
  const post: Record<StaffRole, PostId> = { bd: "businessHead", architect: "headArchitect", site: "projectManager", finance: "procurementLead", admin: "admin" };
  return postHolderId(post[role]) ?? people.find((p) => p.role === role && p.active)?.id ?? "";
}
