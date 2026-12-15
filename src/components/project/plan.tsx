/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Empty, Icon, Initials, Panel } from "@/components/admin/glass-kit";
import { usePause } from "@/components/register/recording-pause";
import { useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import { postHolderId, type PersonId, type ProjectId } from "@/lib/firm-data";
import type { Tone } from "@/lib/portal";
import { stageAnchor } from "@/lib/project-routes";
import type { StageRequests } from "@/lib/stage-requests";
import { mondayOf, type PlanStageView, type PlanTaskView, type PlanView } from "@/lib/workflow-plan";
import { WORKFLOW_TASKS, type WorkflowRole } from "@/lib/workflow-template";
import { dateRangeWords, daysLateText, daysText } from "@/lib/words";
import { Gantt, GanttKey, projectGantt, stageLabel } from "./gantt";
import { ProjectHours } from "./hours";
import { SiteChangeChip, StageSiteChanges } from "@/components/site-changes/stage-changes";
import { SiteStages } from "./site-progress";
import { focusOfHash, StageRequestChip, StageRequestList, useLocationHash, waitingOnViewer } from "./stage-requests";
import { useProjectViewer } from "./viewer";
import { today as clockToday } from "@/lib/clock";

// The project's Stages tab (was Programme): the ten site stages as the Project Manager's board
// has them (locked, open, complete, each with its days and how many it ran late), the week
// chart (stages, instalments, today, extra days in brick), then every stage with the client's requests raised inside it and its tasks
// (owner, planned dates, status), then the hours pools. A stage's row counts its
// requests; opening it shows them with the answers the viewer may give (the Project Head
// decides, BD sees only escalations and settles them), and a construction stage also lists the
// client's changes on site (red "On hold" while one holds it), each opening the change page.
// The admin generates the plan from the workflow template when a project has none, and gives a
// task to someone else from its owner cell. Only the client raises a request or a change, on
// her own stage list; no staff screen does.


/** The plan's finance owner (see teamFor in firm.ts). */

/**
 * The people a task can go to: the project's own people for its manager's role, so a task
 * never goes to someone who cannot see the project. The current owner always stays listed.
 */
function teamFor(p: ProjectView, role: WorkflowRole): PersonId[] {
  if (role === "architect") return [p.team.head, ...p.team.architects];
  if (role === "site") return p.team.engineers.length > 0 ? p.team.engineers : [p.team.head];
  if (role === "finance") return [...(postHolderId("accountant") ? [postHolderId("accountant") as PersonId] : []), ...p.team.procurement];
  if (role === "business") return [p.onboardedBy, p.team.poc];
  return [];
}

export function ProjectPlanTab({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const role = useStaffRole();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const plan = firm.plan(projectId);
  const admin = role === "admin";
  // Every stage with the requests inside it, as this viewer sees them (BD: escalations only).
  const groups = firm.requestsByStage(projectId, viewer.id);

  return (
    <div className="grid gap-4">
      {plan ? (
        <>
          <SiteStages projectId={projectId} />
          <PlanChart projectId={projectId} />
          <PlanTasks plan={plan} canAssign={admin} groups={groups} />
        </>
      ) : (
        <>
          {admin ? (
            <GeneratePlan projectId={projectId} signedOn={p.signedOn} />
          ) : (
            <section className="glass p-4">
              <Empty>No plan yet</Empty>
            </section>
          )}
          <UnplannedRequests groups={groups} />
        </>
      )}
      <ProjectHours projectId={projectId} />
    </div>
  );
}

// ---- The chart ----

function PlanChart({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const timeline = firm.timeline(projectId);
  if (!timeline) return null;
  const { cols, rows, today } = projectGantt(timeline);
  const todayCol = today >= 0 ? cols[today] : undefined;
  return (
    <Panel
      title="Stages"
      strong
      aside={
        <span className="flex flex-wrap items-center gap-1.5">
          {todayCol && <StatusChip tone="progress">{`Week of ${todayCol.label}`}</StatusChip>}
          <span className="glass-chip">
            <Icon name="clock" className="size-3.5" />
            {dayWords(timeline.handoverExpected)}
            {timeline.extraDays > 0 && <span className="late-text">+{daysText(timeline.extraDays)}</span>}
          </span>
        </span>
      }
    >
      <div className="grid gap-3">
        <Gantt caption="Stages by week" cols={cols} rows={rows} today={today} />
        <GanttKey
          items={[
            { tone: "done", words: "Done" },
            { tone: "current", words: "Under way" },
            { tone: "waiting", words: "Held for payment" },
            { tone: "locked", words: "To come" },
            { tone: "late", words: "Extra days" },
            { tone: "due", words: "Due ahead" },
            { tone: "free", words: "Reached" },
          ]}
        />
      </div>
    </Panel>
  );
}

// ---- Generating a plan ----

function GeneratePlan({ projectId, signedOn }: { projectId: ProjectId; signedOn?: string }) {
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  // The week the client signed (P1), as the BD's own Generate form has it.
  const [start, setStart] = useState(() => mondayOf(signedOn ?? clockToday()));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null || !start) return;
    const preStart = mondayOf(start);
    pause.start({
      what: `The plan from ${dayWords(preStart)}`,
      origin: button.current,
      commit: () => demo.record({ kind: "plan.generated", projectId, preStart, by: demo.actor("admin") }),
    });
  };

  return (
    <section aria-label="Generate plan" className="glass-dark grid gap-4 p-5 sm:p-6">
      <div className="grid gap-1">
        <p className="lettering text-lime/75">No plan yet</p>
        <h2 className="text-22 font-semibold">Generate from template</h2>
        <p className="text-15 text-lime/75">
          {WORKFLOW_TASKS.length} tasks · 16 stages · owners by role
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_auto] sm:items-end sm:justify-start">
        <label htmlFor={`${id}-start`} className="grid gap-1.5">
          <span className="lettering text-lime/75">Sign-up week</span>
          <input
            id={`${id}-start`}
            type="date"
            required
            className="glass-field min-h-12 w-full px-3 text-17 text-ink"
            value={start}
            onChange={(e) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setStart(mondayOf(e.target.value));
            }}
          />
        </label>
        <button ref={button} type="submit" className="btn btn-primary min-h-12" aria-disabled={pause.pending !== null ? true : undefined}>
          Generate plan
        </button>
      </form>
    </section>
  );
}

