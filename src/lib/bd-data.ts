/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { projects, type DraftId, type PersonId, type ProjectId } from "./firm-data";
import type { WorkflowStageId } from "./workflow-template";

// Business development and architect refinement: the seed and the event shapes for
// prospects (the enquiry form and the sales levels), client requests for architect time and
// the fee that follows, client feedback (NPS), architect invitations and project pictures.
// Fictional: every name, phone, email and amount is made up. Nothing here reads a clock.

// ---- Prospects: Poetry's Client Enquiry Form ----

export type ServiceKind = "design" | "turnkey";
export type AssetClass = "villa" | "farmhouse" | "commercial" | "resort";
export type Facing = "E" | "W" | "N" | "S";
export type ProductPreference = "conventional" | "eco";
/** How the enquiry reached Poetry: typed in at the office, sent from the online form, or by phone. */
export type EnquiryCapture = "office" | "online" | "phone";
/**
 * Where a lead came from: Meta's lead forms (Facebook, Instagram), the website's form, a
 * referral, a walk-in at the office, or a phone call. Labels: LEAD_SOURCE_WORDS (prospects.ts).
 */
export type LeadSource = "facebook" | "instagram" | "website" | "referral" | "walk-in" | "phone";
/** How a lead was contacted: a call, a message (WhatsApp, email) or a meeting. */
export type LeadContactHow = "call" | "message" | "visit";
/** The lines of the firm a project is handed down in: each has a head and the people under him. */
export type DelegationLine = "bd" | "architect" | "site" | "finance";
/** 0 qualified lead, 1 wants to meet, 2 engaged again, 3 terms under discussion. */
export type ProspectLevel = 0 | 1 | 2 | 3;

/** Every field of the paper Client Enquiry Form, plus family size, an optional DOB and the plot no. */
export type Enquiry = {
  /** Plot owner's name. */
  owner: string;
  /** Layout / community name, in full: "Hesaraghatta Green Farms". */
  layoutName: string;
  /** Plot locality: "Hesaraghatta". */
  locality: string;
  service: ServiceKind;
  assetClass: AssetClass;
  occupation: string;
  /** As written: "40 x 60 ft". */
  plotDimensions: string;
  /** Square feet. */
  plotArea: number;
  /** "" when not given yet: the short enquiry form leaves the plot for later (step 1, D9). */
  facing: Facing | "";
  /** Construction start date: "YYYY-MM-DD" (the first of the month when only a month is known), or "". */
  startBy: string;
  email: string;
  phone: string;
  /** No. of bedrooms required (the desired BHK). */
  bedrooms: number;
  carParks: number;
  product: ProductPreference;
  /** INR. */
  budget: number;
  referredBy: string;
  /** Date of enquiry, "YYYY-MM-DD". */
  enquiredOn: string;
  /** Added in the meeting: people who will live in the house. */
  familySize: number;
  /** Optional; not used for matching yet. */
  dob?: string;
  /** Not on the paper form; needed for the project code once they sign up. */
  plotNo?: string;
  /** Short layout code for the project code ("HGF"); the initials of `layoutName` when not given. */
  layoutCode?: string;
  capture: EnquiryCapture;
  /**
   * Where the lead came from. Enquiries entered before 7 Dec have none: read it with
   * leadSourceOf() (prospects.ts), which works it out from `referredBy` and `capture`.
   */
  source?: LeadSource;
};

type ProspectSeed = {
  id: string;
  enquiry: Enquiry;
  /** The BD person who holds the lead (the form's "Advisor"). */
  advisor: PersonId;
  registeredAt: string;
  /** Level moves after registering (level 0), oldest first. */
  levels: { level: ProspectLevel; at: string; note?: string }[];
  dropped?: { at: string; reason: string };
  converted?: { at: string; draftId: DraftId; projectId?: ProjectId; signUp: { amount: number; on: string; reference: string } };
  /** A new lead the Business Head gave to its advisor (it came in to him first). */
  assigned?: { at: string; by: PersonId; from: PersonId };
};

const BASE: Pick<Enquiry, "capture" | "referredBy"> = { capture: "office", referredBy: "" };

