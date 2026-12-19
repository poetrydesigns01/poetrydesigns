/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { InboxSection, placeRows, WaitingRow } from "@/components/inbox/inbox-kit";
import { InstructionCard } from "@/components/inbox/instruction-card";
import { SendInstruction, type SendAsk } from "@/components/inbox/send-instruction";
import { projectsFor } from "@/components/register/project-switch";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { ScoreRing, scoreHref, timingOf, useShowsScores } from "@/components/score/score-kit";
import { EmptyCard } from "@/components/shared/empty-card";
import { asksForFile, HandInPanel, TaskRowAction } from "@/components/shared/task-action";
import { LogTime } from "@/components/tasks/log-time";
import { useFirm } from "@/lib/demo-store";
import { emptyPlace } from "@/lib/empty-words";
import { type ProjectId } from "@/lib/firm-data";
import { datePart, hours } from "@/lib/format";
import { ARCHITECT_PLACE_HREF } from "@/lib/staff-routes";
import { ARCHITECT_DRAWING_PREFIXES, ARCHITECT_REQUEST_PREFIXES } from "@/lib/today-count";
import { isOpen, taskChip, taskRank, useArchitect } from "./common";
import { ClientRequests, DrawingsToDo } from "./tasks-sections";
import { dayTime, Empty, IconArrow, IconChat, IconClock, IconUpload, Panel, rowBtn } from "./glass-ui";
import { thisWeek } from "@/lib/clock";

// The architect's Tasks (Poetry, 12 Dec, D14; one count rule, 14 Dec). The headline is the work
// waiting on him here, the same rows the rail's Tasks badge counts: the tasks set to him and his
// juniors' hand-ins to review, each handed in or reviewed in its row. Since 19 Dec it also holds
// what Drawings and My requests held (tasks-sections.tsx): the client requests (#requests) and
// the drawings to do (#drawings), each with its own rows of the badge. Then the orders the
// Project Manager sent on the houses he heads, which he may lift; "Sent by you": his
// instructions, stop / pause / hold orders and material changes with where each stands, and
// "Send instruction" (?send=1&project=&stage= opens it filled for a house and stage); his hours;
// and any older studio task still open.

export function ArchitectTasks() {
  // The address may open the send form, so it is read under its own boundary: the page still
  // draws before it is known.
  return (
    <Suspense fallback={<ArchitectTasksBody ask={null} />}>
      <ArchitectTasksFromAddress />
    </Suspense>
  );
}

function ArchitectTasksFromAddress() {
  const params = useSearchParams();
  const ask: SendAsk | null =
    params.get("send") === "1" ? { projectId: (params.get("project") ?? undefined) as ProjectId | undefined, n: Number(params.get("stage")) || undefined } : null;
  // A new address (the form opened from another link, or closed) starts the page afresh.
  return <ArchitectTasksBody key={params.toString()} ask={ask} />;
}

