/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { Notifications } from "@/components/inbox/notifications";
import { projectsFor } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { onboardRowAction } from "@/components/project/onboard-rows";
import { EmptyCard } from "@/components/shared/empty-card";
import { taskActionFor } from "@/components/shared/task-action";
import { useFirm } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import type { AttentionItem } from "@/lib/desk";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { PROJECT_HREF } from "@/lib/project-routes";
import { ARCHITECT_PLACE_HREF, ARCHITECT_TASKS_ANCHOR } from "@/lib/staff-routes";
import { architectTaskSummary, headColumns, todayBoard } from "@/lib/today-count";
import { urgentWords } from "@/lib/words";
import { useArchitect } from "./common";
import { isDesignTrack, itemChip } from "./designs";
import { Empty, IconArrow, IconEye, IconUpload, Panel, rowBtn } from "./glass-ui";
import { Column, DrawingsByProject, HeadWaiting, SECTION_TITLES, TeamStatus } from "./head-desk";
import { dueNow, planChip, planDates } from "./plan-bits";

// The studio's Today (Poetry, 12 Dec, D22). Every architect gets three sections at the top:
// client requests, engineer and Project Manager requests, and team tasks (a split of his own
// Today rows, so they add up to the headline), with a summary of his tasks on the left that
// links to each section of Tasks (his tasks, the client requests, the drawings to do; 19 Dec).
// Under them, the design tasks the plan puts in this week, each opening its sheet in the
// project's Drawings tab, and the notifications across his houses (moved here from the project
// page on 19 Dec). The Head Architect keeps his master dashboard: the three sections as columns,
// his team strip and every project's drawings (components/architect/head-desk.tsx).

/** "This week" shows this many design tasks; the rest wait in each project's Drawings tab. */
const WEEK_ROWS = 6;

/** How many notifications. */
const NOTES_SHOWN = 8;

/** The desk's own sections. */
const ANCHOR = { client: "desk-client", engineer: "desk-engineer", team: "desk-team" } as const;

/** The summary at the left: the total, then each kind of task with its count and urgent ones; each line opens its list. */
function TaskSummary({ person, scope, senior }: { person: PersonId; scope: ProjectId | "all"; senior: boolean }) {
  const firm = useFirm();
  const s = architectTaskSummary(firm, person, scope);
  const href: Record<(typeof s.lines)[number]["key"], string> = {
    tasks: ARCHITECT_PLACE_HREF.tasks,
    requests: `${ARCHITECT_PLACE_HREF.tasks}#${ARCHITECT_TASKS_ANCHOR.requests}`,
    drawings: `${ARCHITECT_PLACE_HREF.tasks}#${ARCHITECT_TASKS_ANCHOR.drawings}`,
    reviews: senior ? "/staff/architect/team" : `#${ANCHOR.team}`,
  };
  return (
    <nav aria-label="Your tasks" className="glass-strong grid gap-2 p-3 lg:sticky lg:top-4">
      <p className="flex items-end justify-between gap-3 px-1">
        <span className="grid">
          <span className="lettering text-ink-soft">Your tasks</span>
          <span className="figure text-32 leading-none text-ink">{s.total}</span>
        </span>
        {s.urgent > 0 && <StatusChip tone="late">{urgentWords(s.urgent)}</StatusChip>}
      </p>
      <ul className="grid gap-1">
        {s.lines.map((line, i) => (
          <li key={line.key} className={i === 3 ? "mt-1 border-t border-ink/10 pt-1" : undefined} hidden={line.key === "reviews" && !senior && line.count === 0}>
            <Link href={href[line.key]} className="glass-row flex min-h-12 items-center justify-between gap-3 px-3">
              <span className={`text-15 ${line.count > 0 ? "font-semibold text-ink" : "text-ink-soft"}`}>{line.label}</span>
              <span className="flex items-center gap-1.5">
                {line.urgent > 0 && <StatusChip tone="late">{urgentWords(line.urgent)}</StatusChip>}
                <span className={`figure text-17 ${line.count > 0 ? "text-ink" : "text-ink-soft"}`}>{line.count}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ArchitectDesk() {
  const firm = useFirm();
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
  const columns = headColumns(firm, me.id, me.scope);
  const noCode = (rows: AttentionItem[]) => rows.map((x) => ({ ...x, projectCode: undefined }));
  // A new client's design meeting is confirmed in its row; a task is handed in or reviewed in
  // its row, as on the site's Today.
  const rowAction = (item: AttentionItem) => onboardRowAction(firm, item, me.id) ?? taskActionFor(firm, item.id, me.id);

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

  const notes = firm.notificationsFor(me.id, undefined, { withoutRows: true }).filter((n) => me.scope === "all" || n.projectId === me.scope).slice(0, NOTES_SHOWN);

  const thisWeek = (
    <Panel
      title="This week"
      aside={
        <Link href={`${ARCHITECT_PLACE_HREF.tasks}#${ARCHITECT_TASKS_ANCHOR.drawings}`} className={rowBtn}>
          {week.length > WEEK_ROWS ? `${week.length - WEEK_ROWS} more` : "Drawings to do"} <IconArrow />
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
                  href={item ? PROJECT_HREF.design(t.projectId, item.id) : PROJECT_HREF.drawings(t.projectId)}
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
  );

  return (
    <>
      <StaffBoard place="Today" headline={board.headline} state={board.state || undefined} />

      <div className="mt-6 grid gap-4 lg:mt-8">
        {isHead ? (
          <>
            <HeadWaiting columns={columns} action={rowAction} />
            <TeamStatus viewer={me.id} watch={[...columns.watch.team, ...columns.watch.engineer]} />
            <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
              <DrawingsByProject scope={me.scope} />
              {thisWeek}
            </div>
            <Notifications items={notes} />
          </>
        ) : (
          <>
            <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <TaskSummary person={me.id} scope={me.scope} senior={me.senior} />
              <div className="grid gap-4">
                <Column id={ANCHOR.client} title={SECTION_TITLES.client} rows={noCode(columns.client)} urgent={columns.urgent.client} action={rowAction} />
                <Column id={ANCHOR.engineer} title={SECTION_TITLES.engineer} rows={noCode(columns.engineer)} urgent={columns.urgent.engineer} action={rowAction} />
                <Column id={ANCHOR.team} title={SECTION_TITLES.team} rows={noCode(columns.team)} urgent={columns.urgent.team} action={rowAction} />
              </div>
            </div>
            <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
              {thisWeek}
              <Notifications items={notes} />
            </div>
          </>
        )}
      </div>
    </>
  );
}