export const seedProspects: ProspectSeed[] = [
  {
    id: "pr-01",
    advisor: "rohan",
    registeredAt: "2026-08-18T11:20",
    enquiry: {
      ...BASE,
      owner: "Aditi Kulkarni",
      layoutName: "Hesaraghatta Green Farms",
      layoutCode: "HGF",
      plotNo: "23",
      locality: "Hesaraghatta",
      service: "turnkey",
      assetClass: "villa",
      occupation: "Agronomist",
      plotDimensions: "60 x 80 ft",
      plotArea: 4800,
      facing: "E",
      startBy: "2027-01-01",
      email: "aditi.kulkarni@example.com",
      phone: "+91 98450 07788",
      bedrooms: 4,
      carParks: 2,
      product: "eco",
      budget: 7500000,
      referredBy: "Neil Fernandes",
      enquiredOn: "2026-08-18",
      familySize: 5,
    },
    levels: [
      { level: 1, at: "2026-08-25T16:00" },
      { level: 2, at: "2026-09-12T10:30", note: "Asked for a site visit at Hesaraghatta." },
      { level: 3, at: "2026-10-06T15:00", note: "Agreement draft shared." },
    ],
    converted: {
      at: "2026-11-08T16:00",
      draftId: "kulkarni",
      projectId: "kulkarni",
      signUp: { amount: 396480, on: "2026-11-08", reference: "UTR ...7781" },
    },
  },
  {
    id: "pr-02",
    advisor: "rohan",
    registeredAt: "2026-09-02T12:10",
    enquiry: {
      ...BASE,
      owner: "Karthik Shenoy",
      layoutName: "Whitefield Palms",
      locality: "Whitefield",
      service: "turnkey",
      assetClass: "villa",
      occupation: "Software architect",
      plotDimensions: "40 x 60 ft",
      plotArea: 2400,
      facing: "N",
      startBy: "2027-02-01",
      email: "karthik.shenoy@example.com",
      phone: "+91 99000 21345",
      bedrooms: 4,
      carParks: 2,
      product: "conventional",
      budget: 12000000,
      enquiredOn: "2026-09-02",
      familySize: 4,
    },
    levels: [
      { level: 1, at: "2026-09-05T18:00" },
      { level: 2, at: "2026-09-20T11:00", note: "Site visit with his father." },
      { level: 3, at: "2026-10-28T17:30", note: "Discussing the payment split." },
    ],
  },
  {
    id: "pr-03",
    advisor: "kavya",
    registeredAt: "2026-10-01T15:40",
    enquiry: {
      ...BASE,
      capture: "online",
      owner: "Farah Siddiqui",
      layoutName: "Yelahanka Vista",
      locality: "Yelahanka",
      service: "design",
      assetClass: "villa",
      occupation: "Paediatrician",
      plotDimensions: "30 x 50 ft",
      plotArea: 1500,
      facing: "W",
      startBy: "2027-04-01",
      email: "farah.siddiqui@example.com",
      phone: "+91 97400 55210",
      bedrooms: 3,
      carParks: 1,
      product: "eco",
      budget: 6500000,
      enquiredOn: "2026-10-01",
      familySize: 3,
    },
    levels: [
      { level: 1, at: "2026-10-04T12:00" },
      { level: 2, at: "2026-10-15T17:00", note: "Wants to see a finished eco home." },
    ],
  },
  {
    id: "pr-04",
    advisor: "rohan",
    registeredAt: "2026-10-20T10:15",
    enquiry: {
      ...BASE,
      capture: "phone",
      owner: "Venkatesh Rao",
      layoutName: "Devanahalli Orchards",
      locality: "Devanahalli",
      service: "turnkey",
      assetClass: "farmhouse",
      occupation: "Exporter",
      plotDimensions: "100 x 120 ft",
      plotArea: 12000,
      facing: "E",
      startBy: "2027-01-01",
      email: "venkatesh.rao@example.com",
      phone: "+91 98861 30442",
      bedrooms: 3,
      carParks: 3,
      product: "eco",
      budget: 9000000,
      referredBy: "Neil Fernandes",
      enquiredOn: "2026-10-20",
      familySize: 6,
    },
    levels: [{ level: 1, at: "2026-10-24T11:00" }],
  },
  {
    id: "pr-06",
    advisor: "kavya",
    registeredAt: "2026-11-10T12:30",
    enquiry: {
      ...BASE,
      capture: "phone",
      owner: "Rahul Hegde",
      layoutName: "Hennur Gardens",
      locality: "Hennur",
      service: "design",
      assetClass: "villa",
      occupation: "Restaurateur",
      plotDimensions: "30 x 40 ft",
      plotArea: 1200,
      facing: "S",
      startBy: "",
      email: "rahul.hegde@example.com",
      phone: "+91 90080 64431",
      bedrooms: 3,
      carParks: 1,
      product: "conventional",
      budget: 5000000,
      enquiredOn: "2026-11-10",
      familySize: 4,
    },
    levels: [],
  },
  {
    // Kavya's: signed up on 9 Nov; her draft (new-3) waits for Rohan to approve the rate.
    id: "pr-12",
    advisor: "kavya",
    registeredAt: "2026-09-08T12:30",
    enquiry: {
      ...BASE,
      owner: "Ritu Bhandari",
      layoutName: "Jakkur Lake View",
      layoutCode: "JLV",
      plotNo: "14",
      locality: "Jakkur",
      service: "turnkey",
      assetClass: "villa",
      occupation: "Bank manager",
      plotDimensions: "40 x 60 ft",
      plotArea: 2400,
      facing: "E",
      startBy: "2027-01-01",
      email: "ritu.bhandari@example.com",
      phone: "+91 99860 41207",
      bedrooms: 4,
      carParks: 2,
      product: "conventional",
      budget: 7000000,
      enquiredOn: "2026-09-08",
      familySize: 4,
    },
    levels: [
      { level: 1, at: "2026-09-12T11:00" },
      { level: 2, at: "2026-09-26T16:30", note: "Site visit at Jakkur." },
      { level: 3, at: "2026-10-20T12:00", note: "Comparing our rate with one other builder." },
    ],
    converted: {
      at: "2026-11-09T15:00",
      draftId: "new-3",
      signUp: { amount: 375830, on: "2026-11-09", reference: "UTR ...4120" },
    },
  },
  // New leads from Meta's lead forms in the last two days: nobody has called them yet. They
  // come in to the Business Head, who keeps one or gives it to an executive.
  {
    id: "pr-14",
    advisor: "rohan",
    registeredAt: "2026-11-11T08:05",
    enquiry: {
      ...BASE,
      capture: "online",
      source: "instagram",
      owner: "Tanvi Shetty",
      layoutName: "Devanahalli Aero Greens",
      locality: "Devanahalli",
      service: "turnkey",
      assetClass: "villa",
      occupation: "Interior stylist",
      plotDimensions: "40 x 60 ft",
      plotArea: 2400,
      facing: "N",
      startBy: "2027-06-01",
      email: "tanvi.shetty@example.com",
      phone: "+91 97410 62289",
      bedrooms: 4,
      carParks: 2,
      product: "eco",
      budget: 9000000,
      enquiredOn: "2026-11-11",
      familySize: 3,
    },
    levels: [],
  },
  {
    // Came in to Rohan, who gave it to Kavya the same afternoon.
    id: "pr-15",
    advisor: "kavya",
    registeredAt: "2026-11-10T13:26",
    assigned: { at: "2026-11-10T15:02", by: "rohan", from: "rohan" },
    enquiry: {
      ...BASE,
      capture: "online",
      source: "facebook",
      owner: "Mohammed Faisal",
      layoutName: "HBR Layout 2nd Block",
      locality: "HBR Layout",
      service: "design",
      assetClass: "villa",
      occupation: "Pharmacist",
      plotDimensions: "30 x 50 ft",
      plotArea: 1500,
      facing: "W",
      startBy: "2027-03-01",
      email: "mohammed.faisal@example.com",
      phone: "+91 90360 17742",
      bedrooms: 3,
      carParks: 1,
      product: "conventional",
      budget: 4500000,
      enquiredOn: "2026-11-10",
      familySize: 5,
    },
    levels: [],
  },
  {
    // Older than twelve months: it no longer holds the phone or email.
    id: "pr-11",
    advisor: "rohan",
    registeredAt: "2025-08-14T11:00",
    enquiry: {
      ...BASE,
      owner: "Suresh Babu",
      layoutName: "Jigani Heights",
      locality: "Jigani",
      service: "turnkey",
      assetClass: "villa",
      occupation: "Banker",
      plotDimensions: "30 x 40 ft",
      plotArea: 1200,
      facing: "E",
      startBy: "2025-12-01",
      email: "suresh.babu@example.com",
      phone: "+91 98440 13579",
      bedrooms: 2,
      carParks: 1,
      product: "conventional",
      budget: 4000000,
      enquiredOn: "2025-08-14",
      familySize: 3,
    },
    levels: [],
    dropped: { at: "2025-09-20T10:00", reason: "Postponed the build." },
  },
];