function ArchitectTasksBody({ ask }: { ask: SendAsk | null }) {
  const firm = useFirm();
  const pause = usePause();
  const me = useArchitect();
  const router = useRouter();
  const pathname = usePathname();
  const [form, setForm] = useState<SendAsk | null>(ask);
  const sees = useShowsScores(me.id);
  const [open, setOpen] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const inScope = (projectId: string) => me.scope === "all" || projectId === me.scope;
  // Only houses he holds now, as his Today and badges count them (heldRow): a house he was taken off is not his work.
  const held = new Set(firm.assignedProjects("architect", me.id).map((p) => p.id));

  // ---- The work waiting on him now: the rows the rail's Tasks badge counts, by section ----
  const rows = placeRows(firm, "architect", me.id, [ARCHITECT_PLACE_HREF.tasks], me.scope);
  const inRows = new Set(rows.map((r) => r.id));
  const startsWith = (prefixes: string[]) => (x: { id: string }) => prefixes.some((p) => x.id.startsWith(p));
  const requestRows = rows.filter(startsWith(ARCHITECT_REQUEST_PREFIXES));
  const drawingRows = rows.filter(startsWith(ARCHITECT_DRAWING_PREFIXES));
  const taskRows = rows.filter((x) => !requestRows.includes(x) && !drawingRows.includes(x));
  const holdsAny = firm.assignedProjects("architect", me.id).length > 0;

  // ---- Older studio tasks still open: handed in from their row (a task listed above is not listed again) ----
  const other = firm.tasks
    .filter((t) => t.person === me.id && t.kind === "work" && inScope(t.projectId) && (!t.projectId || held.has(t.projectId)))
    .filter((t) => t.status !== "accepted" || (t.acceptedAt && datePart(t.acceptedAt) >= thisWeek().from))
    .sort((a, b) => taskRank(a) - taskRank(b) || (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  const otherOpen = other.filter((t) => (isOpen(t) || t.status === "submitted") && !inRows.has(`task:${t.id}`));

  // ---- Orders in force on the houses he heads that someone else sent (the Project Manager's stop order): his to lift ----
  const headed = projectsFor("architect", me.id, firm).filter((p) => p.team.head === me.id && inScope(p.id));
  const toLift = headed.flatMap((p) => firm.instructions(p.id)).filter((x) => x.order && x.inForce && x.from !== me.id && firm.canLiftInstruction(x.id, me.id));

  // ---- Sent by him: his instructions and orders, and the houses he may send to ----
  const sent = firm.sentInstructions(me.id).filter((x) => inScope(x.projectId));
  const sentOpen = sent.filter((x) => x.open);
  const sentDone = sent.filter((x) => !x.open);
  // Only houses with someone on site to send to (one still in design has nobody yet).
  const houses = projectsFor("architect", me.id, firm).filter((p) => firm.canSendInstruction(p.id, me.id) && firm.instructionRecipients(p.id, me.id).length > 0);
  const sendOpen = form !== null && houses.length > 0;
  const closeSend = () => {
    setForm(null);
    if (ask) router.replace(pathname, { scroll: false });
  };
  const logged = firm.hoursThisWeek(me.id);
  // Senior architects see their score here; a junior their due dates and delays only.
  const score = sees ? firm.architectScoreFor(me.id, me.id) : null;
  const timing = timingOf(firm.drawingsBy(me.id));
  const send = houses.length > 0 && !sendOpen ? { label: "Send instruction", onClick: () => setForm({ projectId: me.scope === "all" ? undefined : me.scope }) } : undefined;

  const close = () => {
    if (pause.pending !== null) pause.cancel();
    setOpen(null);
  };

  // No project yet: one card that says who sets the first tasks.
  if (projectsFor("architect", me.id, firm).length === 0 && otherOpen.length === 0 && rows.length === 0 && sent.length === 0) {
    return (
      <>
        <StaffBoard place="Tasks" headline="Nothing waiting" chip={false} />
        <EmptyCard {...emptyPlace(firm, ARCHITECT_PLACE_HREF.tasks)} className="mt-6" />
      </>
    );
  }

  return (
    <>
      <StaffBoard place="Tasks" headline={rows.length > 0 ? `${rows.length} waiting on you` : "Nothing waiting"} primary={send} />
      <div className="mt-6 grid gap-4 lg:mt-8">
        {taskRows.length > 0 && (
          <InboxSection
            id="tasks-waiting"
            title="For you"
            icon="pencil"
            count={taskRows.length}
            rows={taskRows.map((item) => (
              <WaitingRow key={item.id} item={item} action={item.id.startsWith("task:") ? <TaskRowAction itemId={item.id} person={me.id} /> : undefined} />
            ))}
          />
        )}

        {(holdsAny || requestRows.length > 0) && <ClientRequests me={me.id} scope={me.scope} rows={requestRows} />}

        {(holdsAny || drawingRows.length > 0) && <DrawingsToDo me={me.id} scope={me.scope} rows={drawingRows} />}

        {toLift.length > 0 && (
          <Panel id="tasks-orders" title="Orders on your projects">
            <ul className="grid gap-3">
              {toLift.map((x) => (
                <InstructionCard key={x.id} x={x} me={me.id} />
              ))}
            </ul>
          </Panel>
        )}

        {(houses.length > 0 || sent.length > 0) && (
          <Panel id="sent-to-site" title="Sent by you">
            <div className="grid gap-3">
              {sendOpen && <SendInstruction by={me.id} houses={houses} ask={form} title="Send instruction" onClose={closeSend} />}
              {sentOpen.length === 0 ? (
                <Empty>Nothing open on site</Empty>
              ) : (
                <ul className="grid gap-3">
                  {sentOpen.map((x) => (
                    <InstructionCard key={x.id} x={x} me={me.id} sent />
                  ))}
                </ul>
              )}
              {sentDone.length > 0 && (
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-1 text-15 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    Done and lifted ({sentDone.length})
                  </summary>
                  <ul className="mt-2 grid gap-3">
                    {sentDone.map((x) => (
                      <InstructionCard key={x.id} x={x} me={me.id} sent />
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </Panel>
        )}

        <Panel
          id="tasks-hours"
          title="Hours"
          aside={
            <button
              type="button"
              className={rowBtn}
              aria-expanded={logging}
              onClick={() => {
                if (logging && pause.pending !== null) pause.cancel();
                setLogging(!logging);
              }}
            >
              <IconClock /> {logging ? "Close" : "Log hours"}
            </button>
          }
        >
          {logging ? (
            <div className="glass-inner p-3">
              <LogTime person={me.id} onDone={() => setLogging(false)} />
            </div>
          ) : (
            <p className="px-1 text-15 text-ink-soft">{logged > 0 ? `${hours(logged)} this week` : "None logged this week"}</p>
          )}
        </Panel>

        {score ? (
          <Link
            href={scoreHref(me.id)}
            className="glass grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3 hover:bg-white/60"
          >
            <ScoreRing score={score} size="sm" />
            <span className="grid min-w-0">
              <span className="text-15 font-semibold text-ink">Your score</span>
              <span className="truncate text-13 text-ink-soft">{`${score.bandWords} · speed ${score.speed}/60 · accuracy ${score.accuracy}/40`}</span>
            </span>
            <IconArrow />
          </Link>
        ) : (
          <Link href={scoreHref(me.id)} className="glass grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3 hover:bg-white/60">
            <span className="grid min-w-0">
              <span className="text-15 font-semibold text-ink">Due dates and delays</span>
              <span className="truncate text-13 text-ink-soft">
                {timing.counted === 0 ? "Nothing due yet" : `${timing.onTime} of ${timing.counted} on time`}
                {timing.lateNow > 0 && <span className="late-text">{` · ${timing.lateNow} late now`}</span>}
              </span>
            </span>
            <IconArrow />
          </Link>
        )}

        {otherOpen.length > 0 && (
          <section className="glass p-3 sm:p-4" aria-label="Other work">
            <button
              type="button"
              aria-expanded={showOther}
              onClick={() => setShowOther(!showOther)}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 text-left"
            >
              <span className="text-17 font-semibold text-ink">Other work</span>
              <span className="glass-chip">{otherOpen.length}</span>
            </button>
            {showOther && (
              <ul className="mt-2 grid grid-cols-1 gap-1">
                {otherOpen.map((t) => {
                  const chip = taskChip(t);
                  const expanded = open === t.id;
                  return (
                    <li key={t.id} className="glass-row px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div className="min-w-0 flex-[1_1_12rem]">
                          <p className="truncate text-15 font-semibold text-ink">{t.title}</p>
                          <p className="truncate text-13 text-ink-soft">
                            <Link href={`/staff/projects/${t.projectId}`} className="link">
                              {t.projectName}
                            </Link>
                            {t.dueAt ? ` · ${dayTime(t.dueAt)}` : ""}
                          </p>
                        </div>
                        <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
                        {isOpen(t) &&
                          (asksForFile(t) ? (
                            <button
                              type="button"
                              className={`${rowBtn} ml-auto`}
                              aria-expanded={expanded}
                              onClick={() => (expanded ? close() : setOpen(t.id))}
                            >
                              {expanded ? "Close" : (
                                <>
                                  <IconUpload /> Hand in
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="ml-auto">
                              <TaskRowAction itemId={`task:${t.id}`} person={me.id} />
                            </span>
                          ))}
                      </div>
                      {t.status === "revision" && t.note && (
                        <p className="mt-2 flex items-start gap-1.5 text-15 text-ink">
                          <IconChat className="mt-1 text-ink-soft" />
                          <q>{t.note}</q>
                        </p>
                      )}
                      {expanded && <HandInPanel task={t} person={me.id} onDone={() => setOpen(null)} className="glass-inner mt-2 p-3" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
