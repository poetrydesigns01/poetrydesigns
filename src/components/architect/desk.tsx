/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { projectsFor } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { AttentionList } from "@/components/shared/attention-list";
import { EmptyCard } from "@/components/shared/empty-card";
import { useDemo, useFirm } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import type { ProjectId } from "@/lib/firm-data";
import { headColumns, todayBoard } from "@/lib/today-count";
import { LIST_WORDS, urgentWords } from "@/lib/words";
import { useArchitect } from "./common";
import { DESIGNS_HREF, isDesignTrack, itemChip } from "./designs";
import { Empty, IconArrow, IconEye, IconUpload, Panel, rowBtn } from "./glass-ui";
import { DrawingsByProject, HeadWaiting, TeamStatus } from "./head-desk";
import { dueNow, planChip, planDates } from "./plan-bits";

// The studio's Today, and nothing else (step 1, D6): what waits on the architect, urgent first
// with how long each has waited (three columns for the Head Architect, which add up to the
// headline); the drawings each project is missing or late with; and the design tasks the plan
// puts in this week. The Head Architect also sees his team strip (2 Dec board).
//
// Gone from here, and where each now lives: the "At a glance" figures (each heads its own
// list); "Needs a look" (the markers on each card of the Projects page); the projects grid (the
// Projects page); what the client viewed and approved (the Designs page, Viewed column); the
// changes recommended (each project's Stages tab, Changes); the client requests panel (each
// project's Stages tab, and as rows here when they wait on the architect).

/** "This week" shows this many design tasks; the rest are on the design track. */
const WEEK_ROWS = 6;

export function ArchitectDesk() {
  const firm = useFirm();
  const demo = useDemo();
  const me = useArchitect();
  const isHead = firm.isHeadArchitect(me.id);

  const inScope = (id: ProjectId) => me.scope === "all" || me.scope === id;
  const mine = projectsFor("architect", me.id, firm);
  const projects = mine.filter((p) => inScope(p.id));
  const headedIds = new Set(projects.filter((p) => p.team.head === me.id).map((p) => p.id));
  const name = (id: ProjectId) => firm.project(id)?.name ?? "";

  // ---- Waiting on this architect, urgent first: the rows the rail's Today figure counts ----
  // Rows name their project (codes are for business development, 4 Dec).
  const board = todayBoard(firm, "architect", me.id, me.scope);
  const attention = board.items.map((x) => ({ ...x, projectCode: undefined }));
  const columns = isHead ? headColumns(firm, me.id, me.scope) : null;

  // ---- The plan: design tasks due this week or late, the architect's own and, as Project Head, the team's ----
  const items = projects.flatMap((p) => firm.designStages(p.id).flatMap((s) => s.items));
  const itemOf = (projectId: ProjectId, templateId: string) => items.find((i) => i.projectId === projectId && i.id === templateId);
  const week = projects
    .flatMap((p) => {
      const plan = firm.plan(p.id);
      if (!plan) return [];
      return plan.tasks
        .filter((t) => isDesignTrack(t) && dueNow(plan, t))
        .filter((t) => t.assignee === me.id || (headedIds.has(p.id) && !!t.assignee && firm.person(t.assignee)?.role === "architect"))
        .filter((t) => itemOf(p.id, t.templateId)?.status !== "approved")
        .map((t) => ({ t, plan }));
    })
    .sort((a, b) => b.t.daysLate - a.t.daysLate || a.t.plannedEnd.localeCompare(b.t.plannedEnd));

  // Nobody has given this architect a project yet: one card that says who will.
  if (mine.length === 0 && board.count === 0) {
    return (
      <>
        <StaffBoard place="Today" headline={board.headline} chip={false} />
        <EmptyCard {...emptyProjects(firm, "architect", me.id)} className="mt-6" />
      </>
    );
  }

  return (
    <>
      <StaffBoard place="Today" headline={board.headline} state={board.state || undefined} />

      <div className="mt-6 grid gap-4 lg:mt-8">
        {columns ? (
          <>
            <HeadWaiting columns={columns} />
            <TeamStatus viewer={me.id} watch={[...columns.watch.team, ...columns.watch.engineer]} />
          </>
        ) : (
          <section aria-labelledby="desk-waiting" className="grid gap-2">
            <h2 id="desk-waiting" className="flex items-center gap-2 px-1 text-17 font-semibold text-ink">
              {LIST_WORDS.staff}
              {board.urgent > 0 && <StatusChip tone="late">{urgentWords(board.urgent)}</StatusChip>}
            </h2>
            <AttentionList items={attention} label={LIST_WORDS.staff} empty="Nothing waiting" />
          </section>
        )}

        <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
          <DrawingsByProject scope={me.scope} only={isHead ? undefined : mine.map((p) => p.id)} />

          <Panel
            title="This week"
            aside={
              <Link href={DESIGNS_HREF} className={rowBtn}>
                {week.length > WEEK_ROWS ? `${week.length - WEEK_ROWS} more` : "Designs"} <IconArrow />
              </Link>
            }
          >
            {week.length === 0 ? (
              <Empty>Nothing due this week</Empty>
            ) : (
              <ul className="grid grid-cols-1 gap-1">
                {week.slice(0, WEEK_ROWS).map(({ t, plan }) => {
                  const item = itemOf(t.projectId, t.templateId);
                  const chip = item ? itemChip(item, plan, t) : planChip(plan, t);
                  const who = t.assignee && t.assignee !== me.id ? firm.person(t.assignee)?.first : null;
                  const upload = item && item.status !== "waiting";
                  return (
                    <li key={t.id}>
                      <Link
                        href={DESIGNS_HREF}
                        onClick={() => demo.setFocusRow({ href: DESIGNS_HREF, id: `${t.projectId}:${t.templateId}` })}
                        className="glass-row grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5"
                      >
                        <span className="grid min-w-0 gap-1">
                          <span className="block truncate text-15 font-semibold text-ink">{item?.title ?? t.name}</span>
                          <span className="block truncate text-13 text-ink-soft">
                            {[name(t.projectId), planDates(t), who].filter(Boolean).join(" · ")}
                          </span>
                          <span className="flex items-center gap-2">
                            <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
                            {item?.status === "waiting" && (
                              <IconEye label={item.viewed ? "Viewed" : "Not viewed"} className={item.viewed ? "text-kota" : "text-ink-soft"} />
                            )}
                          </span>
                        </span>
                        {upload ? <IconUpload className="text-ink-soft" /> : <IconArrow className="text-ink-soft" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