// ---- Tasks by stage ----

function stageChip(s: PlanStageView): { words: string; tone: Tone | null } {
  if (s.state === "done") return { words: "Done", tone: "done" };
  if (s.state === "current") return { words: `${s.percent}%`, tone: "progress" };
  if (s.state === "held") return { words: "Held", tone: "waiting" };
  if (s.locked) return { words: "Locked", tone: "locked" };
  return { words: "To come", tone: null };
}

function taskChip(t: PlanTaskView): { words: string; tone: Tone | null } {
  if (t.state === "done") return { words: "Done", tone: "done" };
  if (t.state === "locked") return { words: "Locked", tone: "locked" };
  if (t.state === "in-progress") {
    if (t.late) return { words: daysLateText(t.daysLate), tone: "late" };
    if (t.track === "payment") return { words: "Due", tone: "waiting" };
    if (t.clientApproves && t.percent < 100) return { words: "With client", tone: "waiting" };
    return { words: t.percent > 0 ? `${t.percent}%` : "Under way", tone: "progress" };
  }
  if (t.late) return { words: daysLateText(t.daysLate), tone: "late" };
  return { words: "To come", tone: null };
}

function Chip({ c }: { c: { words: string; tone: Tone | null } }) {
  return c.tone ? <StatusChip tone={c.tone}>{c.words}</StatusChip> : <span className="glass-chip">{c.words}</span>;
}

// The columns follow the panel's width, not the window's: beside the chat panel the main column is narrow.
const ROW = "@2xl:grid-cols-[minmax(0,1fr)_12rem_5.5rem_7rem]";

