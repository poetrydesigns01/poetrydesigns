/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowIcon } from "@/components/client-home/icons";
import { CLIENT_START_HREF, type GettingStarted, type StartTask, type StartTaskKey } from "@/lib/client-start";
import type { ProjectId } from "@/lib/firm-data";
import { StartProgress, TaskPanel } from "./start-bits";
import { StartDetails } from "./start-details";
import { StartDocuments } from "./start-documents";
import { StartMeeting } from "./start-meeting";

// A new client's "Getting started": the compact card on her home ("Getting started · 1 of 3
// done", gone once all three are done) and the three tasks on /client/start. The first task not
// done opens by itself, and the next opens when it is done, unless she has opened or closed one.

/** One short line under a task's title: where it stands. */
function statusOf(task: StartTask): string {
  switch (task.key) {
    case "details":
      return task.details.state === "confirmed" ? "Confirmed" : task.details.state === "changed" ? "Updated" : "Name, phone, email and address";
    case "meeting":
      return task.meeting ? task.meeting.clientWords : "At the office or on a video call";
    case "documents":
      return task.documents.complete ? "All sent" : `${task.documents.requiredDone} of ${task.documents.requiredCount} sent`;
  }
}

/** The home's card while a task is left: the count, three bars and the next task, one tap to the list. */
export function GettingStartedCard({ gs }: { gs: GettingStarted }) {
  if (!gs.show) return null;
  const next = gs.tasks.find((t) => !t.done);
  return (
    <Link
      href={CLIENT_START_HREF}
      className="glass group grid gap-3 p-5 transition-colors duration-150 hover:bg-white/60 sm:p-6"
      aria-label={`Getting started, ${gs.words}${next ? `. Next: ${next.title}` : ""}`}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="grid min-w-0">
          <span className="display text-22 text-ink">
            Getting started <span className="text-ink-soft">· {gs.words}</span>
          </span>
          {next && <span className="truncate text-15 text-ink-soft">Next: {next.title}</span>}
        </span>
        <span className="btn-glass grid size-11 shrink-0 place-items-center rounded-xl text-laterite" aria-hidden="true">
          <ArrowIcon />
        </span>
      </span>
      <StartProgress done={gs.done} total={gs.total} />
    </Link>
  );
}

/** The three tasks, each a panel that opens. */
export function GettingStartedTasks({ projectId, gs }: { projectId: ProjectId; gs: GettingStarted }) {
  // "auto": the first task not done is open. A tap on a title takes over from then on.
  const [chosen, setChosen] = useState<StartTaskKey | null | "auto">("auto");
  const open = chosen === "auto" ? (gs.tasks.find((t) => !t.done)?.key ?? null) : chosen;

  // When a task turns done its panel may close under the button that had focus. Focus then moves
  // to the next open task's title (else the finished one's), and a status line says what happened.
  const doneKeys = gs.tasks.filter((t) => t.done).map((t) => t.key).join(" ");
  const before = useRef(doneKeys);
  const live = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const was = new Set(before.current.split(" ").filter(Boolean));
    before.current = doneKeys;
    const finished = gs.tasks.find((t) => t.done && !was.has(t.key));
    if (!finished) return;
    const next = gs.tasks.find((t) => !t.done);
    if (live.current) live.current.textContent = `${finished.title} done.${next ? ` Next: ${next.title}.` : " All done."}`;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (lost) document.querySelector<HTMLButtonElement>(`[data-task-title="${open ?? finished.key}"]`)?.focus();
  }, [doneKeys, gs.tasks, open]);

  return (
    <>
      <p ref={live} role="status" className="sr-only" />
      <ol className="grid gap-3" aria-label="Getting started">
        {gs.tasks.map((task, i) => (
          <li key={task.key}>
            <TaskPanel
              n={i + 1}
              title={task.title}
              status={statusOf(task)}
              done={task.done}
              taskKey={task.key}
              open={open === task.key}
              onToggle={() => setChosen(open === task.key ? null : task.key)}
            >
              {task.key === "details" ? (
                <StartDetails projectId={projectId} details={task.details} />
              ) : task.key === "meeting" ? (
                <StartMeeting projectId={projectId} meeting={task.meeting} slots={task.slots} />
              ) : (
                <StartDocuments projectId={projectId} documents={task.documents} />
              )}
            </TaskPanel>
          </li>
        ))}
      </ol>
    </>
  );
}
