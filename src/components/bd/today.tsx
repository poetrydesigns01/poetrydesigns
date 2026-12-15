/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePause } from "@/components/register/recording-pause";
import { Meter } from "@/components/admin/glass-kit";
import { dated, IconArrow, Panel, rowBtn } from "@/components/architect/glass-ui";
import { useScope } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { EmptyCard } from "@/components/shared/empty-card";
import { AttentionList } from "@/components/shared/attention-list";
import { taskActionFor } from "@/components/shared/task-action";
import { onboardRowAction } from "@/components/project/onboard-rows";
import { NpsScore } from "@/components/shared/nps-score";
import { ProjectPicture, ProjectTile } from "@/components/shared/project-tile";
import { DESK_HREF, replyWords, type AttentionItem, type NpsBand } from "@/lib/desk";
import { useDemo, useFirm } from "@/lib/demo-store";
import { addDays, formatDate } from "@/lib/format";
import type { Firm, ProjectView } from "@/lib/firm";
import type { Tone } from "@/lib/portal";
import type { ProjectCard } from "@/lib/projects-home";
import { projectTitle } from "@/lib/project-label";
import { HOME_HREF, HOME_LABEL } from "@/lib/staff-routes";
import { emptyProjects } from "@/lib/empty-words";
import { postFirst } from "@/lib/posts";
import { todayBoard } from "@/lib/today-count";
import { LIST_WORDS } from "@/lib/words";
import { firstNames, signInWords } from "./bd-words";
import { useActor, useMe } from "./prospect-bits";
import { clientPeopleOf } from "./client-invites";
import { BdTaskRow, bdTasksOf } from "./plan-panel";
import { AskFold, askRows, HeadApprovals, headApprovalRows } from "./approvals";
import { today } from "@/lib/clock";
import { seedRecords } from "@/lib/seed";

// BD Today, the second page: what a card on Projects opens. For one project it is that
// project's page: its picture, stage and progress, what waits on the person there, the business
// team's tasks on it and how its client feels. For all projects it is everything waiting on the
// person, urgent first, with the projects that need them and their clients' score (NPS). The
// Business Head's approvals (rates below the sheet, revised pricing) come first, answered in the
// row; an executive sees what she asked him and what came back, then her drafts. New leads and
// follow-ups are listed on Projects, so here they are one line that opens Under discussion.
// The board itself carries the way back to Projects (StaffBoard does, on every role's Today).

const BAND_TONE: Record<NpsBand, Tone> = { promoter: "done", passive: "waiting", detractor: "late" };

/**
 * "Resend" on a client's invitation not taken up: one press, then the pause. Each of the
 * project's clients who has an invite link and has not signed in gets it again (the same link);
 * a sample client invited before the record began is resent for the project.
 */
function ResendInvite({ item }: { item: AttentionItem }) {
  const demo = useDemo();
  const firm = useFirm();
  const actor = useActor();
  const pause = usePause();
  const projectId = item.projectId;
  if (!projectId) return null;
  const people = clientPeopleOf(firm, projectId);
  const waitingFor = people.map((person) => firm.inviteOf(person.id)).filter((invite) => !!invite && !invite.signedInAt);
  // Opened for an owner with no email: there is nothing to resend until her email is added.
  const draft = firm.draftOfProject(projectId);
  if (people.length === 0 && draft && !firm.project(projectId)?.clientEmail.trim())
    return (
      <Link href={`/staff/bd/onboard/${draft.id}`} className="btn btn-glass btn-sm">
        Add email
      </Link>
    );
  return (
    <button
      type="button"
      className="btn btn-glass btn-sm"
      aria-disabled={pause.pending !== null ? true : undefined}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { record, resendInvite } = demo;
        pause.start({
          verb: "Sending",
          what: `Invite for ${item.projectCode ?? item.projectName ?? "the client"}, sent again`,
          origin: event.currentTarget,
          commit: () => {
            if (waitingFor.length === 0) record({ kind: "invite.resent", projectId, by: actor });
            for (const invite of waitingFor) if (invite) resendInvite(invite.personId, actor);
          },
        });
      }}
    >
      Resend
    </button>
  );
}

/**
 * The lead rows of Today (new leads to call, follow-ups due) as one line: Projects lists them
 * one by one, so Today only counts them and opens Under discussion. The count is part of the
 * headline's figure, as the rows are part of the rail's.
 */