function PlanTasks({
  plan,
  canAssign,
  groups = [],
}: {
  plan: PlanView;
  canAssign: boolean;
  /** The client's requests by stage, as the viewer sees them (firm.requestsByStage). */
  groups?: StageRequests[];
}) {
  const role = useStaffRole();
  const firm = useFirm();
  const hash = useLocationHash();
  const focus = focusOfHash(hash, groups);
  /** A construction stage's client changes on site. */
  const changesOf = (s: PlanStageView) => (s.milestone !== null ? firm.siteChangesForStage(plan.projectId, s.milestone) : []);
  // The dates the client reads (expected, with slips and changes), the plan's as a labelled
  // second line when they differ (audit F11).
  const expected = firm.timeline(plan.projectId)?.stages;
  const datesOf = (s: PlanStageView) => {
    const e = expected?.find((x) => x.id === s.id);
    const shown = e ? dateRangeWords(e.expectedStart, e.expectedEnd) : dateRangeWords(s.plannedStart, s.plannedEnd);
    const planned = dateRangeWords(s.plannedStart, s.plannedEnd);
    return { shown, planned: planned === shown ? null : planned };
  };
  // Stages the viewer opened or closed; the rest follow the default below.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const rows = useRef(new Map<string, HTMLElement>());
  const panel = useRef<HTMLDivElement>(null);
  const keep = (key: string) => (el: HTMLElement | null) => {
    if (el) rows.current.set(key, el);
    else rows.current.delete(key);
  };
  const groupOf = (id: string) => groups.find((g) => g.stage === id);
  // Open: the stage a link named, the stage in hand, and any stage with a request waiting on the viewer.
  const isOpen = (s: PlanStageView) =>
    toggled[s.id] ??
    (s.id === focus.stage || s.id === plan.currentStage || (groupOf(s.id)?.forViewer ?? 0) > 0 || changesOf(s).some((c) => c.open));
  const toggle = (s: PlanStageView) => setToggled((t) => ({ ...t, [s.id]: !isOpen(s) }));
  // Answering a request keeps its stage open, even once nothing there waits on the viewer.
  const keepOpen = (id: string) => setToggled((t) => (t[id] ? t : { ...t, [id]: true }));
  const done = plan.tasks.filter((t) => t.state === "done").length;
  const waiting = waitingOnViewer(groups);

  // A link to a stage or a request (or "#requests", the old Requests tab): bring it into view once the stage is open.
  const target = focus.requestId ? `r:${focus.requestId}` : focus.stage ? `s:${focus.stage}` : hash === "requests" ? "panel" : null;
  useEffect(() => {
    const el = target === "panel" ? panel.current : target ? rows.current.get(target) : null;
    el?.scrollIntoView({ block: target?.startsWith("r:") ? "center" : "start" });
  }, [target]);

  return (
    <Panel
      id="requests"
      title="Tasks and requests"
      strong
      className="scroll-mt-28"
      aside={
        <span className="flex flex-wrap items-center gap-2">
          {waiting > 0 && <StatusChip tone="waiting">{`${waiting} ${role === "bd" ? "to settle" : role === "finance" ? "to bill" : "to decide"}`}</StatusChip>}
          <span className="figure text-15 text-ink-soft">
            {done} / {plan.tasks.length}
          </span>
        </span>
      }
    >
      <div ref={panel} className="@container">
        <div aria-hidden="true" className={`lettering hidden gap-x-3 px-3 pb-1 text-ink-soft @2xl:grid ${ROW}`}>
          <span>Task</span>
          <span>Owner</span>
          <span>Dates</span>
          <span>Status</span>
        </div>
        <ol className="grid gap-1">
          {plan.stages.map((s) => {
            const opened = isOpen(s);
            const chip = stageChip(s);
            const { tag, label } = stageLabel(s);
            const panelId = `stage-${plan.projectId}-${s.id}-panel`;
            const group = groupOf(s.id);
            const changes = changesOf(s);
            return (
              <li key={s.id} id={stageAnchor(s.id)} ref={keep(`s:${s.id}`)} className="grid scroll-mt-28">
                <button
                  type="button"
                  aria-expanded={opened}
                  aria-controls={opened ? panelId : undefined}
                  onClick={() => toggle(s)}
                  className={`glass-row grid min-h-12 cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-2 text-left ${
                    plan.currentStage === s.id ? "bg-white/50" : ""
                  } ${focus.stage === s.id && !focus.requestId ? "ring-2 ring-laterite/60" : ""}`}
                >
                  <svg
                    viewBox="0 0 20 20"
                    className={`size-4 text-ink-soft transition-transform duration-150 ${opened ? "rotate-90" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M8 5l5 5-5 5" />
                  </svg>
                  <span className="grid min-w-0 justify-items-start gap-1">
                    <span className="flex min-w-0 max-w-full items-baseline gap-2">
                      {tag && <span className="figure shrink-0 text-15 font-semibold">{tag}</span>}
                      <span className="truncate text-15 font-semibold">{label}</span>
                      <span className="figure shrink-0 text-13 text-ink-soft">{datesOf(s).shown}</span>
                    </span>
                    {datesOf(s).planned && <span className="figure text-13 text-ink-soft">Planned {datesOf(s).planned}</span>}
                    {/* In a narrow panel the requests chip sits under the name, so the name keeps its room. */}
                    {((group && group.requests.length > 0) || changes.length > 0) && (
                      <span className="flex flex-wrap gap-1 @2xl:hidden">
                        <SiteChangeChip changes={changes} />
                        <StageRequestChip group={group} role={role} />
                      </span>
                    )}
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-1.5">
                    <span className="hidden @2xl:contents">
                      <SiteChangeChip changes={changes} />
                      <StageRequestChip group={group} role={role} />
                    </span>
                    <Chip c={chip} />
                  </span>
                </button>
                {opened && (
                  <div id={panelId} className="grid gap-2 pt-1 pb-2 @2xl:pl-7">
                    {s.milestone !== null && <StageSiteChanges projectId={plan.projectId} n={s.milestone} />}
                    {group && (
                      <StageRequestList
                        group={group}
                        focusId={focus.requestId}
                        refFor={(id) => keep(`r:${id}`)}
                        onAnswer={() => keepOpen(s.id)}
                      />
                    )}
                    {((group && group.requests.length > 0) || changes.length > 0) && s.tasks.length > 0 && (
                      <p className="lettering px-1 pt-1 text-ink-soft">Tasks</p>
                    )}
                    <ul className="grid gap-0.5">
                      {s.tasks.map((t) => (
                        <TaskRow key={t.id} task={t} canAssign={canAssign} />
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </Panel>
  );
}

/**
 * No plan yet: the stages are not drawn, so the requests show under their stage's name, and
 * only the stages that have any.
 */
function UnplannedRequests({ groups }: { groups: StageRequests[] }) {
  const hash = useLocationHash();
  const focus = focusOfHash(hash, groups);
  const withRequests = groups.filter((g) => g.requests.length > 0);
  if (withRequests.length === 0) return null;
  return (
    <Panel id="requests" title="Client requests" className="scroll-mt-28">
      <div className="grid gap-3">
        {withRequests.map((g) => (
          <div key={g.stage} id={stageAnchor(g.stage)} className="scroll-mt-28">
            <StageRequestList group={g} focusId={focus.requestId} title={`${g.name} · ${g.short}`} />
          </div>
        ))}
      </div>
    </Panel>
  );
}

function TaskRow({ task, canAssign }: { task: PlanTaskView; canAssign: boolean }) {
  const firm = useFirm();
  const owner = task.assignee ? firm.person(task.assignee) : undefined;
  const support = task.supportPeople.map((id) => firm.person(id)?.first ?? id).join(", ");
  return (
    <li className={`glass-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3 py-2 ${ROW}`}>
      <span className="min-w-0 text-15 @2xl:col-auto">
        <span className={task.state === "done" ? "text-ink-soft" : "text-ink"}>{task.name}</span>
        {task.clientApproves && <span className="ml-1.5 glass-chip align-middle">Client</span>}
      </span>
      <span className="col-span-2 row-start-2 flex min-w-0 items-center gap-2 @2xl:col-span-1 @2xl:row-start-auto" title={support ? `With ${support}` : undefined}>
        {canAssign && task.state !== "done" ? (
          <OwnerSelect task={task} />
        ) : (
          <>
            <Initials name={owner?.name ?? "–"} />
            <span className="truncate text-15">{owner?.first ?? "–"}</span>
          </>
        )}
      </span>
      <span className="figure hidden text-13 text-ink-soft @2xl:inline">{dateRangeWords(task.plannedStart, task.plannedEnd)}</span>
      <span className="col-start-2 row-start-1 flex items-center justify-end gap-1.5 @2xl:col-start-auto @2xl:row-start-auto @2xl:justify-start">
        <span className="figure text-13 text-ink-soft @2xl:hidden">{dateRangeWords(task.plannedStart, task.plannedEnd)}</span>
        <Chip c={taskChip(task)} />
      </span>
    </li>
  );
}

function OwnerSelect({ task }: { task: PlanTaskView }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const [choice, setChoice] = useState<PersonId | null>(null);
  const project = firm.project(task.projectId);
  const team = project ? teamFor(project, task.manager) : [];
  const people = firm.people.filter((p) => (p.active && team.includes(p.id)) || p.id === task.assignee);
  const whatFor = (to: PersonId) => `${task.name} to ${firm.person(to)?.name ?? to}`;
  // Nobody else on the project for this role: the owner as plain text, no picker.
  if (people.length <= 1 && task.assignee) {
    const owner = firm.person(task.assignee);
    return (
      <>
        <Initials name={owner?.name ?? "–"} />
        <span className="truncate text-15">{owner?.first ?? "–"}</span>
      </>
    );
  }
  // While its pause runs, the select shows the new owner; on Cancel it goes back.
  const shown = choice && pause.pending?.what === whatFor(choice) ? choice : (task.assignee ?? "");

  return (
    <label className="block w-full min-w-0">
      <span className="sr-only">Owner of {task.name}</span>
      <select
        className="glass-field min-h-11 w-full cursor-pointer px-2 text-15 text-ink"
        value={shown}
        onChange={(e) => {
          const to = e.target.value as PersonId;
          if (!to || to === task.assignee) return;
          setChoice(to);
          const origin = e.currentTarget;
          pause.start({
            what: whatFor(to),
            origin,
            commit: () =>
              demo.record({
                kind: "plan.task-assigned",
                projectId: task.projectId,
                taskId: task.templateId,
                to,
                from: task.assignee ?? undefined,
                by: demo.actor("admin"),
              }),
          });
        }}
      >
        {!task.assignee && <option value="">–</option>}
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}

