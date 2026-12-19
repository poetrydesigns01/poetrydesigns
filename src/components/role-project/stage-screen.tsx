/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { DrawingRow } from "@/components/drawings/drawing-kit";
import { StageBuying } from "@/components/finance/stage-buying";
import { StageMoney } from "@/components/finance/stage-money";
import { InstructionCard } from "@/components/inbox/instruction-card";
import { useProjectViewer } from "@/components/project/viewer";
import { StatusChip } from "@/components/register/status-chip";
import { ProgressPanel } from "@/components/site/progress";
import { Icon, ProgressBar, byUrgency, taskTone, type IconName } from "@/components/site/site-kit";
import type { Tone } from "@/lib/portal";
import { CompleteStage, ReopenStage } from "@/components/site/stage-form";
import { OrderMaterials, StageRequests } from "@/components/site/stage-order";
import { TaskCard } from "@/components/site/task-card";
import { useDemo, useFirm, useSessionPerson, useStoreReady } from "@/lib/demo-store";
import type { PersonId, ProjectId, StaffRole } from "@/lib/firm-data";
import type { InstructionView } from "@/lib/instructions";
import { financeSide } from "@/lib/posts";
import { stageMoneyOf } from "@/lib/stage-money";
import type { SiteTaskView } from "@/lib/portal";
import { drawingAnchor, PROJECT_HREF, STAGE_SECTION } from "@/lib/project-routes";
import type { SiteChangeView } from "@/lib/site-changes";
import { ARCHITECT_PLACE_HREF, ARCHITECT_SEND_HREF, SITE_SEND_HREF, instructionAnchor } from "@/lib/staff-routes";
import { AskArchitect } from "./ask-architect";
import { INSTRUCTION_ICON, holdLine, useLocationHash, whenWords } from "./role-kit";

// One construction stage's own screen (Poetry, 12 Dec, D6): /staff/projects/<id>/stage/<n>. The
// same screen for the site engineer, the Project Manager and the architect; the office reads
// it too. One level down from the project screen; the project's head card above it holds the
// way back to the project.
//
//   - The stage: its work, how far it has got and its clock in words (no money) and, in red, the
//     customer delay. A held stage says why in a banner that opens the client change or Tasks.
//     The drawings line (red "2 of 5 drawings not issued", green "Drawings issued · 4 Dec") is
//     the Drawings row's own line, below.
//   - Then its parts as three evenly spaced tabs (Poetry, 19 Dec), each with one line of how it
//     stands: Drawings (each drawing with its own actions and questions), Order material in the
//     centre (the open stage's Regular and Add-ons, the house's Project Manager's check, and
//     every order of the stage with its steps), and Work (this stage's photos on top, then the
//     tasks with their material requests, the instructions, holds and questions, and its client
//     changes). The address's #part picks the tab (#drawings, #materials, #work; a drawing,
//     a request or an instruction opens its own); by default the site opens the open stage on
//     Order material, everyone else on Work.
//   - A site engineer sees a held stage as the head card alone: a grey "On hold", "Ask the
//     architect for details." and Ask the architect. The Project Manager keeps the hold's detail.
//   - At the foot, for the site: "Ask the architect" (audit F41) and Complete stage.
//
// The architect sees the same parts without the site's actions, and "Send instruction to site".
//
// Finance and the admin (Poetry, 19 Dec: money in and out and the requests moved into each
// stage) read any stage, locked ones too, as Money · Requests · Drawings, and the admin also
// Work: the instalment, the green signal and the bills on Money (#money), the checked requests
// with Mark seen, Link PO and Mark delivered on Requests (#requests, or a request's own anchor).
// The accountant opens on Money, procurement on Requests.

type Part = { id: string; label: string; icon: IconName; status: string; tone: Tone };

