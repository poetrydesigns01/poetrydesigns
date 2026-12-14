/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { InboxSection, placeRows, SummaryBar, WaitingRow } from "@/components/inbox/inbox-kit";
import { InstructionCard } from "@/components/inbox/instruction-card";
import { SendInstruction, type SendAsk } from "@/components/inbox/send-instruction";
import { DropZone } from "@/components/register/drop-zone";
import { projectsFor } from "@/components/register/project-switch";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { DrawingRow } from "@/components/drawings/drawing-kit";
import { ScoreRing, scoreHref, timingOf, useShowsScores } from "@/components/score/score-kit";
import { EmptyCard } from "@/components/shared/empty-card";
import { TaskRowAction } from "@/components/shared/task-action";
import { LogTime } from "@/components/tasks/log-time";
import { DRAWING_HREF } from "@/lib/drawing-schedule";
import type { DrawingView } from "@/lib/drawings";
import { useDemo, useFirm } from "@/lib/demo-store";
import { emptyPlace, emptyProjects } from "@/lib/empty-words";
import type { TaskView } from "@/lib/firm";
import { type PersonId, type ProjectId } from "@/lib/firm-data";
import { datePart, hours } from "@/lib/format";
import { ARCHITECT_PLACE_HREF } from "@/lib/staff-routes";
import { isOpen, taskChip, taskRank, useArchitect } from "./common";
import { dayTime, Empty, IconArrow, IconChat, IconClock, IconUpload, Panel, rowBtn } from "./glass-ui";
import { thisWeek } from "@/lib/clock";

// The architect's Tasks (Poetry, 12 Dec, D14). On top, the summary: what waits on him, his
// drawings late or due, what is with the Project Manager, and what he sent to site still open.
// Then the task sheet as before: the work set to him one by one (the rows the rail's badge
// counts, handed in or reviewed in the row), each drawing he owes the site, by due date or by
// project, uploaded in its row with the file, what the Project Manager has still to accept, and
// any older studio task still open. Hours are logged from here too. Last, "Sent to site": his
// instructions, stop / pause / hold orders and material changes with where each stands, Lift for
// an order, and "Send to site" (?send=1&project=&stage= opens it filled for a house and stage).

/** Drawings due within this many days count as next. */
const SOON_DAYS = 14;

