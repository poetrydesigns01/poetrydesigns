/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { ReactNode } from "react";
import { Empty, Initials, Panel } from "@/components/admin/glass-kit";
import { StatusChip } from "@/components/register/status-chip";
import { useShowsSiteScores } from "@/components/score/score-kit";
import { useFirm, useSeesSignIns } from "@/lib/demo-store";
import { SITE_ROLE_WORDS, type Person, type ProjectId } from "@/lib/firm-data";
import { LINE_WORDS } from "@/lib/hierarchy";
import { sessionWords, signInChipWords, SESSIONS_SHOWN } from "@/lib/sign-ins";
import { useProjectViewer } from "./viewer";
import "./site-progress.css";

// The site team on one project: the house's Project Manager (projectManagerOf), and under him the
// site engineers he has put on this one. Where the site stands (its stage and the stage's
// clock) sits beside the title. The delay score shows as a chip only to those who may see it:
// the Project Manager and the admin, never a site engineer, an architect or anyone else; the
// site's own project page leaves it out (`scores`). Each site engineer's sign-ins (Poetry, 19
// Dec) show as a chip, "In today 08:12" or "Last in 17 Dec", to the house's Project Manager and
// the admin only; the row unfolds to the last five ("Wed 17 Dec · 08:21 – 18:04").

export function ProjectSiteTeam({ projectId, scores = true }: { projectId: ProjectId; scores?: boolean }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const showScores = useShowsSiteScores(viewer.id) && scores;
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;

  // The house's Project Manager: its named manager, else a Project Manager on it, else the post's first.
  const manager = firm.person(firm.projectManagerOf(projectId) ?? "");
  const engineers = p.team.engineers
    .filter((id) => !firm.isProjectManager(id))
    .map((id) => firm.person(id))
    .filter((person): person is Person => person !== undefined);
  const board = firm.stageBoard(projectId);
  const open = board?.open ?? null;

  const score = (person: Person) => {
    if (!showScores) return null;
    const s = firm.siteScoreFor(viewer.id, person.id);
    if (!s || s.sites === 0) return null;
    return (
      <StatusChip tone={s.tone}>
        Delays <span className="figure">{s.score}</span>
        <span className="sr-only"> of 100, {s.bandWords}</span>
      </StatusChip>
    );
  };

  return (
    <Panel
      title={SITE_ROLE_WORDS.team}
      aside={
        open ? (
          <StatusChip tone={open.late ? "late" : "progress"}>
            {open.name} · {open.clockWords}
          </StatusChip>
        ) : undefined
      }
    >
      <ul className="grid gap-1">
        {manager && (
          <li className="glass-row flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
            <Initials name={manager.name} />
            <span className="min-w-32 flex-1 truncate text-15 font-semibold">{manager.name}</span>
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              {score(manager)}
              <span className="glass-chip shrink-0">{SITE_ROLE_WORDS.role}</span>
            </span>
          </li>
        )}
        {engineers.map((person) => (
          <li key={person.id} className={manager ? "site-team-under" : undefined}>
            {manager && (
              <svg
                viewBox="0 0 20 20"
                className="size-5 justify-self-center text-ink-soft"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M6 3v7.5h9M11.5 7l3.5 3.5-3.5 3.5" />
              </svg>
            )}
            <EngineerRow person={person} manager={manager} projectId={projectId} viewer={viewer.id} score={score(person)} />
          </li>
        ))}
      </ul>
      {engineers.length === 0 && <Empty>{LINE_WORDS.site.none}</Empty>}
    </Panel>
  );
}

/** One site engineer: his name and title, and for the house's Project Manager and the admin his sign-ins, unfolding to the last five. */
function EngineerRow({
  person,
  manager,
  projectId,
  viewer,
  score,
}: {
  person: Person;
  manager: Person | undefined;
  projectId: ProjectId;
  viewer: string;
  score: ReactNode;
}) {
  const firm = useFirm();
  const sees = useSeesSignIns(viewer, person.id, projectId);
  const sessions = sees ? firm.signInsOf(person.id) : [];
  const head = (
    <>
      <Initials name={person.name} />
      <span className="grid min-w-32 flex-1">
        <span className="truncate text-15 font-semibold">{person.name}</span>
        {manager && <span className="truncate text-13 text-ink-soft">Under {manager.first}</span>}
      </span>
      <span className="flex flex-wrap items-center justify-end gap-1.5">
        {score}
        {sees && <StatusChip tone={firm.signedInToday(person.id) ? "done" : "waiting"}>{signInChipWords(sessions, firm.today)}</StatusChip>}
        <span className="glass-chip shrink-0">{SITE_ROLE_WORDS.engineer}</span>
      </span>
    </>
  );
  if (!sees) return <div className="glass-row flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">{head}</div>;
  return (
    <details className="glass-row">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">{head}</summary>
      <ul className="grid gap-0.5 px-3 pb-2.5 text-13 text-ink-soft" aria-label={`${person.first}'s last sign-ins`}>
        {sessions.length === 0 ? <li>Not signed in yet</li> : sessions.slice(0, SESSIONS_SHOWN).map((s) => <li key={s.at}>{sessionWords(s)}</li>)}
      </ul>
    </details>
  );
}
