/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { Icon } from "@/components/admin/glass-kit";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm, useSeesMoney } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import type { SiteChangeView } from "@/lib/site-changes";
import { HoldLine } from "./change-bits";

// A construction stage's client changes on site, inside the stage on the project's page, beside the
// client's requests: each one line (what, where it stands, the hold) opening the change page,
// where its steps and answers are. The site reads the site's words; everyone else the staff's.

/** The chip on a stage's row: red "On hold" while a change holds it, else how many there are. */
export function SiteChangeChip({ changes }: { changes: SiteChangeView[] }) {
  if (changes.length === 0) return null;
  if (changes.some((c) => c.open)) return <StatusChip tone="late">On hold</StatusChip>;
  const n = changes.length;
  return <span className="glass-chip">{`${n} ${n === 1 ? "client change" : "client changes"}`}</span>;
}

/** The stage's changes as short rows, each a link to the change page. Nothing when it has none. */
export function StageSiteChanges({ projectId, n }: { projectId: ProjectId; n: number }) {
  const firm = useFirm();
  const money = useSeesMoney();
  const changes = firm.siteChangesForStage(projectId, n);
  if (changes.length === 0) return null;
  return (
    <div className="grid gap-1">
      <p className="lettering px-1 text-ink-soft">Client changes on site</p>
      <ul className="grid gap-1">
        {changes.map((c) => (
          <li key={c.id}>
            <Link href={c.href} className="glass-row grid gap-1 px-3 py-2.5 hover:bg-white/60">
              <span className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-15 font-semibold text-ink">{c.what}</span>
                  <span className="text-13 text-ink-soft">
                    {c.where} · {c.raisedByFirst}
                  </span>
                </span>
                <StatusChip tone={money ? c.tone : c.engineerTone === "late" ? "late" : "done"}>{money ? c.staffWords : c.siteWords}</StatusChip>
              </span>
              {c.open && <HoldLine words={c.holdWords} holding className="text-13" />}
              <span className="inline-flex items-center gap-1 text-13 text-ink-soft">
                Open the change
                <Icon name="arrow" className="size-3.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
