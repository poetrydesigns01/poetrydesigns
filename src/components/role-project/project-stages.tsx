/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { GeneratePlan, PlanChart, TaskRow } from "@/components/project/plan";
import { ProjectHours } from "@/components/project/hours";
import { focusOfHash, StageRequestChip, StageRequestList } from "@/components/project/stage-requests";
import { useProjectViewer } from "@/components/project/viewer";
import { SiteChangeChip, StageSiteChanges } from "@/components/site-changes/stage-changes";
import { Icon, PanelHead, ProgressBar, type IconName } from "@/components/site/site-kit";
import { useFirm, useSeesMoney } from "@/lib/demo-store";
import type { ProjectId, StaffRole } from "@/lib/firm-data";
import { HOURS_ANCHOR, PROJECT_HREF, STAGE_SECTION, stageAnchor } from "@/lib/project-routes";
import type { RoleStageRow } from "@/lib/role-screen";
import type { StageKey } from "@/lib/stage-requests";
import type { PlanStageView } from "@/lib/workflow-plan";
import { stageMoneyOf, type StageMoney } from "@/lib/stage-money";
import { canSeeMoney } from "@/lib/visibility";
import { dateRangeWords } from "@/lib/words";
import { holdLine, useLocationHash } from "./role-kit";

// The project's stages, one under another, for every role (Poetry, 19 Dec: the Stages tab went;
// Praveen liked its design and asked for it vertical, inside the project page, the same in every
// role). Top to bottom: Design (sign-up, floor plans, design approval and technical drawings, in
// one row), stages 1 to 10, then Handover (the final inspection and the handover, in one row).
// Each row: the number disc, the work, where it stands and its clock, how far it has got, in the
// tile colours (grey to come, green open, orange complete; brick while held). A row opens in
// place; "#stage-m4" opens stage 4 and a client request's "#request-<id>" opens its stage.
//
// What an opened row holds, by role:
//   - everyone: the expected and planned dates, where it stands (the site's words for the site,
//     which carry no money), and its drawings; "Open stage" for stages 1 to 10
//   - the architect, business development and the admin: the plan's tasks with owner and dates,
//     the client's requests raised in that stage and the client's changes on site (the admin
//     gives a task to someone else from its owner cell, and generates the plan when there is none)
//   - finance and the admin: the stage's money (Poetry, 19 Dec): "Instalment 5 · ₹… with GST · Paid
//     4 Nov" on the row, and opened, its requests ("2 to order · 1 escalated") and what is out
//     ("₹… billed · ₹… on order", before GST), with Money and Requests opening the stage's tabs.
//     A row with a green signal to give or a chased request stands open
//   - a site engineer: no row opens but the open stage, which stands open with its work line and
//     "Open stage"; the stages done and to come fold into "4 done" and "5 to come", and a held
//     stage is a grey "On hold" with no reason, days or link (the Project Manager keeps the detail)
//
// Under the list, for the office (the architect, business development, finance and the admin):
// a folded Timeline (the week chart) and folded Hours (the consultation hours; "#hours" opens it).
// The rows are built from the site-safe stage words (firm.roleStages), so no money word reaches
// the site.

/** The plan's stages that the Design row stands for, and the Handover row. */
const DESIGN_KEYS: StageKey[] = ["sign-up", "planning-design", "final-approval", "initiation"];
const HANDOVER_KEYS: StageKey[] = ["inspection", "handover"];

type State = RoleStageRow["state"];

/** One row of the list: Design, a stage 1 to 10, or Handover. */
type Item = {
  key: string;
  /** The plan's stages it stands for: the anchors and client requests that open it. */
  keys: StageKey[];
  /** 1 to 10, else null (Design, Handover). */
  n: number | null;
  work: string;
  line: string;
  state: State;
  percent: number;
  icon: IconName;
  /** The brick hold line, or "". */
  held: string;
  row: RoleStageRow | null;
  plan: PlanStageView[];
};

/** "Opens after stage 4"; "Open · Day 17 of 28"; "Complete · On time". */
function rowLine(row: RoleStageRow): string {
  if (row.state === "locked" || row.state === "design") return row.clockWords || row.words;
  return row.clockWords && row.clockWords !== row.words ? `${row.words} · ${row.clockWords}` : row.words;
}

