/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useId, useRef, useState, type ReactNode } from "react";
import { viewerIdOf } from "@/components/register/project-switch";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { ThumbnailUpload } from "@/components/shared/thumbnail-upload";
import { AddRunningProjectButton, RunningProjectScreen } from "@/components/running-project/running-project";
import { sessionPersonOf, useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectId, StaffRole } from "@/lib/firm-data";
import { DELEGATE_PROBLEM_WORDS } from "@/lib/hierarchy";
import type { ProjectCard } from "@/lib/projects-home";
import { HOME_HREF, HOME_LABEL } from "@/lib/staff-routes";
import { AssignDialog, type AssignPick } from "./assign-dialog";
import { AllProjectsTile, AssignFoot, ProjectCardTile } from "./project-card";

// The first page after signing in, the same for every staff role: the projects the person
// holds, as pictures to pick from. A card sets the role's project and opens where its href says:
// the project screen for the site and the architects (Poetry, 12 Dec), Today for the rest. The
// board says how much waits on the person, by first name (the same count as the "All projects"
// card and the rail's Today badge); business development's says its new leads and follow-ups,
// which are listed above the cards (`lead`), never "waiting". With no project yet the page shows
// one card saying who sends the work (lib/empty-words.ts). The head of a line hands a
// project down from its card. The admin and business development can also set the pictures.
// Everything shown is firm.projectsHome(role, person); this file only lays it out.
//
// The Business Head also brings in houses Poetry is already designing or building (S7): "Add a
// running project" beside "Your projects" opens the admin builder's screen in place of the page
// (`?add=running`, the same address the admin's Projects page uses).

type HomeProps = {
  role: StaffRole;
  /** What stands between the board and the cards: business development's leads. */
  lead?: ReactNode;
  /** What follows the cards: the admin's profit view. */
  below?: ReactNode;
  /** One button beside "Your projects". */
  add?: ReactNode;
};

/** The running-project screen's address on business development's Projects page. */
const BD_ADD_RUNNING = `${HOME_HREF.bd}?add=running`;

export function ProjectsHome(props: HomeProps) {
  if (props.role !== "bd") return <ProjectsHomeBody {...props} />;
  // The address is read under its own boundary, so the page still draws before it is known.
  return (
    <Suspense fallback={<ProjectsHomeBody {...props} />}>
      <BdProjectsHome {...props} />
    </Suspense>
  );
}

/** Business development's page: the Business Head can add a running project from it. */
function BdProjectsHome(props: HomeProps) {
  const demo = useDemo();
  const firm = useFirm();
  const params = useSearchParams();
  const person = viewerIdOf("bd", demo.session);
  const head = firm.isBusinessHead(person);
  if (head && params.get("add") === "running") return <RunningProjectScreen backHref={HOME_HREF.bd} />;
  return <ProjectsHomeBody {...props} add={head ? <AddRunningProjectButton href={BD_ADD_RUNNING} /> : props.add} />;
}

