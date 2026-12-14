/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { DrawingRow } from "@/components/drawings/drawing-kit";
import { useProjectViewer } from "@/components/project/viewer";
import { StatusChip } from "@/components/register/status-chip";
import { ProgressPanel } from "@/components/site/progress";
import { Icon, PanelHead, ProgressBar, byUrgency, taskTone, type IconName } from "@/components/site/site-kit";
import { CompleteStage } from "@/components/site/stage-form";
import { OrderMaterials, StageRequests } from "@/components/site/stage-order";
import { TaskCard } from "@/components/site/task-card";
import { useDemo, useFirm, useStoreReady } from "@/lib/demo-store";
import type { PersonId, ProjectId, StaffRole } from "@/lib/firm-data";
import type { InstructionView } from "@/lib/instructions";
import type { SiteTaskView } from "@/lib/portal";
import { projectTitle } from "@/lib/project-label";
import { drawingAnchor, PROJECT_HREF, STAGE_SECTION } from "@/lib/project-routes";
import type { SiteChangeView } from "@/lib/site-changes";
import { ARCHITECT_PLACE_HREF, ARCHITECT_SEND_HREF, SITE_SEND_HREF, instructionAnchor } from "@/lib/staff-routes";
import { DrawingsLine, INSTRUCTION_ICON, holdLine, useLocationHash } from "./role-kit";

// One construction stage's own screen (Poetry, 12 Dec, D6): /staff/projects/<id>/stage/<n>. The
// same screen for the project engineer, the Project Manager and the architect; the office reads
// it too. One level down from the project screen, with the way back on top.
//
//   - The stage: its work, how far it has got and its clock in words (no money), the drawings
//     line (red "2 of 5 drawings not issued", green "Drawings issued · 4 Dec") and, in red, the
//     customer delay. A held stage says why in a banner that opens the client change or Tasks.
//   - Then its parts, one under another, with a jump row on a phone: Photos (this stage's
//     uploads, the newest large; site people on the open stage add photos and video), Drawings
//     (each drawing with its own actions and questions), Order (the open stage: one dropdown
//     of this stage's materials, then all materials) and Work (the stage's tasks, the
//     instructions and holds sent for it, its client changes and Complete stage).
//
// The architect sees the same parts without the site's actions, and "Send instruction to site".

type Part = { id: string; label: string; icon: IconName };

/**
 * Where an instruction opens for this viewer: the site's Tasks, the change for a client change's
 * hold, and the architect's "Sent to site" for one he sent himself. One another architect or the
 * Project Manager sent is not on his Tasks: it reads in place, here on its stage.
 */
function instructionHref(i: InstructionView, role: StaffRole, me: PersonId): string | null {
  if (i.kind === "change" && i.changeId && role !== "site") return PROJECT_HREF.change(i.projectId, i.changeId);
  if (role === "site") return i.href;
  if (role === "architect" && i.from === me) return `${ARCHITECT_PLACE_HREF.tasks}#${instructionAnchor(i.id)}`;
  return null;
}

/** A line that opens somewhere when it has an address, else reads in place. */
function RowLink({ href, children }: { href: string | null; children: ReactNode }) {
  const box = "glass-row flex min-h-14 items-center gap-3 px-3 py-2";
  return href ? (
    <Link href={href} className={box}>
      {children}
    </Link>
  ) : (
    <div className={box}>{children}</div>
  );
}

function InstructionLine({ i, role, me }: { i: InstructionView; role: StaffRole; me: PersonId }) {
  return (
    <RowLink href={instructionHref(i, role, me)}>
      <span className="role-dot" data-tone={i.tone}>
        <Icon name={INSTRUCTION_ICON[i.kind]} className="size-4" />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-15 font-semibold text-ink">{i.kindWords}</span>
        <span className="line-clamp-2 text-13 text-ink-soft">
          {i.text}
          {i.materialWords ? ` · ${i.materialWords}` : ""}
        </span>
        <span className="text-13 text-ink-soft">From {i.fromFirst}</span>
      </span>
      <StatusChip tone={i.tone}>{i.stateWords}</StatusChip>
    </RowLink>
  );
}

