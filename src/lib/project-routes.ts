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
} as const;

export type ProjectTab = keyof typeof PROJECT_TAB_PATHS;

/** Old tab addresses and where they are sent now (kept in step with next.config.ts). */
export const MOVED_PROJECT_TABS: { from: string; to: string }[] = [
  { from: "/programme", to: "/stages" },
  { from: "/hours", to: "/stages" },
  { from: "/pricing", to: "/estimate" },
];

const base = (id: ProjectId) => `/staff/projects/${id}`;

export const PROJECT_HREF = {
  /** The project's overview. */
  project: (id: ProjectId) => base(id),
  tab: (id: ProjectId, tab: ProjectTab) => `${base(id)}${PROJECT_TAB_PATHS[tab]}`,
  /** The Stages tab (the week chart and every stage), or one stage on it. */
  stages: (id: ProjectId, stage?: StageKey) => `${base(id)}/stages${stage ? `#${stageAnchor(stage)}` : ""}`,
  /** One client request, inside its stage on the Stages tab. */
  request: (id: ProjectId, requestId: string) => `${base(id)}/stages#${requestAnchor(requestId)}`,
  /** The consultation hours pools, below the stages. */
  hours: (id: ProjectId) => `${base(id)}/stages#${HOURS_ANCHOR}`,
  /** The cost revisions and payment stages under the stages (the old programme's sections). */
  revision: (id: ProjectId) => `${base(id)}/stages#revision`,
  /** The signed estimate, with revised pricing below it. */
  estimate: (id: ProjectId) => `${base(id)}/estimate`,
  /** The revised pricing section of the Estimate tab. */
  revisedPricing: (id: ProjectId) => `${base(id)}/estimate#${REVISED_PRICING_ANCHOR}`,
  /** The shared chat with the client, full height (the panel's own screen below 1280 px). */
  chat: (id: ProjectId) => `${base(id)}/updates`,
};

/** The client's own stage list (her timeline, one row per stage), or one stage on it. */
export const CLIENT_STAGES_HREF = {
  list: "/client/timeline",
  stage: (stage: StageKey) => `/client/timeline#${stageAnchor(stage)}`,
};
