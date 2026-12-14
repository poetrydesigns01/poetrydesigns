/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { Panel } from "@/components/architect/glass-ui";
import { useArchitect } from "@/components/architect/common";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { NotFoundCard } from "@/components/shared/not-found-card";
import { useTabTitle } from "@/components/shared/tab-title";
import { useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { DrawingTimes, ScoreCard, ScoreDrawings, ScoreFlags, scoreHref, TimingCard, useShowsScores } from "./score-kit";

// One architect's page: the drawing score with its parts, the drawings that count on it and
// the flags from site. The Head Architect opens anyone's; every other senior architect their
// own. A junior architect never sees a score: their own page shows their due dates and delays,
// and anyone else's is closed to them.

export function ArchitectScorePage({ person }: { person: PersonId }) {
  const firm = useFirm();
  const me = useArchitect();
  const sees = useShowsScores(me.id);
  const p = firm.person(person);
  useTabTitle(p?.role === "architect" ? p.name : null, "Drawings");
  const head = sees && firm.isHeadArchitect(me.id);
  const back = head || me.senior ? { label: "Team", href: "/staff/architect/team" } : { label: "Today", href: "/staff/architect" };

  if (!p || p.role !== "architect") {
    return <NotFoundCard place="Team" words="This architect is not in the portal" back={back} />;
  }
  if (!head && me.id !== person) {
    return (
      <>
        <StaffBoard place="Team" headline={sees ? "Only your own score" : "Only your own drawings"} chip={false} back={back} />
        <div className="glass mt-6 p-4">
          <Link href={scoreHref(me.id)} className="btn btn-glass min-h-11 px-4 text-15">
            {sees ? "Your score" : "Your drawings"}
          </Link>
        </div>
      </>
    );
  }

  const open = firm.drawingTasksFor(person);

  // A junior architect: due dates and delays only.
  if (!sees) {
    return (
      <>
        <StaffBoard place="Team" headline="Your drawings" chip={false} back={back} />
        <div className="mt-6 grid gap-4 lg:mt-8">
          <TimingCard
            person={person}
            aside={open.length > 0 ? <StatusChip tone="waiting">{`${open.length} to upload`}</StatusChip> : undefined}
          />
          <Panel title="Due dates">
            <DrawingTimes person={person} limit={12} />
          </Panel>
        </div>
      </>
    );
  }

  const status = firm.architectStatus.find((s) => s.personId === person);
  return (
    <>
      <StaffBoard place="Team" headline={me.id === person ? "Your score" : p.name} chip={false} back={back} />
      <div className="mt-6 grid gap-4 lg:mt-8">
        <ScoreCard
          person={person}
          title={me.id === person ? "Drawing score" : `${p.first}'s drawing score`}
          aside={
            status && (
              <div className="grid justify-items-start gap-1 sm:justify-items-end">
                <StatusChip tone={status.status === "green" ? "done" : "late"}>{status.status === "green" ? "On track" : "Flag"}</StatusChip>
                {status.reasons.slice(0, 2).map((r) => (
                  <span key={r} className="text-13 text-ink-soft">
                    {r}
                  </span>
                ))}
              </div>
            )
          }
        />
        <div className="grid items-start gap-4 min-[1200px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Drawings counted">
            <ScoreDrawings person={person} />
          </Panel>
          <div className="grid gap-4">
            <Panel title="Flags from site">
              <ScoreFlags person={person} />
            </Panel>
            <Panel title="To upload" aside={open.length > 0 ? <StatusChip tone="waiting">{String(open.length)}</StatusChip> : undefined}>
              {open.length === 0 ? (
                <p className="px-1 py-3 text-15 text-ink-soft">Nothing open</p>
              ) : (
                <ul className="grid gap-1">
                  {open.slice(0, 6).map((d) => (
                    <li key={d.id} className="glass-row flex min-h-12 items-center gap-3 px-3 py-2">
                      <span className="glass-chip figure w-16 shrink-0 justify-center">{d.sheet}</span>
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-15 text-ink">{d.title}</span>
                        <span className="truncate text-13 text-ink-soft">{`${d.projectName} · ${d.timelineWords}`}</span>
                      </span>
                      <StatusChip tone={d.tone} className="shrink-0">
                        {d.statusWords}
                      </StatusChip>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