/**
 * The BD person who holds each client before the demo: the "Advisor" on their enquiry, who stays
 * their contact after sign-up. It is the seed's point of contact (`team.poc` in firm-data.ts), so
 * there is one BD person per client; live screens use `firm.advisorOf`, which reads the live team.
 */
export const projectAdvisors = Object.fromEntries(projects.map((p) => [p.id, p.team.poc])) as Record<ProjectId, PersonId>;

/** The first client's phone on each project, for the duplicate check. */
export const projectPhones: Record<ProjectId, string> = {
  iyer: "+91 98450 02211",
  "iyer-cottage": "+91 98450 02211",
  bhat: "+91 98450 33456",
  fernandes: "+91 98450 44567",
  sharma: "+91 98450 55678",
  kulkarni: "+91 98450 07788",
};

/** A lead or customer holds its phone and email for this many months. */
export const DUPLICATE_MONTHS = 12;
/** A prospect with no level change for this many days needs a follow-up. */
export const PROSPECT_IDLE_DAYS = 14;

// ---- Architect fees and client requests ----
// Only clients raise requests (more advisory hours, a change), each inside a stage. A few seeds
// below were logged by business development for clients before the portal (`askedBy`).

/** Set by the admin. Hours bought and design changes are charged at the hourly rate, plus GST. */
export type FeeRule = {
  /** INR an hour, before GST. */
  ratePerHour: number;
  gstRate: number;
  /** A design change is charged at least this many hours. */
  minChangeHours: number;
};