function ChangeLine({ c, site, hold }: { c: SiteChangeView; site: boolean; hold: InstructionView | undefined }) {
  // The site reads its own words, never an amount; the office the staff words (no amount either).
  const words = site ? c.siteWords : c.staffWords;
  return (
    <RowLink href={c.href}>
      <span className="role-dot" data-tone={c.open ? "late" : "done"}>
        <Icon name="pencil" className="size-4" />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-15 font-semibold text-ink">Client change · {c.what}</span>
        <span className="line-clamp-2 text-13 text-ink-soft">
          {c.where} · {words}
        </span>
        {c.open && c.holdWords && <span className="late-text text-13 font-semibold">{c.holdWords}</span>}
      </span>
      {site && hold ? <StatusChip tone={hold.tone}>{hold.stateWords}</StatusChip> : <StatusChip tone={c.tone}>{c.open ? "Open" : "Closed"}</StatusChip>}
    </RowLink>
  );
}

/** A site task read only (the architect, or a site person not on this house): its name and how far it has got. */
function TaskLine({ task }: { task: SiteTaskView }) {
  return (
    <li className="glass-row grid gap-1.5 px-3 py-2.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-15 font-semibold text-ink">{task.title}</span>
        <span className={`figure text-17 ${taskTone(task) === "late" ? "late-text" : "text-ink"}`}>
          {task.percent}
          <span className="text-13">%</span>
        </span>
      </span>
      <ProgressBar value={task.percent} tone={taskTone(task)} />
    </li>
  );
}

