/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { PhotoArt, type ChatPhoto } from "@/components/thread/photos";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";
import { datePart, shortWeekdayDate } from "@/lib/format";
import type { SiteTaskView } from "@/lib/portal";
import type { StageView } from "@/lib/site-stages";
import { GateBlock } from "./drawings";
import { Icon, PanelHead, type IconName } from "./site-kit";
import { PROGRESS_ANCHOR } from "./stage-board";
import { stageFigure, stageName } from "@/lib/words";

// Marking the open stage complete. The tile turns orange, the next instalment falls due, and
// the next stage opens by itself once finance records that instalment. One checklist: the
// instalment received, the work at 100%, the stage's photos posted, no work waiting on
// drawings. The photos are the ones already posted for the stage in Progress (the newest
// week's): nothing is picked again here. The button opens only when all are met, and asks once
// more before it records.

type Check = { key: string; icon: IconName; label: string; value: string; met: boolean; blocked?: boolean };

const REFUSED: Record<"not-allowed" | "not-open", string> = {
  "not-allowed": "This site is not yours to complete",
  "not-open": "This stage is not open",
};

function CheckTile({ check }: { check: Check }) {
  const tone = check.met ? "bg-kota/15 text-kota" : check.blocked ? "bg-ink/10 text-ink" : "bg-brass/15 text-brass-deep";
  return (
    <li className="glass-inner flex min-w-0 items-center gap-3 px-3 py-3">
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${tone}`}>
        <Icon name={check.met ? "check" : check.blocked ? "lock" : check.icon} />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="lettering text-ink-soft">{check.label}</span>
        <span className="truncate text-17 font-semibold text-ink">
          {check.value}
          <span className="sr-only">{check.met ? ", done" : ", not yet"}</span>
        </span>
      </span>
    </li>
  );
}

export function CompleteStage({
  project,
  stage,
  tasks,
  person,
  id,
}: {
  project: ProjectView;
  /** The site's open stage. */
  stage: StageView;
  /** The open stage's site tasks. */
  tasks: SiteTaskView[];
  person: PersonId;
  id?: string;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [noteError, setNoteError] = useState(false);
  const [refused, setRefused] = useState<keyof typeof REFUSED | null>(null);
  const yes = useRef<HTMLButtonElement>(null);

  // The confirm replaces the button that asked for it: keep the keyboard on it.
  useEffect(() => {
    if (confirming) yes.current?.focus();
  }, [confirming]);

  const n = stage.n;
  const may = demo.mayActOnSite(project.id, person);
  // The work is done when the week's photos say 100%, or when every task of the stage is finished.
  const tasksDone = tasks.length > 0 && tasks.every((t) => t.state === "done" || t.percent >= 100);
  const worked = stage.percent >= 100 || tasksDone;
  const busy = pause.pending !== null;
  // Work that cannot start until its drawings are uploaded and received here.
  const gated = tasks.filter((t) => t.gated);
  // The stage's own photos: the newest week posted for it, the device's photos first.
  const week = firm.weeklyProgress(project.id).entries.find((e) => e.stage === n) ?? null;
  const shots: ChatPhoto[] = week
    ? [...week.images.map((image): ChatPhoto => ({ type: "image", image })), ...week.photos.map((kind): ChatPhoto => ({ type: "sample", kind }))].slice(0, 3)
    : [];
  const postedOn = week ? shortWeekdayDate(datePart(week.at)) : "";

  const checks: Check[] = [
    { key: "pay", icon: "rupee", label: stage.payment.label, value: "Received", met: true },
    { key: "work", icon: "hammer", label: `${stageName(stage.n)} work`, value: stage.percent >= 100 || !tasksDone ? `${stage.percent}%` : "Tasks done", met: worked },
    { key: "photos", icon: "camera", label: "Photos", value: week ? `${week.photoCount} posted` : "None posted", met: week !== null },
    ...(gated.length > 0
      ? [{ key: "drawings", icon: "sheet" as const, label: "Drawings", value: `${gated.length} ${gated.length === 1 ? "task" : "tasks"} waiting`, met: false, blocked: true }]
      : []),
  ];
  const ready = checks.every((c) => c.met);
  // The first check not met says why the button is shut.
  const reason = gated.length > 0 ? "Waiting on drawings" : !worked ? `${stageFigure(stage.n, stage.percent)} done` : !week ? "Post this stage's photos first" : null;
  const canPick = worked && gated.length === 0;

  const ask = () => {
    if (!ready || busy) return;
    if (!note.trim()) return setNoteError(true);
    setNoteError(false);
    setRefused(null);
    setConfirming(true);
  };

  const confirm = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy || gated.length > 0) return;
    // No photos are named: the record takes the stage's newest week as the finished work.
    const input = { note: note.trim() };
    const { completeStage } = demo;
    pause.start({
      what: `Stage ${n} at ${project.name}, complete`,
      origin: event.currentTarget,
      commit: () => {
        const result = completeStage(project.id, n, input, person);
        setConfirming(false);
        if (!result.ok) return setRefused(result.reason);
        setNote("");
      },
    });
  };

  if (!may) return null;

  return (
    <section id={id} className="site-jump glass-strong grid gap-4 p-3 sm:p-4" aria-labelledby={`${ids}-title`}>
      <PanelHead id={`${ids}-title`} title={`Complete stage ${n}`} icon="flag" />

      <ul className={`grid gap-2 ${checks.length > 3 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`} aria-label="Checks">
        {checks.map((c) => (
          <CheckTile key={c.key} check={c} />
        ))}
      </ul>

      {gated.length > 0 && (
        <div className="grid gap-2">
          {gated.map((t) => (
            <div key={t.id} className="grid gap-1">
              <p className="px-1 text-15 font-semibold text-ink">{t.title}</p>
              <GateBlock gate={t.gate} person={person} />
            </div>
          ))}
        </div>
      )}

      {canPick && (
        <>
          {week ? (
            <div className="flex items-center gap-3">
              <ul className="grid w-40 shrink-0 grid-cols-3 gap-1.5" aria-label={`Photos posted ${postedOn}`}>
                {shots.map((photo, i) => (
                  <li key={`${photo.type}-${i}`} className="site-shot">
                    <PhotoArt photo={photo} from={`Photo ${i + 1}, ${postedOn}`} />
                  </li>
                ))}
              </ul>
              <p className="grid min-w-0 gap-0.5">
                <span className="text-15 font-semibold text-ink">Posted {postedOn}</span>
                <span className="text-13 text-ink-soft">
                  {week.photoCount} photos · {stageFigure(stage.n, week.percent)}
                </span>
              </p>
            </div>
          ) : (
            <a href={`#${PROGRESS_ANCHOR}`} className="btn btn-glass gap-2 justify-self-start">
              <Icon name="camera" />
              Post photos
            </a>
          )}

          <div>
            <label htmlFor={`${ids}-note`} className="sr-only">
              What was finished
            </label>
            <input
              id={`${ids}-note`}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setNoteError(false);
              }}
              placeholder="What was finished"
              className={field}
              aria-invalid={noteError ? true : undefined}
              aria-describedby={noteError ? `${ids}-note-error` : undefined}
            />
            {noteError && (
              <p id={`${ids}-note-error`} className="late-text mt-1.5 text-15" role="alert">
                Add one line
              </p>
            )}
          </div>
        </>
      )}

      {refused && (
        <p className="late-text text-15" role="alert">
          {REFUSED[refused]}
        </p>
      )}

      {confirming && ready ? (
        <div className="glass-inner grid gap-3 p-3" role="group" aria-label="Confirm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-15 font-semibold text-ink">Mark stage {n} complete?</p>
            {n < 10 && <span className="lettering text-ink-soft">Instalment {n + 1} falls due</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn btn-glass btn-sm"
              onClick={() => {
                if (busy) pause.cancel();
                setConfirming(false);
              }}
            >
              Not yet
            </button>
            <button ref={yes} type="button" className="btn btn-primary btn-sm" aria-disabled={busy ? true : undefined} onClick={confirm}>
              Yes, complete
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-primary w-full gap-2" aria-disabled={!ready || busy ? true : undefined} onClick={ask}>
          <Icon name={gated.length > 0 ? "lock" : "flag"} />
          {reason ?? `Mark stage ${n} complete`}
        </button>
      )}
    </section>
  );
}