export const SEED_FEE_RULE: FeeRule = { ratePerHour: 3500, gstRate: 0.18, minChangeHours: 2 };

export type ClientRequestType = "hours" | "design-change";

export type ClientRequestBody = {
  id: string;
  projectId: ProjectId;
  type: ClientRequestType;
  /**
   * The stage it was raised inside (a workflow stage: the Stages tab's rows and the client's
   * own stage list). Older requests have none: the stage in hand on the day it was raised is
   * read instead (see stage-requests.ts).
   */
  stage?: WorkflowStageId;
  /** Hours asked for (type hours). */
  hours?: number;
  /** "4 more advisory hours", "Skylight over the staircase". */
  title: string;
  note?: string;
  /** The client who asked, when someone logged it for them before the portal: "Kavitha Bhat". */
  askedBy?: string;
};

/** The fee worked out when the Project Head approves: hours x rate, plus GST. */
export type FeeQuote = { hours: number; rate: number; amount: number; gst: number; total: number };

// ---- Client feedback (NPS) ----

/** The NPS question, asked of the client after each milestone and at handover. */
export const NPS_QUESTION = "How likely are you to recommend Poetry Designs to a friend?";
/** `milestone` in an answer: 0 design approved, 1 to 10 construction milestones, 11 handover. */
export const NPS_DESIGN = 0;
export const NPS_HANDOVER = 11;

// ---- Events ----

