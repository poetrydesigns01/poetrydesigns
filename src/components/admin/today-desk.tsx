/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState } from "react";
import { AttentionList, type AttentionAction } from "@/components/shared/attention-list";
import type { AttentionItem } from "@/lib/desk";
import { LIST_WORDS, urgentWords } from "@/lib/words";
import type { ProjectId } from "@/lib/firm-data";
import { Count } from "./glass-kit";

// What waits on this person on a staff Today, shared by site, finance and admin: urgent first,
// each with how long it has waited. Waits come from the firm (lib/desk.ts).

/**
 * The items for one project, or all of them. A row with no project shows under all projects
 * only (step 1, D1), so a one-project view counts exactly the rows its card's badge counts.
 */
function inScope<T extends { projectId?: ProjectId }>(items: T[], scope: ProjectId | "all"): T[] {
  return scope === "all" ? items : items.filter((x) => x.projectId === scope);
}

export function WaitingPanel({
  items,
  scope = "all",
  limit = 8,
  title = LIST_WORDS.staff,
  empty = "Nothing waiting",
  action,
  showProject,
}: {
  items: AttentionItem[];
  scope?: ProjectId | "all";
  /** Name each row's project; by default only when the list spans every project (a one-project view need not repeat it). */
  showProject?: boolean;
  /** An action at the end of some rows (hand in, review), answered in place. */
  action?: AttentionAction;
  /** Rows shown before "Show all". */
  limit?: number;
  title?: string;
  empty?: string;
}) {
  const id = useId();
  const [all, setAll] = useState(false);
  const rows = inScope(items, scope);
  // The chip counts the urgent rows of this list, nothing else.
  const urgent = rows.filter((x) => x.tier === "urgent").length;
  return (
    <section aria-labelledby={id} className="grid content-start gap-2">
      <header className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 id={id} className="flex items-center gap-2 text-17 font-semibold text-ink">
          {title}
          <Count n={rows.length} tone={urgent > 0 ? "late" : rows.length > 0 ? "waiting" : "done"} />
        </h2>
        {urgent > 0 && <span className="glass-chip chip-late">{urgentWords(urgent)}</span>}
      </header>
      <AttentionList items={rows} label={title} empty={empty} limit={all ? undefined : limit} action={action} showProject={showProject ?? scope === "all"} />
      {rows.length > limit && (
        <button type="button" className="btn btn-glass justify-self-start" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}
