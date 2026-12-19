/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useFirm } from "@/lib/demo-store";
import type { SiteRequestView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";
import { daysBetween, formatShortDate } from "@/lib/format";
import { stageRequestHref } from "@/lib/staff-routes";
import { requestShortName, stageName } from "@/lib/words";
import { Icon, PanelHead } from "./site-kit";
import { EscalateButton, RequestChip } from "./site-requests";

// "Materials for your stage tasks" on the site's Tasks (Poetry, 19 Dec): the requests the site
// engineer raised, or for the Project Manager every request on his houses, not yet received, and
// those received in the last seven days ("Received" shows the older ones). Grouped by house and
// stage, then by the task the material is for. Each row: what, its step, the day it is needed,
// Escalate when allowed, and "Open stage", which opens the request on its stage's Order material
// tab. No vendor, no rate.

/** Days a received request stays in the list before it folds under "Received". */
const RECENT_DAYS = 7;

export function TaskMaterials({ person }: { person: PersonId }) {
  const firm = useFirm();
  const id = useId();
  const [older, setOlder] = useState(false);
  const mine = firm.myRequests(person);
  const recent = (r: SiteRequestView) => !!r.deliveredAt && daysBetween(r.deliveredAt.slice(0, 10), firm.today) <= RECENT_DAYS;
  const shown = [...mine.open, ...mine.closed.filter((r) => older || recent(r))];
  const olderCount = mine.closed.filter((r) => !recent(r)).length;
  if (mine.open.length + mine.closed.length === 0) return null;

  // House, then stage, then task.
  const groups = new Map<string, { title: string; tasks: Map<string, { title: string; rows: SiteRequestView[] }> }>();
  for (const r of shown) {
    const key = `${r.projectId}:${r.n}`;
    const group = groups.get(key) ?? { title: `${r.projectName} · ${stageName(r.n)}`, tasks: new Map() };
    const taskTitle = (r.taskId && firm.plan(r.projectId)?.tasks.find((t) => t.id === r.taskId)?.name) || "For the stage";
    const task = group.tasks.get(taskTitle) ?? { title: taskTitle, rows: [] };
    task.rows.push(r);
    group.tasks.set(taskTitle, task);
    groups.set(key, group);
  }

  return (
    <section className="glass grid content-start gap-2 p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Materials for your stage tasks" icon="box" count={mine.open.length > 0 ? mine.open.length : undefined}>
        {olderCount > 0 && (
          <button type="button" className="link inline-flex min-h-11 items-center px-2 text-15 text-ink" aria-pressed={older} onClick={() => setOlder(!older)}>
            {older ? "Hide received" : `Received (${olderCount})`}
          </button>
        )}
      </PanelHead>
      {shown.length === 0 && <p className="px-2 pb-1 text-15 text-ink-soft">Nothing on its way</p>}
      {[...groups.values()].map((group) => (
        <div key={group.title} className="grid gap-1.5">
          <h3 className="lettering px-1 text-ink-soft">{group.title}</h3>
          {[...group.tasks.values()].map((task) => (
            <div key={task.title} className="grid gap-1">
              <p className="px-1 text-13 font-semibold text-ink">{task.title}</p>
              <ul className="grid gap-1">
                {task.rows.map((r) => (
                  <li key={r.no} className="glass-row flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                    <span className="grid min-w-0 flex-1 basis-44 gap-0.5">
                      <span className="truncate text-15 text-ink">
                        {r.lineWords[0]}
                        {r.lines.length > 1 && ` +${r.lines.length - 1}`}
                      </span>
                      <span className="text-13 text-ink-soft">
                        {requestShortName(r.no)} · need {formatShortDate(r.neededBy)}
                        {r.by !== person ? ` · ${r.raisedByName.split(" ")[0]}` : ""}
                      </span>
                    </span>
                    <RequestChip r={r} />
                    <EscalateButton r={r} person={person} />
                    <Link href={stageRequestHref(r)} className="btn btn-glass btn-sm gap-1">
                      Open stage
                      <Icon name="next" className="size-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