export type DeskEventBody =
  // Prospects (BD; a held lead is reassigned by the admin alone, a new one nobody has called by the Business Head too)
  | { kind: "prospect.registered"; prospect: { id: string; enquiry: Enquiry; advisor: PersonId } }
  | { kind: "prospect.edited"; prospectId: string; patch: Partial<Enquiry> }
  | { kind: "prospect.level-set"; prospectId: string; level: ProspectLevel; note?: string }
  | { kind: "prospect.dropped"; prospectId: string; reason: string }
  | { kind: "prospect.reassigned"; prospectId: string; from: PersonId; to: PersonId; reason: string }
  // A dropped lead back in discussion (its advisor, or the admin); a reassignment reopens it too.
  | { kind: "prospect.reopened"; prospectId: string; note?: string }
  // A contact with the lead (a call, a message, a meeting). The first one ends its time as a new
  // lead; any one restarts the quiet days before a follow-up falls due.
  | { kind: "prospect.contacted"; prospectId: string; how?: LeadContactHow; note?: string }
  | {
      kind: "prospect.converted";
      prospectId: string;
      draftId: DraftId;
      signUp: { amount: number; on: string; reference: string };
    }
  // Client requests for architect time, routed to the Project Head
  | { kind: "client-request.raised"; request: ClientRequestBody }
  | { kind: "client-request.approved"; projectId: ProjectId; requestId: string; fee: FeeQuote; note?: string }
  | { kind: "client-request.declined"; projectId: ProjectId; requestId: string; reason: string }
  | { kind: "client-request.escalated"; projectId: ProjectId; requestId: string; to: PersonId; reason: string }
  | { kind: "client-request.settled"; projectId: ProjectId; requestId: string; note: string; waived: boolean }
  // The fee that follows an approval
  | { kind: "fee.approved"; projectId: ProjectId; requestId: string }
  | { kind: "fee.declined"; projectId: ProjectId; requestId: string; reason?: string }
  | { kind: "fee.billed"; projectId: ProjectId; requestId: string; invoiceNo: string }
  | { kind: "fee.received"; projectId: ProjectId; requestId: string; reference: string; on: string }
  | { kind: "fee-rule.set"; ratePerHour: number; minChangeHours: number; reason?: string }
  // Client feedback
  | { kind: "nps.answered"; projectId: ProjectId; score: number; comment?: string; milestone: number }
  // Architects on a project
  | { kind: "project.architect-invited"; projectId: ProjectId; personId: PersonId; note?: string }
  | { kind: "project.architect-assigned"; projectId: ProjectId; personId: PersonId }
  | { kind: "project.architect-removed"; projectId: ProjectId; personId: PersonId; reason?: string }
  // A project handed down a line (7 Dec): its head (or the admin) says who of that line is on it.
  // `people` is the line's whole list on the project afterwards and `was` the list before:
  // business development the one client contact, architects the architects under the Project
  // Head (`head`, when the Head Architect names one), the site its engineers, finance its
  // procurement people.
  | {
      kind: "project.delegated";
      projectId: ProjectId;
      line: DelegationLine;
      people: PersonId[];
      was: PersonId[];
      head?: PersonId;
      headWas?: PersonId;
    }
  // Project pictures. A null dataUrl goes back to the drawing.
  | { kind: "project.thumbnail-set"; projectId: ProjectId; dataUrl: string | null };

export type DeskEventKind = DeskEventBody["kind"];

/** A seed fact in event form: the same derivation reads it and the tab's events. */
export type SeedDeskEvent = DeskEventBody & { id: string; at: string; by: PersonId };

