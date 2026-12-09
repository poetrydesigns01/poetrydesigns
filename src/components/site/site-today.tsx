/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { WaitingPanel } from "@/components/admin/today-desk";
import { useScope } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { taskActionFor } from "@/components/shared/task-action";
import type { AttentionItem } from "@/lib/desk";
import { useDemo, useFirm, useSeesSiteScores, useStoreReady, useViewer } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import type { ProjectId } from "@/lib/firm-data";
import type { StageBoard } from "@/lib/site-stages";
import { TODAY_LABEL } from "@/lib/staff-routes";
import { receiveDrawingId, todayItems } from "@/lib/today-count";
import { waitingHeadline } from "@/lib/words";
import { DrawingsToday, ReceiveButton } from "./drawings";
import { AwaitedPanel } from "./milestone";
import { ProgressPanel } from "./progress";
import { DeliveredButton } from "./rows";
import { Icon, PanelHead, ProgressBar, byUrgency, type IconName } from "./site-kit";
import {
  COMPLETE_ANCHOR,
  NoStage,
  ORDER_ANCHOR,
  PROGRESS_ANCHOR,
  STAGE_ANCHOR,
  StageHead,
  Stages,
  type StageScore,
} from "./stage-board";
import { CompleteStage } from "./stage-form";
import { OrderMaterials } from "./stage-order";
import { TaskCard } from "./task-card";
import "./site.css";

// The Project Manager's Today for the site whose card was picked. The stage board first: the
// ten stages, grey while locked, green for the one open stage, orange once complete (ten tiles
// from 768 px, a strip of ten dots on a phone). Then everything waiting on him here, a drawing
// to receive included with its Received button, so the list is exactly what the rail's Today
// counts. Then the open stage: its days, ordering its materials, its drawings and tasks, and
// marking it complete. At the side (below on a phone) the week's photos, due every Saturday.
// With no stage open it says why in a few words. The Project Manager sees his site engineers'
// delay scores; a site engineer sees due dates and days late. Who is on each site is on Projects.

/** How far the whole project has got, the figure its card on Projects shows, for the board. */
function ProjectMeter({ percent, words, board }: { percent: number; words: string; board: StageBoard }) {
  return (
    <div className="grid w-full gap-2">
      <div className="flex items-end justify-between gap-3">
        <p className="figure text-32 leading-none">
          {percent}
          <span className="text-17">%</span>
          <span className="sr-only"> complete</span>
        </p>
        <p className="lettering text-lime/75">
          {board.complete} of {board.stages.length} stages complete
        </p>
      </div>
      <ProgressBar value={percent} dark label={words} />
    </div>
  );
}

/** The three things done in an open stage, one tap each: they sit far apart on a phone. */
const JUMPS: { to: string; icon: IconName; label: string }[] = [
  { to: ORDER_ANCHOR, icon: "box", label: "Order" },
  { to: PROGRESS_ANCHOR, icon: "camera", label: "Photos" },
  { to: COMPLETE_ANCHOR, icon: "flag", label: "Complete" },
];

function JumpRow({ photosOwed }: { photosOwed: boolean }) {
  return (
    <nav aria-label="In this stage" className="grid grid-cols-3 gap-2 xl:hidden">
      {JUMPS.map((j) => (
        <a key={j.to} href={`#${j.to}`} className="btn btn-glass btn-jump">
          <Icon name={j.icon} />
          {j.label}
          {j.to === PROGRESS_ANCHOR && photosOwed && (
            <>
              <span aria-hidden="true" className="absolute top-2 right-2 size-2.5 rounded-full bg-brick" />
              <span className="sr-only">, due</span>
            </>
          )}
        </a>
      ))}
    </nav>
  );
}