/** The tab an address's #part lies in: a tab itself, a drawing's row, a request, an instruction's card, the photos, Complete stage. */
function tabOfHash(hash: string, office = false): string | null {
  if (!hash) return null;
  if (office) {
    if (hash === STAGE_SECTION.money || hash.startsWith("signal-")) return STAGE_SECTION.money;
    if (hash === STAGE_SECTION.requests || hash === STAGE_SECTION.materials || hash === STAGE_SECTION.order || hash.startsWith("request-")) return STAGE_SECTION.requests;
  }
  if (hash === STAGE_SECTION.drawings || hash.startsWith("drawing-")) return STAGE_SECTION.drawings;
  if (hash === STAGE_SECTION.materials || hash === STAGE_SECTION.order || hash.startsWith("request-")) return STAGE_SECTION.materials;
  if (hash === STAGE_SECTION.work || hash === STAGE_SECTION.photos || hash.startsWith(instructionAnchor("")) || hash === "complete") return STAGE_SECTION.work;
  return null;
}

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
  // A write is recorded as whoever signed in (the admin on someone's screen too); with nobody signed in, as the screen is seen.
  const actor = useSessionPerson() ?? me;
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
  if (!screen) {
    return (
      <div className="site-screen">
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
  const instructions = screen.instructions.filter((i) => i.kind !== "change" && i.kind !== "question");
  // The site's questions to the architect on this stage (F41): answered and closed here.
  const questions = screen.instructions.filter((i) => i.kind === "question" && i.state !== "lifted");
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
  const barTone = row.state === "complete" ? "done" : held || row.late ? "late" : "progress";
  // One line for each part's row.
  const weekly = firm.weeklyProgress(projectId);
  const posted = weekly.entries.filter((x) => x.stage === n);
  const owed = open && (weekly.state === "due" || weekly.state === "late");
  const photoStatus = owed || (open && weekly.state === "upcoming") ? weekly.dueWords : posted[0] ? `Last posted ${whenWords(posted[0].at)}` : "None yet";
  // In the site's own status words (F54): "on its way" only with an order out and not yet in;
  // the rest as My requests says them ("1 requested", "1 accepted").
  const live = screen.requests.filter((r) => !r.queued && r.siteStatus !== "received");
  const coming = live.length;
  const onWay = live.filter((r) => r.pos.some((po) => !po.receivedAt)).length;
  const otherWords = [...new Set(live.filter((r) => !r.pos.some((po) => !po.receivedAt)).map((r) => r.siteStatusWords))].map(
    (words) => `${live.filter((r) => !r.pos.some((po) => !po.receivedAt) && r.siteStatusWords === words).length} ${words.toLowerCase()}`,
  );
  const materialStatus =
    screen.requests.length === 0
      ? "Nothing requested"
      : coming > 0
        ? [onWay > 0 ? `${onWay} on ${onWay === 1 ? "its" : "their"} way` : "", ...otherWords].filter(Boolean).join(" · ")
        : "All received";
  const asked = questions.filter((q) => q.state === "new").length;
  const answered = questions.filter((q) => q.state === "done").length;
  const workBits = [
    row.state !== "design" && row.state !== "locked" ? `${screen.percent}%` : "",
    held ? "On hold" : "",
    asked > 0 ? `${asked} ${asked === 1 ? "question" : "questions"} asked` : "",
    answered > 0 ? `${answered} answered` : "",
  ].filter(Boolean);
  const drawingTone: Tone = screen.drawingsLine.state === "issued" ? "done" : screen.drawingsLine.state === "not-issued" ? "late" : "locked";
  // Three tabs (Poetry, 19 Dec), evenly spaced, Order material in the centre. The address's
  // #part picks one; by default the site opens the open stage on Order material, else Work.
  const tabs: Part[] = [
    { id: STAGE_SECTION.drawings, label: "Drawings", icon: "sheet", status: `${screen.drawingsLine.words}${screen.drawingsLine.flagged > 0 ? ` · ${screen.drawingsLine.flagged} flagged` : ""}`, tone: drawingTone },
    { id: STAGE_SECTION.materials, label: "Order material", icon: "box", status: materialStatus, tone: coming > 0 ? "progress" : screen.requests.length > 0 ? "done" : "locked" },
    { id: STAGE_SECTION.work, label: "Work", icon: "hammer", status: [photoStatus, ...workBits].filter(Boolean).join(" · ") || "Nothing yet", tone: asked > 0 ? "waiting" : barTone },
  ];
  // Finance and the admin: Money · Requests · Drawings, the admin also Work (Poetry, 19 Dec).
  const office = role === "finance" || role === "admin";
  if (office) {
    const money = stageMoneyOf(firm, projectId, n);
    const waiting = screen.requests.filter((r) => r.siteStatus !== "received" && r.siteStatus !== "returned").length;
    tabs.splice(
      0,
      tabs.length,
      { id: STAGE_SECTION.money, label: "Money", icon: "rupee", status: money.stateWords, tone: money.tone },
      {
        id: STAGE_SECTION.requests,
        label: "Requests",
        icon: "box",
        status: money.requestWords.replace(/^Requests: /, "") || (screen.requests.length > 0 ? `${screen.requests.length} · ${waiting > 0 ? `${waiting} open` : "all in"}` : "None yet"),
        tone: money.requests.escalated > 0 ? "late" : money.requests.toOrder > 0 ? "waiting" : "done",
      },
      tabs[0],
      ...(role === "admin" ? [tabs[2]] : []),
    );
  }
  const side = financeSide(firm.person(me));
  const picked =
    tabOfHash(hash, office) ?? (office ? (side === "procurement" ? STAGE_SECTION.requests : STAGE_SECTION.money) : site && open ? STAGE_SECTION.materials : STAGE_SECTION.work);
  // A site engineer sees a held stage as "On hold" only: no reason, no tabs, no change links (19 Dec).
  const engineerHeld = site && !screen.viewer.projectManager && !!held;

  return (
    <div className="site-screen @container">
      <section className="glass-strong grid gap-3 p-4 sm:p-5" aria-labelledby={`${ids}-title`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="lettering text-ink-soft">Stage {n} of 10</p>
          <span className="inline-flex items-center gap-1.5 text-15 font-semibold text-ink">
            <span className="role-dot" data-tone={engineerHeld ? "locked" : row.tone}>
              <Icon name={engineerHeld ? "pause" : row.icon} className="size-4" />
            </span>
            {engineerHeld ? "On hold" : row.words}
          </span>
        </div>
        <h2 id={`${ids}-title`} className="text-22 font-semibold leading-tight text-ink">
          {row.work}
        </h2>
        {engineerHeld ? (
          <p className="text-15 text-ink-soft">Ask the architect for details.</p>
        ) : row.state !== "design" ? (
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
        {!engineerHeld && screen.customerDelay.days > 0 && (
          <p className="role-line" data-tone="late">
            <Icon name="pause" className="size-4.5" />
            {screen.customerDelay.words}
          </p>
        )}
      </section>

      {held && !engineerHeld && (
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

      {engineerHeld ? null : (
        <>
          <nav aria-label={`Stage ${n}`} className="glass rounded-3xl p-1">
            <ul className="flex gap-1" role="tablist">
              {tabs.map((t) => (
                <li key={t.id} className="flex min-w-0 flex-1 basis-0" role="presentation">
                  <a
                    href={`#${t.id}`}
                    role="tab"
                    aria-selected={picked === t.id}
                    aria-controls={`${ids}-${t.id}`}
                    className="grid min-h-12 w-full content-center justify-items-center gap-0.5 rounded-full px-2 py-1 text-center text-ink hover:bg-white/60 aria-selected:bg-rosewood aria-selected:text-lime"
                  >
                    <span className="inline-flex items-center gap-1.5 text-15 font-semibold leading-tight">
                      <Icon name={t.icon} className="size-4 max-[420px]:hidden" />
                      {t.label}
                    </span>
                    <span className="max-w-full truncate text-13 leading-tight opacity-80 max-sm:hidden">{t.status}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {picked === STAGE_SECTION.drawings && (
            <section id={`${ids}-drawings`} role="tabpanel" className="glass grid gap-2 p-2 sm:p-3" aria-label="Drawings">
              {screen.drawings.length > 0 ? (
                <ul className="grid gap-1.5">
                  {screen.drawings.map((d) => (
                    <DrawingRow key={d.id} d={d} me={me} anchor focused={hash === drawingAnchor(d.id)} />
                  ))}
                </ul>
              ) : (
                <p className="px-2 text-15 text-ink-soft">No drawings for this stage</p>
              )}
              <Link href={PROJECT_HREF.drawings(projectId)} className="link inline-flex min-h-11 items-center gap-1.5 justify-self-end px-2 text-15 text-ink">
                All drawings
                <Icon name="chevron" className="size-4 -rotate-90" />
              </Link>
            </section>
          )}

          {office && picked === STAGE_SECTION.money && (
            <div id={`${ids}-money`} role="tabpanel" className="grid gap-2">
              <StageMoney projectId={projectId} n={n} person={actor} />
            </div>
          )}

          {office && picked === STAGE_SECTION.requests && (
            <div id={`${ids}-requests`} role="tabpanel" className="grid gap-2">
              <StageBuying projectId={projectId} n={n} person={actor} focus={hash} />
            </div>
          )}

          {picked === STAGE_SECTION.materials && (
            <div id={`${ids}-materials`} role="tabpanel" className="grid gap-2">
              {open && screen.mayOrder ? (
                <OrderMaterials projectId={projectId} person={me} n={n} focus={hash} />
              ) : (
                <section className="glass grid gap-2 p-2 sm:p-3" aria-label="Material ordered">
                  <StageRequests requests={screen.requests} stage={n} person={me} focus={hash} />
                </section>
              )}
            </div>
          )}

          {picked === STAGE_SECTION.work && (
            <section id={`${ids}-work`} role="tabpanel" className="grid gap-2" aria-label="Work">
              {/* The photos head the work (19 Dec): this stage's uploads, the newest large. */}
              <div id={STAGE_SECTION.photos} className="site-jump">
                <ProgressPanel projectId={projectId} person={me} n={n} bare />
              </div>
              {send && (
                <Link href={send.href} className="btn btn-glass min-h-11 gap-2 justify-self-start px-4 text-15">
                  <Icon name="send" className="size-4.5" />
                  {send.label}
                </Link>
              )}

              {questions.length > 0 && (
                <ul className="grid gap-2" aria-label="Questions to the architect">
                  {questions.map((q) => (
                    <InstructionCard key={q.id} x={q} me={me} showHouse={false} />
                  ))}
                </ul>
              )}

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
                      <TaskCard key={t.id} task={t} person={me} requests={screen.requests.filter((r) => r.taskId === t.id)} />
                    ))}
                  </div>
                ) : (
                  <ul className="grid gap-1.5" aria-label="Tasks">
                    {tasks.map((t) => (
                      <TaskLine key={t.id} task={t} />
                    ))}
                  </ul>
                ))}
            </section>
          )}
        </>
      )}

      {/* The foot, for the site: a question to the architect (F41), then Complete stage. */}
      {site && <AskArchitect projectId={projectId} n={n} by={me} />}

      {open && mayAct && stage && !engineerHeld && picked === STAGE_SECTION.work && (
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

      {stage?.state === "complete" && screen.mayReopen && <ReopenStage projectId={projectId} projectName={project.name} n={n} person={me} />}
    </div>
  );
}