/** Client requests, fees, feedback and invitations before the demo (the old "hours asked" included). */
export const seedDeskEvents: SeedDeskEvent[] = [
  // Meera: a skylight over the staircase, raised inside Milestone 5 (the first floor roof slab it sits in).
  {
    id: "s-req-2",
    at: "2026-11-09T21:10",
    by: "meera",
    kind: "client-request.raised",
    request: { id: "req-iyer-1", projectId: "iyer", stage: "m5", type: "design-change", title: "Skylight over the staircase", note: "Natural light on the landing." },
  },
  // Bhat: study moved to the rear of the first floor, inside Milestone 4; approved, the client approved the fee, finance to bill.
  {
    id: "s-req-3",
    at: "2026-10-28T19:00",
    by: "kavya",
    kind: "client-request.raised",
    request: { id: "req-bhat-2", projectId: "bhat", stage: "m4", type: "design-change", title: "Study moved to the rear of the first floor", askedBy: "Kavitha Bhat" },
  },
  {
    id: "s-req-4",
    at: "2026-10-30T11:30",
    by: "lakshmi",
    kind: "client-request.approved",
    projectId: "bhat",
    requestId: "req-bhat-2",
    fee: { hours: 6, rate: 3500, amount: 21000, gst: 3780, total: 24780 },
  },
  { id: "s-req-5", at: "2026-11-02T20:15", by: "kavya", kind: "fee.approved", projectId: "bhat", requestId: "req-bhat-2" },
  // Bhat: hours approved, the client disputes the fee; escalated to BD.
  {
    id: "s-req-6",
    at: "2026-10-20T17:00",
    by: "kavya",
    kind: "client-request.raised",
    request: { id: "req-bhat-1", projectId: "bhat", stage: "m4", type: "hours", hours: 3, title: "3 more advisory hours", askedBy: "Sunil Bhat" },
  },
  {
    id: "s-req-7",
    at: "2026-10-21T10:00",
    by: "lakshmi",
    kind: "client-request.approved",
    projectId: "bhat",
    requestId: "req-bhat-1",
    fee: { hours: 3, rate: 3500, amount: 10500, gst: 1890, total: 12390 },
  },
  {
    id: "s-req-8",
    at: "2026-10-24T12:00",
    by: "lakshmi",
    kind: "client-request.escalated",
    projectId: "bhat",
    requestId: "req-bhat-1",
    to: "kavya",
    reason: "Wants the hours free after the slab delay.",
  },
  // Iyer Farm Cottage: a deeper verandah, billed and paid.
  {
    id: "s-req-9",
    at: "2026-10-10T20:30",
    by: "meera",
    kind: "client-request.raised",
    request: { id: "req-cottage-1", projectId: "iyer-cottage", stage: "planning-design", type: "design-change", title: "Deeper verandah on the east side" },
  },
  {
    id: "s-req-10",
    at: "2026-10-12T10:15",
    by: "lakshmi",
    kind: "client-request.approved",
    projectId: "iyer-cottage",
    requestId: "req-cottage-1",
    fee: { hours: 4, rate: 3500, amount: 14000, gst: 2520, total: 16520 },
  },
  { id: "s-req-11", at: "2026-10-12T21:00", by: "meera", kind: "fee.approved", projectId: "iyer-cottage", requestId: "req-cottage-1" },
  {
    id: "s-req-12",
    at: "2026-10-14T11:00",
    by: "divya",
    kind: "fee.billed",
    projectId: "iyer-cottage",
    requestId: "req-cottage-1",
    invoiceNo: "PD/AF/2026-27/0001",
  },
  {
    id: "s-req-13",
    at: "2026-10-16T15:30",
    by: "divya",
    kind: "fee.received",
    projectId: "iyer-cottage",
    requestId: "req-cottage-1",
    reference: "UTR ...4410",
    on: "2026-10-16",
  },
  // Fernandes: 2 hours before handover, paid.
  {
    id: "s-req-14",
    at: "2026-06-02T18:00",
    by: "kavya",
    kind: "client-request.raised",
    request: { id: "req-fernandes-1", projectId: "fernandes", stage: "m9", type: "hours", hours: 2, title: "2 more advisory hours", askedBy: "Neil Fernandes" },
  },
  {
    id: "s-req-15",
    at: "2026-06-03T09:30",
    by: "vikram",
    kind: "client-request.approved",
    projectId: "fernandes",
    requestId: "req-fernandes-1",
    fee: { hours: 2, rate: 3500, amount: 7000, gst: 1260, total: 8260 },
  },
  { id: "s-req-16", at: "2026-06-03T19:00", by: "kavya", kind: "fee.approved", projectId: "fernandes", requestId: "req-fernandes-1" },
  {
    id: "s-req-17",
    at: "2026-06-05T10:00",
    by: "divya",
    kind: "fee.billed",
    projectId: "fernandes",
    requestId: "req-fernandes-1",
    invoiceNo: "PD/AF/2025-26/0014",
  },
  {
    id: "s-req-18",
    at: "2026-06-08T12:00",
    by: "divya",
    kind: "fee.received",
    projectId: "fernandes",
    requestId: "req-fernandes-1",
    reference: "UTR ...2290",
    on: "2026-06-08",
  },
  // Sharma: Vikram, its Project Head, invited Ananya to help with the concept plan.
  {
    id: "s-arch-1",
    at: "2026-11-08T12:00",
    by: "vikram",
    kind: "project.architect-invited",
    projectId: "sharma",
    personId: "ananya",
    note: "Concept plan for a cement block home.",
  },
  // Client feedback after milestones (and at handover).
  ...(
    [
      ["fernandes", 3, 8, "2025-11-25T20:00", undefined],
      ["fernandes", 6, 9, "2026-01-20T19:30", undefined],
      ["fernandes", 10, 9, "2026-06-15T18:00", undefined],
      ["fernandes", NPS_HANDOVER, 10, "2026-08-16T11:00", "Smooth handover. The keys came with a full set of drawings."],
      ["bhat", 2, 8, "2026-08-20T20:00", undefined],
      ["bhat", 3, 6, "2026-09-16T21:10", "Extra steel was billed without asking us first."],
      ["bhat", 4, 5, "2026-10-03T19:45", "The granite cost was a surprise."],
      ["iyer", NPS_DESIGN, 10, "2026-07-12T21:00", undefined],
      ["iyer", 1, 9, "2026-08-31T20:30", undefined],
      ["iyer", 2, 9, "2026-10-05T21:15", undefined],
      ["iyer", 3, 9, "2026-10-26T20:45", "Love the weekly photos."],
    ] as [ProjectId, number, number, string, string | undefined][]
  ).map(
    ([projectId, milestone, score, at, comment], i): SeedDeskEvent => ({
      id: `s-nps-${i + 1}`,
      at,
      // Iyer's answers are Meera's own; the others were logged by their BD person.
      by: projectId === "iyer" || projectId === "iyer-cottage" ? "meera" : projectAdvisors[projectId],
      kind: "nps.answered",
      projectId,
      milestone,
      score,
      comment,
    }),
  ),
];