export function SiteToday() {
  const demo = useDemo();
  const firm = useFirm();
  const me = useViewer("site");
  const scope = useScope("site");
  const tasksId = useId();
  // Scores are never in the first copy of the page: it is drawn before the tab knows who signed in.
  const ready = useStoreReady();
  const sees = useSeesSiteScores(me.id);
  // A site is looked at one at a time: the switch always names one (it falls back to a held site).
  const projectId: ProjectId | null = scope === "all" ? null : scope;
  // Only a site this person holds: a site engineer with none sees none.
  const project = projectId && firm.holdsProject(projectId, me.id) ? firm.project(projectId) : undefined;
  const board = project && projectId ? firm.stageBoard(projectId) : null;

  // What waits on him here, urgent first: exactly the rows the rail's Today counts (step 1), a
  // drawing to receive among them with its Received button. A row about this site's stage or
  // its photos goes to that part of this page.
  const waiting = (project && projectId ? todayItems(firm, "site", me.id, projectId) : []).map((item): AttentionItem => {
    if (item.projectId !== projectId) return item;
    if (/^stage(-open|-late)?:/.test(item.id)) return { ...item, href: `#${STAGE_ANCHOR}` };
    if (item.id.startsWith("photos:")) return { ...item, href: `#${PROGRESS_ANCHOR}` };
    return item;
  });
  // Answered in the row: a drawing to receive, his own task to hand in, a site engineer's to review, a delivery to mark.
  const rowAction = (item: AttentionItem) => {
    const drawingId = receiveDrawingId(item);
    if (drawingId) return <ReceiveButton drawingId={drawingId} person={me.id} />;
    if (item.id.startsWith("task:")) return taskActionFor(firm, item.id, me.id);
    if (item.id.startsWith("mr:") && item.action === "Mark delivered") {
      const request = firm.requests.find((r) => `mr:${r.no}` === item.id);
      return request ? <DeliveredButton request={request} person={me.id} /> : null;
    }
    return null;
  };

  // No site yet: one card saying who assigns the first one, read from the posts (step 1).
  if (!project || !projectId) {
    return (
      <div className="site-screen">
        <StaffBoard place={TODAY_LABEL} headline={waitingHeadline(0, firm.person(me.id)?.first ?? "")} chip={false} />
        <EmptyCard {...emptyProjects(firm, "site", me.id)} />
      </div>
    );
  }

  if (!board) {
    return (
      <div className="site-screen">
        <StaffBoard place={TODAY_LABEL} headline={project.name} />
        {waiting.length > 0 && <WaitingPanel items={waiting} action={rowAction} showProject={false} />}
        <DrawingsToday projectId={projectId} person={me.id} />
      </div>
    );
  }

  const open = board.open;
  const progress = firm.projectProgressView(projectId);
  const mayAct = demo.mayActOnSite(projectId, me.id);
  const weekly = firm.weeklyProgress(projectId);
  const site = firm.siteStage(projectId);
  // The open stage's site work, the most pressing first; design items for it stand under Awaited.
  const tasks = open && site && site.n === open.n ? site.tasks.filter((t) => t.track !== "design").sort(byUrgency) : [];
  // The site engineers on this site, with a delay score each, for the Project Manager and the admin only.
  const scores: StageScore[] | null =
    ready && sees
      ? project.team.engineers.flatMap((id) => {
          const person = firm.person(id);
          const score = id === me.id ? null : firm.siteScoreFor(me.id, id);
          return person && score ? [{ personId: id, first: person.first, score }] : [];
        })
      : null;

  return (
    <div className="site-screen">
      <StaffBoard
        place={TODAY_LABEL}
        headline={project.name}
        state={board.words}
        picture={<ProjectMeter percent={progress.percent} words={progress.completeWords} board={board} />}
      />

      <Stages board={board} />

      {open && mayAct && <JumpRow photosOwed={weekly.state === "due" || weekly.state === "late"} />}

      {waiting.length > 0 && <WaitingPanel items={waiting} action={rowAction} showProject={false} />}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div id={STAGE_ANCHOR} className="site-jump grid gap-4">
          {open ? <StageHead stage={open} scores={scores} /> : <NoStage board={board} />}

          {open && <OrderMaterials id={ORDER_ANCHOR} projectId={projectId} person={me.id} />}

          <DrawingsToday projectId={projectId} person={me.id} />

          {open && (
            <section className="grid gap-2" aria-labelledby={tasksId}>
              <div className="glass px-2 py-1 sm:px-3">
                <PanelHead id={tasksId} title="Tasks" icon="calendar" count={tasks.length}>
                  <Link href="/staff/site/tasks" className="link inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-15 text-ink">
                    All
                  </Link>
                </PanelHead>
              </div>
              {tasks.length === 0 ? (
                <p className="glass px-4 py-3 text-15 text-ink-soft">No tasks in this stage</p>
              ) : (
                <div className="grid gap-2">
                  {tasks.map((t) => (
                    <TaskCard key={t.id} task={t} person={me.id} />
                  ))}
                </div>
              )}
            </section>
          )}

          {open && <CompleteStage id={COMPLETE_ANCHOR} project={project} stage={open} tasks={tasks} person={me.id} />}
        </div>

        <div className="grid gap-4">
          <ProgressPanel id={PROGRESS_ANCHOR} projectId={projectId} person={me.id} />
          <AwaitedPanel projectId={projectId} />
        </div>
      </div>
    </div>
  );
}