export function RoleStageScreen({ projectId, n }: { projectId: ProjectId; n: number }) {
  const firm = useFirm();
  const demo = useDemo();
  const viewer = useProjectViewer();
  const ready = useStoreReady();
  const hash = useLocationHash();
  const ids = useId();
  const scrolled = useRef(false);
  const me = viewer.id;
  const project = firm.project(projectId);
  const screen = project ? firm.stageScreen(projectId, n, me) : null;

  // A row or a notification may name a part or a drawing: once the tab's own records are drawn,
  // bring it into view (the browser's own jump may come before they are).
  useEffect(() => {
    if (!ready || scrolled.current || !hash) return;
    scrolled.current = true;
    document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, [ready, hash]);

  if (!project) return null;
  const back = { label: projectTitle(project, viewer.role), href: PROJECT_HREF.project(projectId) };
  if (!screen) {
    return (
      <div className="site-screen">
        <BackLink {...back} />
        <section className="glass grid justify-items-center gap-3 px-4 py-10 text-center" role="status">
          <p className="text-17 font-semibold text-ink">There is no stage {Number.isFinite(n) ? n : ""} here</p>
          <p className="text-15 text-ink-soft">A house has ten stages, 1 to 10.</p>
        </section>
      </div>
    );
  }

  const { row, stage } = screen;
  const role = viewer.role;
  const site = role === "site";
  const open = stage?.state === "open";
  const mayAct = site && demo.mayActOnSite(projectId, me);
  const tasks = screen.siteTasks ? screen.siteTasks.tasks.filter((t) => t.track !== "design").sort(byUrgency) : [];
  const instructions = screen.instructions.filter((i) => i.kind !== "change");
  const holdOf = (changeId: string) => screen.instructions.find((i) => i.kind === "change" && i.changeId === changeId);
  // What holds the stage: an open client change first, else an order in force.
  const heldBy = screen.changes.find((c) => c.open && c.holdBy !== null) ?? null;
  const order = heldBy ? null : (screen.instructions.find((i) => i.order && i.inForce && i.kind !== "change") ?? null);
  const held = holdLine(row);
  // Only a house with someone on its site to send to (a house in design has nobody yet).
  const recipients = firm.instructionRecipients(projectId, me).length > 0;
  const send =
    !recipients
      ? null
      : screen.maySend && role === "architect"
      ? { href: ARCHITECT_SEND_HREF(projectId, n), label: "Send instruction to site" }
      : screen.maySend && site && screen.viewer.projectManager
        ? { href: SITE_SEND_HREF(projectId, n), label: "Send to engineers" }
        : null;
  const hasOrder = open;
  const hasWork = open || instructions.length > 0 || screen.changes.length > 0 || send !== null;
  const parts: Part[] = [
    { id: STAGE_SECTION.photos, label: "Photos", icon: "camera" },
    { id: STAGE_SECTION.drawings, label: "Drawings", icon: "sheet" },
    ...(hasOrder ? [{ id: STAGE_SECTION.order, label: "Order", icon: "box" as const }] : []),
    ...(hasWork ? [{ id: STAGE_SECTION.work, label: "Work", icon: "hammer" as const }] : []),
  ];
  const barTone = row.state === "complete" ? "done" : held || row.late ? "late" : "progress";

  return (
    <div className="site-screen @container">
      <BackLink {...back} />

      <section className="glass-strong grid gap-3 p-4 sm:p-5" aria-labelledby={`${ids}-title`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="lettering text-ink-soft">Stage {n} of 10</p>
          <span className="inline-flex items-center gap-1.5 text-15 font-semibold text-ink">
            <span className="role-dot" data-tone={row.tone}>
              <Icon name={row.icon} className="size-4" />
            </span>
            {row.words}
          </span>
        </div>
        <h2 id={`${ids}-title`} className="text-22 font-semibold leading-tight text-ink">
          {row.work}
        </h2>
        {row.state !== "design" ? (
          <div className="grid gap-2">
            <div className="flex items-end justify-between gap-3">
              <span className="text-15 text-ink-soft">{screen.clockWords}</span>
              <span className="figure text-32 leading-none text-ink">
                {screen.percent}
                <span className="text-17">%</span>
              </span>
            </div>
            <ProgressBar value={screen.percent} tone={barTone} label={`Stage ${n}, ${screen.percent}% done`} />
          </div>
        ) : (
          <p className="text-15 text-ink-soft">The stages open after the design</p>
        )}
        <DrawingsLine line={screen.drawingsLine} href={`#${STAGE_SECTION.drawings}`} />
        {screen.customerDelay.days > 0 && (
          <p className="role-line" data-tone="late">
            <Icon name="pause" className="size-4.5" />
            {screen.customerDelay.words}
          </p>
        )}
      </section>

      {held && (
        <section className="glass-strong flex flex-wrap items-center gap-3 px-4 py-3" role="status" aria-label="On hold">
          <span className="role-dot size-11!" data-tone="late">
            <Icon name="pause" />
          </span>
          <div className="grid min-w-0 flex-1 basis-48 gap-0.5">
            <p className="late-text text-17 font-semibold">{row.holdWords || held}</p>
            {heldBy && (
              <p className="text-15 text-ink">
                {heldBy.what} · {site ? heldBy.siteWords : heldBy.staffWords}
              </p>
            )}
            {order && (
              <p className="text-15 text-ink">
                {order.kindWords} · {order.text}
              </p>
            )}
          </div>
          {heldBy && (
            <Link href={heldBy.href} className="btn btn-glass">
              See the change
            </Link>
          )}
          {order && instructionHref(order, role, me) && (
            <Link href={instructionHref(order, role, me) ?? ""} className="btn btn-glass">
              Open in Tasks
            </Link>
          )}
        </section>
      )}

      <nav aria-label="In this stage" className="grid gap-2 lg:hidden" style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}>
        {parts.map((part) => (
          <a key={part.id} href={`#${part.id}`} className="role-jump glass">
            <Icon name={part.icon} />
            {part.label}
          </a>
        ))}
      </nav>

      <ProgressPanel id={STAGE_SECTION.photos} projectId={projectId} person={me} n={n} />

      <section id={STAGE_SECTION.drawings} className="site-jump glass grid gap-2 p-2 sm:p-3" aria-labelledby={`${ids}-drawings`}>
        <PanelHead id={`${ids}-drawings`} title="Drawings" icon="sheet" count={screen.drawings.length || undefined}>
          <Link href={PROJECT_HREF.drawings(projectId)} className="link inline-flex min-h-11 items-center px-2 text-15 text-ink">
            All drawings
          </Link>
        </PanelHead>
        {screen.drawings.length === 0 ? (
          <p className="px-2 pb-1 text-15 text-ink-soft">No drawings for this stage</p>
        ) : (
          <ul className="grid gap-1.5">
            {screen.drawings.map((d) => (
              <DrawingRow key={d.id} d={d} me={me} anchor focused={hash === drawingAnchor(d.id)} />
            ))}
          </ul>
        )}
      </section>

      {hasOrder &&
        (screen.mayOrder ? (
          <OrderMaterials id={STAGE_SECTION.order} projectId={projectId} person={me} other={false} n={n} />
        ) : (
          <section id={STAGE_SECTION.order} className="site-jump glass grid gap-2 p-2 sm:p-3" aria-labelledby={`${ids}-order`}>
            <PanelHead id={`${ids}-order`} title="Materials ordered" icon="box" count={screen.requests.length || undefined} />
            <StageRequests requests={screen.requests} stage={n} hrefOf={site ? undefined : () => PROJECT_HREF.sheet(projectId)} />
          </section>
        ))}

      {hasWork && (
        <section id={STAGE_SECTION.work} className="site-jump grid gap-2" aria-labelledby={`${ids}-work`}>
          <div className="glass px-2 py-1 sm:px-3">
            <PanelHead id={`${ids}-work`} title="Work" icon="hammer" count={open && tasks.length > 0 ? tasks.length : undefined}>
              {send && (
                <Link href={send.href} className="link inline-flex min-h-11 items-center gap-1.5 px-2 text-15 text-ink">
                  <Icon name="send" className="size-4.5" />
                  {send.label}
                </Link>
              )}
            </PanelHead>
          </div>

          {(instructions.length > 0 || screen.changes.length > 0) && (
            <ul className="glass grid gap-1 p-1.5" aria-label="Instructions and client changes">
              {instructions.map((i) => (
                <li key={i.id} id={instructionAnchor(i.id)}>
                  <InstructionLine i={i} role={role} me={me} />
                </li>
              ))}
              {screen.changes.map((c) => (
                <li key={c.id}>
                  <ChangeLine c={c} site={site} hold={holdOf(c.id)} />
                </li>
              ))}
            </ul>
          )}

          {open &&
            (tasks.length === 0 ? (
              <p className="glass px-4 py-3 text-15 text-ink-soft">No tasks in this stage</p>
            ) : mayAct ? (
              <div className="grid gap-2">
                {tasks.map((t) => (
                  <TaskCard key={t.id} task={t} person={me} />
                ))}
              </div>
            ) : (
              <ul className="grid gap-1.5" aria-label="Tasks">
                {tasks.map((t) => (
                  <TaskLine key={t.id} task={t} />
                ))}
              </ul>
            ))}

          {open && mayAct && stage && (
            <CompleteStage
              id="complete"
              project={project}
              stage={stage}
              tasks={tasks}
              person={me}
              problem={screen.completeProblem}
              photosAnchor={STAGE_SECTION.photos}
            />
          )}
        </section>
      )}
    </div>
  );
}

function BackLink({ label, href }: { label: string; href: string }) {
  return (
    <Link href={href} className="link inline-flex min-h-11 items-center gap-1.5 justify-self-start px-1 text-15 text-ink">
      <Icon name="back" className="size-5" />
      {label}
    </Link>
  );
}