/**
 * Client messages before the portal's thread (calls and WhatsApp, as logged) and who answered
 * them, for reply times. A null reply is still waiting.
 */
type ContactSeed = { projectId: ProjectId; from: string; at: string; repliedBy: PersonId | null; repliedAt: string | null };

export const seedContacts: ContactSeed[] = [
  { projectId: "bhat", from: "Sunil Bhat", at: "2026-10-02T18:00", repliedBy: "kavya", repliedAt: "2026-10-04T11:00" },
  { projectId: "bhat", from: "Kavitha Bhat", at: "2026-10-22T20:30", repliedBy: "lakshmi", repliedAt: "2026-10-23T09:45" },
  { projectId: "bhat", from: "Sunil Bhat", at: "2026-11-09T19:10", repliedBy: null, repliedAt: null },
  { projectId: "iyer-cottage", from: "Meera Iyer", at: "2026-10-20T21:30", repliedBy: "rohan", repliedAt: "2026-10-21T09:00" },
  { projectId: "sharma", from: "Rakesh Sharma", at: "2026-11-08T17:00", repliedBy: "rohan", repliedAt: "2026-11-08T17:40" },
  { projectId: "fernandes", from: "Neil Fernandes", at: "2026-09-10T11:00", repliedBy: "kavya", repliedAt: "2026-09-10T15:00" },
  { projectId: "iyer", from: "Meera Iyer", at: "2026-09-14T22:00", repliedBy: "vikram", repliedAt: "2026-09-15T09:40" },
];

/** The appraisal period screens open on. */
export const APPRAISAL_PERIOD = { from: "2026-05-01", to: "2026-11-11", label: "{{2026-05-01..2026-11-11|month-range}}" };