function HandIn({ task, person, onDone }: { task: TaskView; person: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const [files, setFiles] = useState<string[]>([]);
  const [error, setError] = useState("");
  const slug = task.title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 3)
    .join("-");

  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      <DropZone
        label={task.deliverable}
        samples={[`${slug}.pdf`, `${slug}-source.dwg`]}
        accept="pdf"
        chosen={files}
        onChoose={(next) => {
          setFiles(next);
          setError("");
        }}
      />
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary min-h-11 gap-1.5 px-4 text-15"
          aria-disabled={pause.pending !== null}
          onClick={(event) => {
            if (pause.pending !== null) return;
            if (files.length === 0) return setError("Choose the file");
            const { record } = demo;
            pause.start({
              what: `${task.title}, handed in`,
              origin: event.currentTarget,
              commit: () => {
                record({ kind: "task.submitted", taskId: task.id, note: files.join(", "), by: person });
                onDone();
              },
            });
          }}
        >
          <IconUpload /> Hand in
        </button>
        <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

type Group = { key: string; label: string; rows: DrawingView[] };

/** Started, not late, due within SOON_DAYS. A drawing whose stage has not started waits under Later. */
function isSoon(d: DrawingView): boolean {
  return !d.overdue && !d.correcting && d.clock !== "waiting" && d.daysToTarget <= SOON_DAYS;
}

/** By date: what is late or being corrected, the next two weeks, then later (and not started). */
function byDate(rows: DrawingView[]): Group[] {
  const now = rows.filter((d) => d.correcting || d.overdue);
  const soon = rows.filter((d) => !now.includes(d) && isSoon(d));
  const later = rows.filter((d) => !now.includes(d) && !soon.includes(d));
  return [
    { key: "now", label: "Late or to correct", rows: now },
    { key: "soon", label: "Next two weeks", rows: soon },
    { key: "later", label: "Later", rows: later },
  ].filter((g) => g.rows.length > 0);
}

/** By project, in the order their first drawing falls due. */
function byProject(rows: DrawingView[]): Group[] {
  const groups: Group[] = [];
  for (const d of rows) {
    const g = groups.find((x) => x.key === d.projectId);
    if (g) g.rows.push(d);
    else groups.push({ key: d.projectId, label: d.projectName, rows: [d] });
  }
  return groups;
}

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
  const [order, setOrder] = useState<"date" | "project">("date");
  const [showOther, setShowOther] = useState(false);
  const inScope = (projectId: string) => me.scope === "all" || projectId === me.scope;

  // ---- Drawings: the architect's tasks ----
  const drawings = firm.drawingTasksFor(me.id).filter((d) => inScope(d.projectId));
  const withEngineer = firm
    .drawingsBy(me.id)
    // A drawing being corrected is a task above, not waiting on the engineer.
    .filter((d) => inScope(d.projectId) && d.state === "uploaded" && !d.correcting)
    .sort((a, b) => (a.uploadedAt ?? "").localeCompare(b.uploadedAt ?? ""));
  const late = drawings.filter((d) => d.overdue || d.correcting).length;
  const soon = drawings.filter(isSoon).length;
  const groups = order === "date" ? byDate(drawings) : byProject(drawings);

  // ---- The work set to him (or his junior's to review) waiting now: the rows the rail's Tasks badge counts ----
  const rows = placeRows(firm, "architect", me.id, [ARCHITECT_PLACE_HREF.tasks], me.scope);
  const inRows = new Set(rows.map((r) => r.id));

  // ---- Older studio tasks still open: handed in from their row (a task listed above is not listed again) ----
  const other = firm.tasks
    .filter((t) => t.person === me.id && t.kind === "work" && inScope(t.projectId))
    .filter((t) => t.status !== "accepted" || (t.acceptedAt && datePart(t.acceptedAt) >= thisWeek().from))
    .sort((a, b) => taskRank(a) - taskRank(b) || (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  const otherOpen = other.filter((t) => (isOpen(t) || t.status === "submitted") && !inRows.has(`task:${t.id}`));

  // ---- Sent to site: his instructions and orders, and the houses he may send to ----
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

  const close = () => {
    if (pause.pending !== null) pause.cancel();
    setOpen(null);
  };

  // No project yet: one card that says who sends the first drawings.
  if (projectsFor("architect", me.id, firm).length === 0 && drawings.length === 0 && otherOpen.length === 0 && rows.length === 0 && sent.length === 0) {
    const empty = firm.isHeadArchitect(me.id) ? emptyProjects(firm, "architect", me.id) : emptyPlace(firm, DRAWING_HREF.architect);
    return (
      <>
        <StaffBoard place="Tasks" headline="No drawings to upload" chip={false} />
        <EmptyCard {...empty} className="mt-6" />
      </>
    );
  }

  return (
    <>
      <StaffBoard
        place="Tasks"
        headline={
          drawings.length === 0 ? "No drawings to upload" : `${drawings.length} ${drawings.length === 1 ? "drawing" : "drawings"} to upload`
        }
      />
      <div className="mt-6 grid gap-4 lg:mt-8">
        <SummaryBar
          label="Summary"
          empty="Nothing waiting"
          items={[
            { icon: "check", value: rows.length, words: "waiting on you", tone: rows.some((r) => r.tier === "urgent") ? "late" : "waiting", href: "#tasks-waiting" },
            { icon: "alert", value: late, words: "late or to correct", tone: "late", href: "#tasks-drawings" },
            { icon: "clock", value: soon, words: "next two weeks", tone: "waiting", href: "#tasks-drawings" },
            { icon: "check", value: withEngineer.length, words: "with the Project Manager", tone: "progress", href: "#tasks-with-pm" },
            { icon: "send", value: sentOpen.length, words: "sent to site, open", tone: "progress", href: "#sent-to-site" },
          ]}
        />

        {rows.length > 0 && (
          <InboxSection
            id="tasks-waiting"
            title="Your work"
            icon="pencil"
            count={rows.length}
            rows={rows.map((item) => (
              <WaitingRow key={item.id} item={item} action={item.id.startsWith("task:") ? <TaskRowAction itemId={item.id} person={me.id} /> : undefined} />
            ))}
          />
        )}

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

        <Panel
          id="tasks-drawings"
          title="Drawings"
          aside={
            <>
              {drawings.length > 1 && (
                <div role="group" aria-label="Order" className="glass-inner flex gap-1 rounded-full p-1">
                  {(["date", "project"] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={order === o}
                      onClick={() => setOrder(o)}
                      className="inline-flex min-h-11 items-center rounded-full px-3.5 text-15 text-ink hover:bg-white/60 aria-pressed:bg-rosewood aria-pressed:font-semibold aria-pressed:text-lime"
                    >
                      {o === "date" ? "By date" : "By project"}
                    </button>
                  ))}
                </div>
              )}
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
                {!logging && logged > 0 && <span className="figure text-13 text-ink-soft">{hours(logged)}</span>}
              </button>
            </>
          }
        >
          {logging && (
            <div className="glass-inner mb-3 p-3">
              <LogTime person={me.id} onDone={() => setLogging(false)} />
            </div>
          )}
          {drawings.length === 0 ? (
            <Empty>Nothing to upload</Empty>
          ) : (
            <div className="grid gap-3">
              {groups.map((g) => (
                <section key={g.key} aria-label={g.label} className="grid gap-1">
                  <h3 className="lettering px-1 text-ink-soft">{g.label}</h3>
                  <ul className="grid grid-cols-1 gap-1">
                    {g.rows.map((d) => (
                      <DrawingRow
                        key={d.id}
                        d={d}
                        me={me.id}
                        showProject={order === "date"}
                        href={DRAWING_HREF.drawing(d.projectId, d.id)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </Panel>

        {withEngineer.length > 0 && (
          <Panel id="tasks-with-pm" title="With the Project Manager">
            <ul className="grid grid-cols-1 gap-1">
              {withEngineer.map((d) => (
                <DrawingRow key={d.id} d={d} me={me.id} showProject href={DRAWING_HREF.drawing(d.projectId, d.id)} />
              ))}
            </ul>
          </Panel>
        )}

        {(houses.length > 0 || sent.length > 0) && (
          <Panel
            id="sent-to-site"
            title="Sent to site"
            aside={
              houses.length > 0 && !sendOpen ? (
                <button type="button" className={rowBtn} onClick={() => setForm({ projectId: me.scope === "all" ? undefined : me.scope })}>
                  Send to site
                </button>
              ) : undefined
            }
          >
            <div className="grid gap-3">
              {sendOpen && <SendInstruction by={me.id} houses={houses} ask={form} title="Send to site" onClose={closeSend} />}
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
                        {isOpen(t) && (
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
                        )}
                      </div>
                      {t.status === "revision" && t.note && (
                        <p className="mt-2 flex items-start gap-1.5 text-15 text-ink">
                          <IconChat className="mt-1 text-ink-soft" />
                          <q>{t.note}</q>
                        </p>
                      )}
                      {expanded && <HandIn task={t} person={me.id} onDone={() => setOpen(null)} />}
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
