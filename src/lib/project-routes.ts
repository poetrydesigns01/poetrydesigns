/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ProjectId } from "./firm-data";
import type { StageKey } from "./stage-requests";

// Where a project's record lives, tab by tab, and the anchors other pages link into. Poetry's
// 4 Dec changes: Programme became Stages (/stages), the client's requests moved inside each
// stage on it (the Requests tab, /hours, is gone), and revised pricing joined the Estimate tab
// (/estimate). next.config.ts sends the old addresses on: /programme and /hours to /stages,
// /pricing to /estimate. Change addresses here and there together.

/** The id of the revised pricing section on the Estimate tab. */
export const REVISED_PRICING_ANCHOR = "revised-pricing";
/** The id of the consultation hours section on the Stages tab (the pools that were on the Requests tab). */
export const HOURS_ANCHOR = "hours";

/** The ids of the new-client panels on the project's overview (onboard.ts): the suggested team, the first design meeting, the documents and the client's details. */
export const TEAM_SUGGESTED_ANCHOR = "team-suggested";
export const DESIGN_MEETING_ANCHOR = "design-meeting";
export const DOCUMENTS_ANCHOR = "documents";
export const CLIENT_DETAILS_ANCHOR = "client-details";

/** The id of a stage's block on the Stages tab and on the client's stage list: "stage-m4". */
export function stageAnchor(stage: StageKey): string {
  return `stage-${stage}`;
}

/** The id of one client request's row inside its stage: "request-req-iyer-1". */
export function requestAnchor(requestId: string): string {
  return `request-${requestId}`;
}

/** The project record's tabs, as the address writes them after the project's own. */
export const PROJECT_TAB_PATHS = {
  overview: "",
  stages: "/stages",
  updates: "/updates",
  designs: "/designs",
  drawings: "/drawings",
  materials: "/materials",
  estimate: "/estimate",
  team: "/team",
  money: "/money",
  log: "/log",
  /** The house's client changes (site changes): every one with its steps, open first. */
  changes: "/changes",
  /** A construction stage's own screen: "/stage/4". */
  stage: "/stage",
} as const;

/** The parts of a stage screen, as anchors: its photos, its drawings, ordering material and the work (tasks, orders, changes, completing it). */
export const STAGE_SECTION = { photos: "photos", drawings: "drawings", order: "order", work: "work" } as const;

/** The id of one drawing's row on a stage screen or the Drawings tab: "drawing-iyer-d04". */
export function drawingAnchor(drawingId: string): string {
  return `drawing-${drawingId}`;
}

/** The id of one client change on the house's Changes page: "change-sc-e12". */
export function changeAnchor(changeId: string): string {
  return `change-${changeId}`;
}

const base = (id: ProjectId) => `/staff/projects/${id}`;

export const PROJECT_HREF = {
  /** The project's overview. */
  project: (id: ProjectId) => base(id),
  /** The Drawings tab: every drawing of the house, by stage. */
  drawings: (id: ProjectId) => `${base(id)}/drawings`,
  /**
   * One construction stage's screen (n 1 to 10), optionally at one of its parts (STAGE_SECTION) or
   * at a drawing (drawingAnchor): "/staff/projects/iyer/stage/4#drawing-dr-iyer-p201".
   */
  stage: (id: ProjectId, n: number, anchor?: string) => `${base(id)}/stage/${n}${anchor ? `#${anchor}` : ""}`,
  /** The house's client changes. */
  changes: (id: ProjectId) => `${base(id)}/changes`,
  /** One client change on the house's Changes page. */
  change: (id: ProjectId, changeId: string) => `${base(id)}/changes#${changeAnchor(changeId)}`,
  /** The Specification sheet tab (the address keeps /materials). */
  sheet: (id: ProjectId) => `${base(id)}/materials`,
  /** The Stages tab (the week chart and every stage), or one stage on it. */
  stages: (id: ProjectId, stage?: StageKey) => `${base(id)}/stages${stage ? `#${stageAnchor(stage)}` : ""}`,
  /** One client request, inside its stage on the Stages tab. */
  request: (id: ProjectId, requestId: string) => `${base(id)}/stages#${requestAnchor(requestId)}`,
  /** The cost revisions and payment stages under the stages (the old programme's sections). */
  revision: (id: ProjectId) => `${base(id)}/stages#revision`,
  /** The revised pricing section of the Estimate tab. */
  revisedPricing: (id: ProjectId) => `${base(id)}/estimate#${REVISED_PRICING_ANCHOR}`,
  /** The shared chat with the client, full height (the panel's own screen below 1280 px). */
  chat: (id: ProjectId) => `${base(id)}/updates`,
  /** The "Team suggested" panel on the overview (confirm or change the team). */
  teamSuggested: (id: ProjectId) => `${base(id)}#${TEAM_SUGGESTED_ANCHOR}`,
  /** The first design meeting on the overview (confirm, or pick another time). */
  designMeeting: (id: ProjectId) => `${base(id)}#${DESIGN_MEETING_ANCHOR}`,
  /** The Documents panel on the overview. */
  documents: (id: ProjectId) => `${base(id)}#${DOCUMENTS_ANCHOR}`,
  /** The client's details on the overview (changes she made). */
  clientDetails: (id: ProjectId) => `${base(id)}#${CLIENT_DETAILS_ANCHOR}`,
};

/** The client's own stage list (her timeline, one row per stage), or one stage on it. */
export const CLIENT_STAGES_HREF = {
  list: "/client/timeline",
  stage: (stage: StageKey) => `/client/timeline#${stageAnchor(stage)}`,
};

/** The client's changes: her Changes page, or one change she asked for on it ("#change-sc-e12"). */
export const CLIENT_CHANGES_HREF = {
  list: "/client/changes",
  change: (changeId: string) => `/client/changes#${changeAnchor(changeId)}`,
};
