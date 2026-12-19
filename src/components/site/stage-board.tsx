/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { PROJECT_HREF } from "@/lib/project-routes";
import { stageStrip, type SiteScore, type StageBoard, type StageView } from "@/lib/site-stages";
import { stageFigure } from "@/lib/words";
import { Icon } from "./site-kit";

// The stage board: the ten construction stages of a site, one tile each, in order. Grey is
// locked, green is the one open stage, orange is complete. Every tile also says its state in a
// word and an icon, so the colour is never the only sign. Each tile opens its stage's own
// screen (Poetry, 12 Dec). A stage opens once the stage before is complete and the office has
// done its part (the money in, then procurement's green signal, 19 Dec): nobody has to tell the site. The site's words never name a payment.

/** The id of the weekly photos section on Today. */
export const PROGRESS_ANCHOR = "progress";

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** "Stage 5 opens after stage 4", for the line under the tiles. Never a payment. */
function nextWords(stage: StageView): string {
  return stage.siteLockWords ? `${stage.name} ${lowerFirst(stage.siteLockWords)}` : stage.name;
}

/** Everything a tile says, in one sentence, for a screen reader. */
function spoken(stage: StageView): string {
  const parts = [`${stage.name}, ${stage.work}`, stage.siteStatusWords];
  if (stage.state === "open") parts.push(stage.holdWords, stage.clockWords, stageFigure(stage.n, stage.percent));
  if (stage.state === "complete") parts.push(stage.clockWords);
  if (stage.state === "locked") parts.push(stage.siteLockWords);
  return `${parts.filter(Boolean).join(". ")}.`;
}

/** A held stage's tile says so in red: "On hold · 3 days". */
function heldWords(stage: StageView): string {
  if (!stage.onHold) return stage.paused ? "Paused" : "";
  // The client's days only while the client holds it; else what holds it ("On hold · stop order").
  if (stage.holdBy === "customer" && stage.holdDays > 0) return `On hold · ${stage.holdDays} ${stage.holdDays === 1 ? "day" : "days"}`;
  return stage.holdWords || "On hold";
}

function Tile({ stage, href }: { stage: StageView; href?: string }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2" aria-hidden="true">
        <span className="figure text-22 leading-none">{stage.n}</span>
        <span className="stage-badge" data-colour={stage.colour}>
          <Icon name={stage.icon} className="size-4" />
        </span>
      </span>
      <span className="text-15 font-semibold leading-tight" aria-hidden="true">
        {stage.label}
      </span>
      <span className="grid gap-1" aria-hidden="true">
        <span className="lettering">{stage.siteStatusWords}</span>
        {stage.state === "open" && heldWords(stage) && (
          <StatusChip tone="late" className="justify-self-start">
            {heldWords(stage)}
          </StatusChip>
        )}
        {stage.state === "open" &&
          (stage.late ? (
            <StatusChip tone="late" className="justify-self-start">
              {stage.clockWords}
            </StatusChip>
          ) : (
            <span className="lettering opacity-85">{stage.clockWords}</span>
          ))}
        {stage.state === "complete" && (
          <span className={`lettering ${stage.clock === "finished-late" ? "late-text" : "opacity-75"}`}>{stage.clockWords}</span>
        )}
        {stage.state === "locked" && stage.siteLockWords && <span className="lettering opacity-85">{stage.siteLockWords}</span>}
      </span>
      {stage.state === "open" && (
        <span className="stage-tile-meter mt-auto" aria-hidden="true">
          <span style={{ transform: `scaleX(${stage.percent / 100})` }} />
        </span>
      )}
      <span className="sr-only">{spoken(stage)}</span>
    </>
  );
  // Every tile opens its stage's screen. With an address given (an older page's own section),
  // only the open stage opens it, and the rest are not links, not buttons, not in the tab order.
  const to = href === undefined ? PROJECT_HREF.stage(stage.projectId, stage.n) : stage.canOpen ? href : null;
  if (to)
    return (
      <Link href={to} className="stage-tile" data-colour={stage.colour} data-link={href === undefined ? "stage" : undefined}>
        {body}
      </Link>
    );
  return (
    <div className="stage-tile" data-colour={stage.colour} title={stage.siteLockWords || undefined}>
      {body}
    </div>
  );
}