function ProjectsHomeBody({ role, lead, below, add }: HomeProps) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const headId = useId();
  const person = viewerIdOf(role, demo.session);
  const home = firm.projectsHome(role, person);
  const [pictures, setPictures] = useState(false);
  const [assigning, setAssigning] = useState<ProjectId | null>(null);
  const [said, setSaid] = useState<{ words: string; ok: boolean } | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const mayPicture = (role === "admin" || role === "bd") && home.cards.length > 0;
  const showPictures = pictures && mayPicture;
  const waiting = pause.pending !== null;
  // Whether this tab may act as the head of a line at all: signed in as the viewer or as the
  // admin, or not signed in. It is demo.mayDelegate's own test, read from the hook's session so
  // the server's drawing and the tab's first pass agree; the press and the writer ask
  // demo.mayDelegate itself.
  const signedIn = sessionPersonOf(demo.session);
  const headTab = !signedIn || signedIn === person || firm.person(signedIn)?.role === "admin";
  // The card under the Assign sheet; it closes by itself if the project leaves the person's list.
  const sheet = home.cards.find((card) => card.projectId === assigning) ?? null;

  const assign = (card: ProjectCard, picks: AssignPick[]) => {
    setAssigning(null);
    setSaid(null);
    const { delegateProject } = demo;
    pause.start({
      what: `${card.title}, assigned`,
      origin: opener.current,
      commit: () => {
        const results = picks.map((pick) => delegateProject(card.projectId, pick.people, person, pick.line));
        setSaid({
          words: results.map((r) => (r.ok ? r.words : DELEGATE_PROBLEM_WORDS[r.reason])).join(" "),
          ok: results.every((r) => r.ok),
        });
      },
    });
  };

  // Two across on a phone, three from 768 px, four beside the rail from 1280 px, five from
  // 1600 px. Someone with one or two tiles gets them larger instead of a thin row of small ones.
  const tiles = home.cards.length + (home.all ? 1 : 0);
  const columns =
    tiles === 1
      ? "max-w-sm grid-cols-1"
      : tiles === 2
        ? "max-w-3xl grid-cols-2"
        : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4 min-[1600px]:grid-cols-5";

  return (
    <>
      <StaffBoard place={HOME_LABEL} headline={home.headline} state={home.state || undefined} chip={false} />

      <div className="mt-6 grid gap-5 lg:mt-8">
        {lead}

        <section aria-labelledby={headId} className="grid gap-3">
          <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-1">
            <h2 id={headId} className="flex items-center gap-2 text-17 font-semibold text-ink">
              {showPictures ? "Pictures" : "Your projects"}
              {home.cards.length > 0 && (
                <span className="figure inline-grid h-6 min-w-6 place-items-center rounded-full bg-ink/10 px-2 text-13 text-ink">{home.cards.length}</span>
              )}
            </h2>
            {(mayPicture || add) && (
              <span className="flex flex-wrap items-center gap-2">
                {add}
                {mayPicture && (
                  <button type="button" className="btn btn-glass min-h-11 px-4 text-15" aria-pressed={showPictures} onClick={() => setPictures((v) => !v)}>
                    {showPictures ? "Done" : "Pictures"}
                  </button>
                )}
              </span>
            )}
          </header>

          {home.cards.length === 0 ? (
            // Nobody gives this person a project yet: who sends the work, and at most one button.
            <EmptyCard {...(home.empty ?? { words: "No projects yet" })} headingLevel={3} />
          ) : showPictures ? (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {home.cards.map((card) => (
                <li key={card.projectId} className="glass grid min-w-0 gap-3 p-3">
                  <p className="grid min-w-0 gap-0.5 px-1">
                    <span className="truncate text-15 font-semibold text-ink">{card.title}</span>
                    {card.sub && <span className="lettering truncate text-ink-soft">{card.sub}</span>}
                  </p>
                  <ThumbnailUpload projectId={card.projectId} by={person} />
                </li>
              ))}
            </ul>
          ) : (
            <ul className={`grid gap-x-3 gap-y-4 md:gap-x-4 ${columns}`}>
              {home.cards.map((card) => (
                <li key={card.projectId} className="min-w-0">
                  <ProjectCardTile
                    card={card}
                    onPick={() => demo.setScope(role, card.projectId)}
                    foot={
                      card.canDelegate && headTab ? (
                        <AssignFoot
                          card={card}
                          disabled={waiting}
                          onAssign={(origin) => {
                            if (!demo.mayDelegate(card.projectId, person)) return;
                            opener.current = origin;
                            setSaid(null);
                            setAssigning(card.projectId);
                          }}
                        />
                      ) : undefined
                    }
                  />
                </li>
              ))}
              {home.all && (
                <li className="min-w-0">
                  <AllProjectsTile all={home.all} cards={home.cards} onPick={() => demo.setScope(role, "all")} />
                </li>
              )}
            </ul>
          )}

          {/* What an assignment did, as the record says it. Always here, so it is announced. */}
          <div role="status" aria-live="polite">
            {said && <p className={`glass px-4 py-2.5 text-15 ${said.ok ? "text-ink" : "late-text"}`}>{said.words}</p>}
          </div>
        </section>

        {below}
      </div>

      <AssignDialog card={sheet} person={person} onClose={() => setAssigning(null)} onSubmit={assign} />
    </>
  );
}