function LeadsLine({ rows }: { rows: AttentionItem[] }) {
  const firm = useFirm();
  if (rows.length === 0) return null;
  const fresh = rows.filter((x) => firm.prospect(x.id.replace(/^prospect:/, ""))?.isNew).length;
  const due = rows.length - fresh;
  const urgent = rows.filter((x) => x.tier === "urgent").length;
  const parts = [fresh > 0 ? `${fresh} new` : "", due > 0 ? `${due} ${due === 1 ? "follow-up" : "follow-ups"} due` : ""].filter(Boolean);
  return (
    <Link
      href={DESK_HREF.prospects}
      className="glass grid min-h-16 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-laterite"
    >
      <span className="glass-inner figure grid size-10 place-items-center text-17 text-ink" aria-hidden>
        {rows.length}
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate text-15 font-semibold text-ink">
          <span className="sr-only">{rows.length} </span>
          Your {rows.length === 1 ? "lead" : "leads"}
        </span>
        <span className="truncate text-13 text-ink-soft">{parts.join(" · ")}</span>
      </span>
      <span className="flex items-center gap-2">
        {urgent > 0 && <span className="glass-chip chip-late">{urgent} urgent</span>}
        <IconArrow className="text-ink-soft" />
      </span>
    </Link>
  );
}

