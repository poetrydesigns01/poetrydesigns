/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useSyncExternalStore } from "react";
import { StatusChip } from "@/components/register/status-chip";
import type { StaffRole } from "@/lib/firm-data";
import { requestAnchor, stageAnchor } from "@/lib/project-routes";
import type { StageKey, StageRequests } from "@/lib/stage-requests";
import { RequestRow } from "./requests";

// A stage's client requests, inside the stage on the project's page. Only the client raises them
// (on her own stage list); here the Project Head answers them as on the old Requests tab, BD
// sees only what was escalated to them, everyone else reads. A link to "#stage-m5" or
// "#request-<id>" opens that stage and brings it into view.

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

/** The address's #anchor without the "#", kept in step with links inside the page ("" on the server). */
export function useLocationHash(): string {
  return useSyncExternalStore(subscribeHash, readHash, () => "");
}

/** What a hash points at among a project's stages: a stage ("stage-m5"), or a request and its stage ("request-<id>"). */
export function focusOfHash(hash: string, groups: StageRequests[]): { stage: StageKey | null; requestId: string | null } {
  const stage = groups.find((g) => stageAnchor(g.stage) === hash)?.stage;
  if (stage) return { stage, requestId: null };
  for (const g of groups) {
    const r = g.requests.find((x) => requestAnchor(x.id) === hash);
    if (r) return { stage: g.stage, requestId: r.id };
  }
  return { stage: null, requestId: null };
}

/** What waits on each role, in two words. */
const FOR_VIEWER: Record<StaffRole, string> = {
  architect: "to decide",
  admin: "to decide",
  bd: "to settle",
  finance: "to bill",
  site: "open",
};

/** The chip on a stage's row: how many requests it holds, brass when some wait on this viewer. */
export function StageRequestChip({ group, role }: { group: StageRequests | undefined; role: StaffRole }) {
  if (!group || group.requests.length === 0) return null;
  if (group.forViewer > 0) return <StatusChip tone="waiting">{`${group.forViewer} ${FOR_VIEWER[role]}`}</StatusChip>;
  const n = group.requests.length;
  const noun = role === "bd" ? (n === 1 ? "escalation" : "escalations") : n === 1 ? "request" : "requests";
  return <span className="glass-chip">{`${n} ${noun}`}</span>;
}

/** Every request waiting on this viewer, across the stages: for the panel's head. */
export function waitingOnViewer(groups: StageRequests[]): number {
  return groups.reduce((n, g) => n + g.forViewer, 0);
}

/** The client's requests inside one stage, each with the answers this viewer may give. */
export function StageRequestList({
  group,
  focusId,
  refFor,
  title,
  onAnswer,
}: {
  group: StageRequests;
  /** The request a link named: ringed. */
  focusId: string | null;
  /** Keeps each row's element, to bring a named request into view. */
  refFor?: (id: string) => (el: HTMLLIElement | null) => void;
  /** Shown above the rows (the stage's name where stages are not drawn). */
  title?: string;
  /** The viewer started answering a request here. */
  onAnswer?: () => void;
}) {
  if (group.requests.length === 0) return null;
  return (
    <div className="grid gap-1">
      <p className="lettering px-1 text-ink-soft">{title ?? "Client requests"}</p>
      <ul className="grid gap-1">
        {group.requests.map((r) => (
          <RequestRow key={r.id} r={r} focused={focusId === r.id} rowRef={refFor?.(r.id)} onAnswer={onAnswer} />
        ))}
      </ul>
    </div>
  );
}