/** The ten tiles, and one line saying what opens the next stage. */
function StageTiles({ board, href, className = "" }: { board: StageBoard; href?: string; className?: string }) {
  const id = useId();
  const next = board.open ? board.next : null;
  return (
    <section className={`glass grid gap-2 p-2 sm:p-3 ${className}`} aria-labelledby={id}>
      <h2 id={id} className="sr-only">
        Stages, {board.complete} of {board.stages.length} complete
      </h2>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5 xl:grid-cols-10">
        {board.stages.map((stage) => (
          <li key={stage.n} className="min-w-0">
            <Tile stage={stage} href={href} />
          </li>
        ))}
      </ol>
      {next && (
        <p className="flex items-center gap-2 px-1 text-13 text-ink-soft">
          <Icon name="lock" className="size-4" />
          {nextWords(next)}
        </p>
      )}
    </section>
  );
}

const DOT_COLOUR = { complete: "orange", open: "green", locked: "grey" } as const;

/**
 * Below 768 px the ten tiles are one strip of ten numbered dots (step 1, D8), about 48 px
 * tall: orange with a tick for complete, green for the open stage, grey with a small lock for
 * locked, so the colour is never the only sign. One line under it says what opens next.
 * Tapping the strip opens the full tile grid in place, and tapping again closes it. Each dot
 * has its own name for a screen reader ("Stage 4, open, day 17 of 28").
 */
function StageStrip({ board, href, className = "" }: { board: StageBoard; href?: string; className?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const strip = stageStrip(board);
  return (
    <section className={`glass grid gap-2 p-2 ${className}`} aria-labelledby={`${id}-name`}>
      <div className="relative grid gap-1">
        <h2 id={`${id}-name`} className="sr-only">
          {strip.name}
        </h2>
        <ol className="grid h-12 grid-cols-10 items-center justify-items-center">
          {strip.dots.map((dot) => (
            <li key={dot.n} className="grid place-items-center">
              <span className="stage-dot" data-colour={DOT_COLOUR[dot.state]} aria-hidden="true">
                {dot.n}
                {dot.mark && (
                  <span className="stage-dot-mark" data-mark={dot.mark}>
                    <Icon name={dot.mark === "tick" ? "check" : "lock"} className="size-2.5" />
                  </span>
                )}
              </span>
              <span className="sr-only">{dot.name}</span>
            </li>
          ))}
        </ol>
        <p className="flex min-h-6 items-center justify-between gap-2 px-1 text-13 text-ink-soft">
          <span className="min-w-0">{strip.line}</span>
          <Icon name="chevron" className={`size-4 shrink-0 ${open ? "rotate-180" : ""}`} />
        </p>
        {/* The whole strip is the one control; it sits over the dots so they keep their names. */}
        <button
          type="button"
          className="absolute inset-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-laterite"
          aria-expanded={open}
          aria-controls={`${id}-tiles`}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? "Hide the stage tiles" : "Show the stage tiles"}</span>
        </button>
      </div>
      <div id={`${id}-tiles`} hidden={!open}>
        {open && (
          <ol className="grid grid-cols-2 gap-2">
            {board.stages.map((stage) => (
              <li key={stage.n} className="min-w-0">
                <Tile stage={stage} href={href} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/**
 * The stages: the dot strip on a phone (below 768 px), the ten tiles from 768 px. Each tile opens
 * its stage's screen; pass `href` to send only the open stage there instead (an older page's section).
 */
export function Stages({ board, href }: { board: StageBoard; href?: string }) {
  return (
    <>
      <StageStrip board={board} href={href} className="md:hidden" />
      <StageTiles board={board} href={href} className="max-md:hidden" />
    </>
  );
}

export type StageScore = { personId: string; first: string; score: SiteScore };