/** Design or Handover, from the plan's stages it groups. */
function groupItem(key: "design" | "handover", plan: PlanStageView[], done: boolean, open: boolean): Item {
  const all = plan.length > 0 && plan.every((s) => s.state === "done");
  const state: State = done || all ? "complete" : open || plan.some((s) => s.state === "current" || s.state === "held") ? "open" : "locked";
  const percent = state === "complete" ? 100 : plan.length > 0 ? Math.round(plan.reduce((n, s) => n + s.percent, 0) / plan.length) : 0;
  const words = key === "design" ? "Sign-up, floor plans, design approval and technical drawings" : "Final inspection and handover";
  const line = state === "complete" ? `Complete · ${words}` : state === "open" ? `Under way · ${words}` : words;
  return {
    key,
    keys: key === "design" ? DESIGN_KEYS : HANDOVER_KEYS,
    n: null,
    work: key === "design" ? "Design" : "Handover",
    line,
    state,
    percent,
    icon: state === "complete" ? "check" : key === "design" ? "pencil" : "flag",
    held: "",
    row: null,
    plan,
  };
}

export function ProjectStages({ projectId, role }: { projectId: ProjectId; role: StaffRole }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const hash = useLocationHash();
  const id = useId();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const p = firm.project(projectId);
  const site = role === "site";
  // The week chart's instalment rows follow whoever signed in as well as the screen's role.
  const seesMoney = useSeesMoney() && canSeeMoney(role);
  const engineer = site && !firm.isProjectManager(viewer.id);
  const office = !site;
  // The architect, business development and the admin read the plan's tasks and the client's
  // requests and changes in each stage; finance its money line (STEP C).
  const records = role === "architect" || role === "bd" || role === "admin";
  const plan = firm.plan(projectId);
  const rows = firm.roleStages(projectId);
  const groups = records ? firm.requestsByStage(projectId, viewer.id) : [];
  // Finance and the admin read each stage's money (never the site: canSeeMoney is false for it).
  const moneyRows = seesMoney && (role === "finance" || role === "admin");
  const moneyOf = (item: Item): StageMoney | null => (moneyRows && item.n !== null ? stageMoneyOf(firm, projectId, item.n) : null);
  const focus = focusOfHash(hash, groups);

  // The anchor a link named: a stage ("#stage-m4") or a client request inside one.
  const named = hash.startsWith("stage-") ? (hash.slice("stage-".length) as StageKey) : focus.stage;
  useEffect(() => {
    if (!named && !hash.startsWith("request-")) return;
    const el = document.getElementById(hash);
    el?.scrollIntoView({ block: hash.startsWith("request-") ? "center" : "start" });
  }, [hash, named]);

  if (!p || p.phase === "draft") return null;

  const design = rows.every((r) => r.state === "design");
  const planOf = (keys: StageKey[]) => (plan ? plan.stages.filter((s) => keys.includes(s.id)) : []);
  const items: Item[] = [
    groupItem("design", planOf(DESIGN_KEYS), !design, design),
    ...rows.map(
      (row): Item => ({
        key: row.key,
        keys: [row.key as StageKey],
        n: row.n,
        work: row.work,
        line: rowLine(row),
        state: row.state,
        percent: row.percent,
        icon: row.icon,
        held: holdLine(row),
        row,
        plan: planOf([row.key as StageKey]),
      }),
    ),
    groupItem("handover", planOf(HANDOVER_KEYS), p.phase === "handed-over", rows.length > 0 && rows.every((r) => r.state === "complete")),
  ];

  const groupOf = (item: Item) => groups.filter((g) => item.keys.includes(g.stage));
  const changesOf = (item: Item) => (records && item.n !== null ? firm.siteChangesForStage(projectId, item.n) : []);
  // Open by default: the stage a link named, the stage in hand, and any with a request or change waiting on the viewer.
  const namedHere = (item: Item) => hash === `stage-${item.key}` || (named !== null && item.keys.includes(named));
  const opensFirst = (item: Item) =>
    namedHere(item) ||
    item.state === "open" ||
    groupOf(item).some((g) => g.forViewer > 0) ||
    changesOf(item).some((c) => c.open) ||
    (role === "finance" && (!!moneyOf(item)?.instalment?.awaitingSignal || (moneyOf(item)?.requests.escalated ?? 0) > 0));
  const isOpen = (item: Item) => toggled[item.key] ?? opensFirst(item);
  const toggle = (item: Item) => setToggled((t) => ({ ...t, [item.key]: !isOpen(item) }));

  const body = (item: Item) => <StageBody item={item} projectId={projectId} role={role} groups={groupOf(item)} focusId={focus.requestId} records={records} money={moneyOf(item)} />;

  if (engineer) {
    // Stages 1 to 10 only: the one in hand in full, the rest folded.
    const stages = items.filter((x) => x.n !== null);
    const done = stages.filter((x) => x.state === "complete");
    const rest = stages.filter((x) => x.state !== "complete");
    const inHand = rest.findIndex((x) => x.state === "open");
    const cut = design ? 0 : inHand >= 0 ? inHand + 1 : 0;
    const shown = rest.slice(0, cut);
    const later = rest.slice(cut);
    return (
      <section className="glass grid content-start gap-1 p-2 sm:p-3" aria-labelledby={id}>
        <PanelHead id={id} title="Stages" icon="hammer" />
        {design && <DesignLine />}
        <ol className="grid gap-1">
          <Folded items={done} words={`${done.length} done`} />
          {shown.map((item) => (
            <li key={item.key} id={stageAnchor(item.key as StageKey)} className="grid scroll-mt-28 gap-1">
              <EngineerRow item={item} />
              {item.state === "open" && !item.held && body(item)}
            </li>
          ))}
          <Folded items={later} words={`${later.length} to come`} />
        </ol>
      </section>
    );
  }

  return (
    <>
      {role === "admin" && !plan && <GeneratePlan projectId={projectId} signedOn={p.signedOn} />}
      <section className="glass grid content-start gap-1 p-2 sm:p-3" aria-labelledby={id}>
        <PanelHead id={id} title="Stages" icon="hammer" />
        {design && <DesignLine />}
        <ol className="grid gap-1 @container">
          {items.map((item) => {
            const opened = isOpen(item);
            const panel = `${id}-${item.key}`;
            const changes = changesOf(item);
            const chips = (
              <>
                <SiteChangeChip changes={changes} />
                {groupOf(item).map((g) => (
                  <StageRequestChip key={g.stage} group={g} role={role} />
                ))}
              </>
            );
            return (
              <li key={item.key} id={item.key === "design" || item.key === "handover" ? `stage-${item.key}` : stageAnchor(item.key as StageKey)} className="grid scroll-mt-28 gap-1">
                {/* Every plan stage the row stands for answers its own anchor ("#stage-sign-up"). */}
                {item.keys
                  .filter((k) => stageAnchor(k) !== `stage-${item.key}`)
                  .map((k) => (
                    <span key={k} id={stageAnchor(k)} className="sr-only scroll-mt-28" />
                  ))}
                <button
                  type="button"
                  aria-expanded={opened}
                  aria-controls={opened ? panel : undefined}
                  onClick={() => toggle(item)}
                  className={`role-stage glass-row w-full cursor-pointer text-left ${namedHere(item) && !focus.requestId ? "ring-2 ring-laterite/60" : ""}`}
                  data-state={item.state}
                  data-held={item.held ? "true" : undefined}
                >
                  <RowFace item={item} chips={chips} money={moneyOf(item)} />
                  <Icon name="chevron" className={`size-5 text-ink-soft transition-transform duration-150 ${opened ? "rotate-180" : ""}`} />
                </button>
                {opened && (
                  <div id={panel} className="grid gap-2 pt-1 pb-2 @2xl:pl-13">
                    {body(item)}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      {office && (
        <>
          <Fold title="Timeline" icon="calendar" startOpen={false}>
            <PlanChart projectId={projectId} money={seesMoney} />
          </Fold>
          <Fold title="Hours" icon="clock" startOpen={hash === HOURS_ANCHOR}>
            <ProjectHours projectId={projectId} />
          </Fold>
        </>
      )}
    </>
  );
}

/** "In design · the stages open after the design", above the list while the house is in design. */
function DesignLine() {
  return (
    <p className="role-line mx-1" data-tone="waiting" role="status">
      <Icon name="pencil" className="size-4.5" />
      In design · the stages open after the design
    </p>
  );
}

/** The face of a row: the disc, the work and where it stands, how far it has got. */
function RowFace({ item, chips, money }: { item: Item; chips?: ReactNode; money?: StageMoney | null }) {
  const live = item.state === "open" || item.state === "complete";
  const missing = item.row && item.row.state !== "complete" && item.row.drawings.state === "not-issued";
  return (
    <>
      <span className="role-num" data-state={item.state} data-held={item.held ? "true" : undefined} aria-hidden="true">
        {item.n ?? <Icon name={item.key === "design" ? "pencil" : "flag"} className="size-4.5" />}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 truncate text-15 font-semibold">
            {item.n !== null && <span className="sr-only">Stage {item.n}, </span>}
            {item.work}
          </span>
          {chips}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-13 text-ink-soft">
          <Icon name={item.icon} className="size-4" />
          <span className="truncate">{item.line}</span>
        </span>
        {live && <ProgressBar value={item.percent} tone={item.state === "complete" ? "done" : item.held || item.row?.late ? "late" : "progress"} />}
        {item.held && <span className="late-text text-13 font-semibold">{item.held}</span>}
        {money && (
          <span className="flex min-w-0 items-center gap-1.5 text-13 text-ink">
            <Icon name="rupee" className="size-4 text-ink-soft" />
            <span className="truncate">{money.line}</span>
          </span>
        )}
        {missing && item.row && (
          <span className="flex items-center gap-1.5 text-13 text-brick">
            <Icon name="sheet" className="size-4" />
            {item.row.drawings.words}
          </span>
        )}
      </span>
      <span className="figure text-17 text-ink" aria-hidden={item.state !== "open" ? true : undefined}>
        {item.state === "open" ? (
          <>
            {item.percent}
            <span className="text-13">%</span>
          </>
        ) : null}
      </span>
    </>
  );
}

/** A site engineer's row: it does not open (the open stage's body stands under it); a held stage is grey "On hold". */
function EngineerRow({ item }: { item: Item }) {
  if (item.held)
    return (
      <div className="role-stage glass-row" data-state="locked" aria-disabled="true">
        <span className="role-num" data-state="locked" aria-hidden="true">
          {item.n}
        </span>
        <span className="grid min-w-0 gap-1">
          <span className="truncate text-15 font-semibold text-ink-soft">
            <span className="sr-only">Stage {item.n}, </span>
            {item.work}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-13 text-ink-soft">
            <Icon name="pause" className="size-4" />
            <span className="truncate">On hold</span>
          </span>
        </span>
        <span aria-hidden="true" />
        <Icon name="lock" className="size-5 text-ink-soft" />
      </div>
    );
  return (
    <div className="role-stage glass-row" data-state={item.state}>
      <RowFace item={{ ...item, held: "" }} />
      <span aria-hidden="true" />
    </div>
  );
}

/** A run of stages folded under one line ("4 done", "5 to come"); one tap opens them. A site engineer's. */
function Folded({ items, words }: { items: Item[]; words: string }) {
  if (items.length === 0) return null;
  return (
    <li>
      <details className="role-fold">
        <summary className="glass-row flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 text-15 font-semibold text-ink">
          <Icon name="chevron" className="role-fold-mark size-5 text-ink-soft" />
          <span className="min-w-0 flex-1">{words}</span>
        </summary>
        <ol className="grid gap-1 pt-1">
          {items.map((item) => (
            <li key={item.key} id={stageAnchor(item.key as StageKey)} className="scroll-mt-28">
              <EngineerRow item={item} />
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

/** What an opened row holds, by role. */
function StageBody({
  item,
  projectId,
  role,
  groups,
  focusId,
  records,
  money,
}: {
  item: Item;
  projectId: ProjectId;
  role: StaffRole;
  groups: ReturnType<ReturnType<typeof useFirm>["requestsByStage"]>;
  focusId: string | null;
  records: boolean;
  /** Finance and the admin: the stage's money, else null. */
  money: StageMoney | null;
}) {
  const firm = useFirm();
  const timeline = firm.timeline(projectId)?.stages ?? [];
  // The dates the client reads (expected, with slips and changes), and the plan's when they differ.
  const first = item.plan[0];
  const last = item.plan[item.plan.length - 1];
  const exp = timeline.filter((s) => item.keys.includes(s.id));
  const shown = exp.length > 0 ? dateRangeWords(exp[0].expectedStart, exp[exp.length - 1].expectedEnd) : first && last ? dateRangeWords(first.plannedStart, last.plannedEnd) : "";
  const planned = first && last ? dateRangeWords(first.plannedStart, last.plannedEnd) : "";
  const tasks = records ? item.plan.flatMap((s) => s.tasks) : [];
  const drawings = item.row?.drawings;
  return (
    <div className="grid gap-2 px-1">
      {(shown || planned) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-13 text-ink-soft">
          {shown && (
            <span>
              Expected <span className="figure text-ink">{shown}</span>
            </span>
          )}
          {planned && planned !== shown && (
            <span>
              Planned <span className="figure">{planned}</span>
            </span>
          )}
        </p>
      )}
      {drawings && drawings.words && (
        <p className="flex items-center gap-1.5 text-13 text-ink-soft">
          <Icon name="sheet" className="size-4" />
          {drawings.words}
        </p>
      )}
      {money && item.n !== null && (
        <div className="glass-inner grid gap-1 px-3 py-2 text-13">
          <p className="text-ink">{money.line}</p>
          {money.requestWords && <p className={money.requests.escalated > 0 ? "late-text font-semibold" : "text-ink-soft"}>{money.requestWords}</p>}
          {money.outWords && <p className="text-ink-soft">{money.outWords}</p>}
          <p className="flex flex-wrap gap-x-4">
            <Link href={PROJECT_HREF.stage(projectId, item.n, STAGE_SECTION.money)} className="link inline-flex min-h-11 items-center">
              Money
            </Link>
            <Link href={PROJECT_HREF.stage(projectId, item.n, STAGE_SECTION.requests)} className="link inline-flex min-h-11 items-center">
              Requests
            </Link>
          </p>
        </div>
      )}
      {records && item.n !== null && <StageSiteChanges projectId={projectId} n={item.n} />}
      {groups.map((g) => (
        <StageRequestList key={g.stage} group={g} focusId={focusId} title={groups.length > 1 ? `Client requests · ${g.short}` : undefined} />
      ))}
      {tasks.length > 0 && (
        <>
          <p className="lettering pt-1 text-ink-soft">Tasks</p>
          <ul className="grid gap-0.5 @container">
            {tasks.map((t) => (
              <TaskRow key={t.id} task={t} canAssign={role === "admin"} />
            ))}
          </ul>
        </>
      )}
      {item.n !== null && item.row && (
        <p>
          <Link href={item.row.href} className="btn btn-glass min-h-11 gap-1.5 px-4 text-15">
            Open stage
            <Icon name="next" className="size-4.5" />
          </Link>
        </p>
      )}
    </div>
  );
}

/** A folded part under the stages (Timeline, Hours): one line that opens it in place. */
function Fold({ title, icon, startOpen, children }: { title: string; icon: IconName; startOpen: boolean; children: ReactNode }) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const id = useId();
  const open = toggled ?? startOpen;
  return (
    <section className="glass grid gap-1 p-2 sm:p-3" aria-label={title}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setToggled(!open)}
        className="glass-row flex min-h-12 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-15 font-semibold text-ink"
      >
        <Icon name={icon} className="size-5 text-laterite" />
        <span className="min-w-0 flex-1">{title}</span>
        <Icon name="chevron" className={`size-5 text-ink-soft transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={id} className="pt-1">
          {children}
        </div>
      )}
    </section>
  );
}