/** One project at the head of its Today: the picture, where it stands, how far it has got, and its client. */
function ProjectBand({ card }: { card: ProjectCard }) {
  const p = card.project;
  return (
    <section aria-label={card.title} className="glass grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 p-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-5 sm:p-4">
      <ProjectPicture project={p} thumbnail={card.picture} />
      <div className="grid min-w-0 gap-2.5">
        <div className="grid min-w-0 gap-0.5">
          <p className="truncate text-17 font-semibold text-ink">{card.stageWords}</p>
          <p className="truncate text-13 text-ink-soft">{firstNames(p.clients)}</p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Meter value={card.percent / 100} tone={p.phase === "handed-over" ? "done" : "progress"} label={card.completeWords} />
          <span className="figure text-15 text-ink" aria-hidden>
            {card.completeWords}
          </span>
        </div>
        {card.markers.length > 0 && (
          <p className="flex flex-wrap gap-1.5">
            {card.markers.slice(0, 2).map((m) => (
              <StatusChip key={m.kind + m.words} tone={m.tone}>
                {m.words}
              </StatusChip>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * "Signed in 4 Dec.": the project's own sign-in day first (each house keeps its own), else the
 * first of its clients to sign in, else "Not signed in yet."
 */
function clientSignInWords(firm: Firm, p: ProjectView): string {
  if (p.clientSignedInOn) return signInWords(p);
  const days = clientPeopleOf(firm, p.id)
    .map((person) => firm.signedInOn(person.id, p.id))
    .filter((d): d is string => !!d)
    .sort();
  return days[0] ? `Signed in ${formatDate(days[0])}.` : signInWords(p);
}

/** How one project's client feels: the latest score, when it was given, and what has gone unanswered. */
/** The client's numbers to call: each owner's, else her sign-in's, else the one on the enquiry. */
function clientPhones(firm: Firm, p: ProjectView): { name: string; phone: string }[] {
  const ok = (phone: string | undefined) => (phone ?? "").replace(/\D/g, "").length >= 10;
  const owners = (p.owners ?? []).filter((o) => ok(o.phone)).map((o) => ({ name: o.name, phone: o.phone }));
  if (owners.length > 0) return owners;
  const people = clientPeopleOf(firm, p.id).filter((x) => ok(x.phone)).map((x) => ({ name: x.name, phone: x.phone ?? "" }));
  if (people.length > 0) return people;
  const phone = seedRecords().projectPhones[p.id];
  return ok(phone) ? [{ name: p.clients[0] ?? "Client", phone }] : [];
}

function ClientPanel({ card, unanswered }: { card: ProjectCard; unanswered: number }) {
  const firm = useFirm();
  const p = card.project;
  const latest = firm.npsForProject(p.id).latest;
  return (
    <section className="glass-dark grid gap-4 p-5" aria-label="Client">
      <div className="flex items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <p className="lettering text-lime/75">Client score</p>
          {latest ? (
            <p className="flex items-baseline gap-2">
              <span className={`figure text-32 ${latest.band === "detractor" ? "late-text" : ""}`}>{latest.score}</span>
              <span className="text-13 text-lime/75">of 10</span>
            </p>
          ) : (
            <p className="display text-22">No score yet</p>
          )}
        </div>
        {latest && (
          <StatusChip tone={BAND_TONE[latest.band]}>
            {latest.point} · {dated(latest.at)}
          </StatusChip>
        )}
      </div>
      {latest?.comment && <p className="line-clamp-3 text-15 text-lime/90">{latest.comment}</p>}
      {/* Who the client is stands in the band above; here, only what is owed to them. */}
      {/* Open escalations are rows in Waiting on you; here, only the messages owed to the client. */}
      <dl className="grid grid-cols-2 gap-2 border-t border-lime/15 pt-3">
        <div className="grid gap-0.5">
          <dt className="lettering text-lime/75">Unanswered</dt>
          <dd className={`figure text-17 ${unanswered > 0 ? "late-text" : ""}`}>{unanswered}</dd>
        </div>
      </dl>
      <p className="text-13 text-lime/75">{clientSignInWords(firm, p)}</p>
      {/* The rows say "Call": the numbers to call are here, one tap each. */}
      {clientPhones(firm, p).map((o) => (
        <a key={`${o.name}-${o.phone}`} href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className="btn btn-glass min-h-11 justify-self-start px-4 text-15">
          Call {o.name.split(/\s+/)[0]} · {o.phone}
        </a>
      ))}
    </section>
  );
}

export function BdToday() {
  const firm = useFirm();
  const meId = useMe();
  const scope = useScope("bd");
  // One project: the card picked on Projects (the same figures its card showed). Null under all projects.
  const card = scope === "all" ? null : firm.projectCard("bd", meId, scope);

  // The rows the rail's Today figure counts, and the headline over them (step 1, D1): a lead
  // has no project, so it shows under all projects only. Every counted row is shown inside
  // "Waiting on you": the approvals, the leads folded to one line, and the rest.
  const board = todayBoard(firm, "bd", meId, scope);
  const { items } = board;

  // The Business Head answers approvals in the row; an executive's answers from him fold to one line.
  const head = firm.isBusinessHead(meId);
  const headRows = head ? headApprovalRows(firm, items, scope) : [];
  const asks = head ? [] : askRows(firm, meId, items, scope);
  const shown = new Set<string>(headRows.map((r) => r.id));
  // Leads are listed one by one on Projects: here they fold into one line.
  const leads = items.filter((x) => x.kind === "prospect");
  const waiting = items.filter((x) => !shown.has(x.id) && x.kind !== "prospect");

  // Plan tasks the business team supports (sign-up, design brief, approvals), open and started
  // or starting within two weeks: on the clients the person holds, or on the one project open.
  const soon = addDays(today(), 14);
  const bdTasks = firm.projects
    .filter((p) => p.phase !== "draft" && (card ? p.id === card.projectId : firm.advisorOf(p.id) === meId))
    .flatMap((p) => bdTasksOf(firm, p.id).map((task) => ({ ...task, project: projectTitle(p, "bd") })))
    .filter((x) => x.t.state !== "done" && x.t.plannedStart <= soon)
    .sort((a, b) => b.t.daysLate - a.t.daysLate || a.t.plannedStart.localeCompare(b.t.plannedStart));

  // Urgent first (step 1, D6): whichever of the three blocks holds an urgent row comes first.
  const isUrgent = (x: { tier: string }) => x.tier === "urgent";
  const blocks = [
    { key: "approvals", urgent: headRows.some(isUrgent), node: <HeadApprovals key="approvals" rows={headRows} me={meId} group /> },
    {
      key: "rows",
      urgent: waiting.some(isUrgent),
      node:
        waiting.length > 0 ? (
          <AttentionList
            key="rows"
            items={waiting}
            label={LIST_WORDS.staff}
            showProject={!card}
            projectWords="code"
            action={(item) =>
              onboardRowAction(firm, item, meId) ?? (item.id.startsWith("invite:") ? <ResendInvite item={item} /> : taskActionFor(firm, item.id, meId))
            }
          />
        ) : null,
    },
    { key: "leads", urgent: leads.some(isUrgent), node: <LeadsLine key="leads" rows={leads} /> },
  ].sort((a, b) => Number(b.urgent) - Number(a.urgent));

  const list = (
    <>
      <section className="grid gap-2" aria-labelledby="bd-waiting">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 id="bd-waiting" className="flex items-center gap-2 text-17 font-semibold text-ink">
            {LIST_WORDS.staff}
            {board.count > 0 && (
              <span className="figure inline-grid h-6 min-w-6 place-items-center rounded-full bg-ink/10 px-2 text-13 text-ink">{board.count}</span>
            )}
          </h2>
          {board.state && <span className="glass-chip chip-late">{board.state}</span>}
        </div>
        {board.count === 0 ? <p className="glass p-4 text-15 text-ink-soft">Nothing waiting</p> : blocks.map((b) => b.node)}
      </section>

      {!head && <AskFold rows={asks} headFirst={postFirst(firm, "businessHead")} />}

      {bdTasks.length > 0 && (
        <Panel title="Business team">
          <ul className="grid grid-cols-1 gap-1">
            {bdTasks.slice(0, 5).map((task) => (
              <BdTaskRow key={task.t.id} task={task} project={card ? undefined : task.project} />
            ))}
          </ul>
        </Panel>
      )}
    </>
  );

  // ---- One project: its own page ----
  if (card) {
    const waitingWords = board.count === 0 ? "Nothing waiting on you" : `${board.count} waiting on you`;
    return (
      <>
        <StaffBoard
          place="Today"
          headline={card.title}
          state={board.state ? `${waitingWords} · ${board.state}` : waitingWords}
          primary={{ label: "Open project", href: DESK_HREF.project(card.projectId) }}
        />
        <div className="mt-6 grid gap-4 lg:mt-8">
          <ProjectBand card={card} />
          <div className="grid items-start gap-4 min-[1200px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div className="grid min-w-0 gap-4">{list}</div>
            <div className="grid min-w-0 gap-4">
              <ClientPanel card={card} unanswered={items.filter((x) => x.kind === "message").length} />
            </div>
          </div>
        </div>
      </>
    );
  }

  // ---- All projects ----
  // A person who holds no project and has nothing waiting: one card saying where clients come from.
  if (board.count === 0 && firm.projectCards("bd", meId).length === 0) {
    return (
      <>
        <StaffBoard place="Today" headline={board.headline} />
        <div className="mt-6 grid gap-4 lg:mt-8">
          <EmptyCard {...emptyProjects(firm, "bd", meId)} />
        </div>
      </>
    );
  }

  const projects = firm.projectsNeedingAttention(meId);
  const nps = firm.npsForPerson(meId);
  const engagement = firm.engagement(meId);

  return (
    <>
      <StaffBoard
        place="Today"
        headline={board.headline}
        state={board.state || undefined}
        primary={{ label: "New enquiry", href: `${DESK_HREF.prospects}/new` }}
      />
      <div className="mt-6 grid gap-4 lg:mt-8">
        <div className="grid items-start gap-4 min-[1200px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="grid min-w-0 gap-4">{list}</div>

          <div className="grid min-w-0 gap-4">
            {/* Shown once a client has answered: with no answers it would be all dashes. Open escalations are rows in Waiting on you. */}
            {nps.count > 0 && (
              <section className="glass-dark grid gap-4 p-5" aria-label="Relationships">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid gap-1">
                    <p className="lettering text-lime/75">Client score</p>
                    <NpsScore
                      value={nps.nps}
                      count={nps.count}
                      promoters={nps.promoters}
                      passives={nps.passives}
                      detractors={nps.detractors}
                      size="lg"
                      dark
                    />
                  </div>
                  <span className="text-13 text-lime/75">{engagement.clients} clients</span>
                </div>
                <dl className="grid grid-cols-2 gap-2 border-t border-lime/15 pt-3">
                  <div className="grid gap-0.5">
                    <dt className="lettering text-lime/75">Reply</dt>
                    <dd className="figure text-17">{replyWords(engagement.medianReplyHours)}</dd>
                  </div>
                  <div className="grid gap-0.5">
                    <dt className="lettering text-lime/75">Unanswered</dt>
                    <dd className={`figure text-17 ${engagement.unanswered > 0 ? "late-text" : ""}`}>{engagement.unanswered}</dd>
                  </div>
                </dl>
              </section>
            )}

            {projects.length > 0 && (
              <Panel
                title={LIST_WORDS.late}
                aside={
                  <Link href={HOME_HREF.bd} className={rowBtn}>
                    {HOME_LABEL} <IconArrow />
                  </Link>
                }
              >
                <ul className="grid grid-cols-1 gap-1">
                  {projects.slice(0, 5).map((x) => (
                    <li key={x.projectId}>
                      <ProjectTile
                        project={x.project}
                        size="row"
                        showStage={false}
                        badge={x.reasons.slice(0, 2).map((r) => (
                          <StatusChip key={r.kind + r.words} tone={r.tone}>
                            {r.words}
                          </StatusChip>
                        ))}
                      />
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
