/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Icon, Initials, Panel } from "@/components/admin/glass-kit";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import { postHolderId, type PersonId, type ProjectId } from "@/lib/firm-data";
import type { Tone } from "@/lib/portal";
import { mondayOf, type PlanStageView, type PlanTaskView } from "@/lib/workflow-plan";
import { WORKFLOW_TASKS, type WorkflowRole } from "@/lib/workflow-template";
import { dateRangeWords, daysLateText, daysText } from "@/lib/words";
import { Gantt, GanttKey, projectGantt } from "./gantt";
import { today as clockToday } from "@/lib/clock";

// The pieces of a project's plan, used by its stages (role-project/project-stages.tsx; Poetry,
// 19 Dec: the Stages tab is gone and the stages stand down the project's own page): the week
// chart (stages, instalments, today, extra days in brick), generating the plan from the workflow
// template when a project has none (the admin), and a plan task's row with its owner (the admin
// gives a task to someone else from its owner cell), dates and status.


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

// ---- The chart ----

/** The week chart; the instalments' slim rows only for a viewer who sees money. */
export function PlanChart({ projectId, money }: { projectId: ProjectId; money: boolean }) {
  const firm = useFirm();
  const timeline = firm.timeline(projectId);
  if (!timeline) return null;
  const chart = projectGantt(timeline);
  const { cols, today } = chart;
  const rows = money ? chart.rows : chart.rows.filter((r) => !r.slim);
  const todayCol = today >= 0 ? cols[today] : undefined;
  return (
    <Panel
      title="Week by week"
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
            ...(money ? [{ tone: "waiting" as const, words: "Held for payment" }] : []),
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

export function GeneratePlan({ projectId, signedOn }: { projectId: ProjectId; signedOn?: string }) {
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

export function planStageChip(s: PlanStageView): { words: string; tone: Tone | null } {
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

export function Chip({ c }: { c: { words: string; tone: Tone | null } }) {
  return c.tone ? <StatusChip tone={c.tone}>{c.words}</StatusChip> : <span className="glass-chip">{c.words}</span>;
}

// The columns follow the list's width, not the window's: beside the chat panel the main column is narrow.
const ROW = "@2xl:grid-cols-[minmax(0,1fr)_12rem_5.5rem_7rem]";

/** One plan task: its name, owner (the admin may give it to someone else), dates and where it stands. */
export function TaskRow({ task, canAssign }: { task: PlanTaskView; canAssign: boolean }) {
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

