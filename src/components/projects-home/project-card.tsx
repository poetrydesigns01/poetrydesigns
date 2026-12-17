/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { ProjectPicture } from "@/components/shared/project-tile";
import { countWord } from "@/lib/format";
import type { LinePerson } from "@/lib/hierarchy";
import type { AllProjectsCard, CardMarker, ProjectCard } from "@/lib/projects-home";

// One project on the staff's first page, to pick like a profile: its picture, with the round
// figure of what waits on the viewer there in the top corner and the most pressing marker on
// the picture ("Photos due Sat"); then its name, its stage in a few words and how far the
// whole job has got. The whole card is one link: it sets the project and opens the card's href
// (the project screen for the site and the architects, Today for the rest). The head
// of a line also gets a quiet foot, above the link: who is on the project now, and "Assign".

/** "Three waiting, one urgent" for the screen reader; the round badge shows the figure. */
function waitingWords(count: number, urgent: number): string {
  if (count <= 0) return "";
  return `${countWord(count, true)} waiting${urgent > 0 ? `, ${countWord(urgent)} urgent` : ""}`;
}

/** The round figure in a card's top corner: brick with a "!" when any of the rows is urgent, rosewood otherwise. */
function CountBadge({ count, urgent }: { count: number; urgent: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      data-urgent={urgent > 0 ? "" : undefined}
      className={`figure pointer-events-none absolute -right-1.5 -top-1.5 z-10 grid h-8 min-w-8 place-items-center rounded-full px-2 text-15 leading-none text-lime shadow-[0_6px_14px_-6px_rgb(42_26_18/0.7)] ring-2 ring-lime ${
        urgent > 0 ? "bg-brick" : "bg-rosewood"
      }`}
    >
      {count}
      {urgent > 0 ? "!" : ""}
    </span>
  );
}

/**
 * A marker laid on the picture's lower edge. Its words say what it is; the colour only backs
 * them. It stands on its own light backing, so it reads the same on a drawn house and on an
 * uploaded photograph, however dark.
 */
function Marker({ marker }: { marker: CardMarker }) {
  return (
    <span className="inline-flex max-w-full min-w-0 rounded-full bg-lime/85 shadow-[0_2px_6px_-3px_rgb(42_26_18/0.45)]">
      <StatusChip tone={marker.tone} className="max-w-full min-w-0">
        <span className="min-w-0 truncate">{marker.words}</span>
      </StatusChip>
    </span>
  );
}

/**
 * The markers of a card, most pressing first, in ONE line along the picture's lower edge: as
 * many as the card is wide enough for (a second line would cover the house, so it is cut off).
 * Each is still read out.
 */
function Markers({ markers }: { markers: CardMarker[] }) {
  if (markers.length === 0) return null;
  return (
    <span className="absolute inset-x-0.5 bottom-0.5 flex h-8 flex-wrap content-start gap-x-1 gap-y-3 overflow-hidden p-1">
      {markers.map((marker) => (
        <Marker key={marker.kind} marker={marker} />
      ))}
    </span>
  );
}

/** How far the whole job has got: a thin bar with its figure beside it. */
function Progress({ percent }: { percent: number }) {
  const v = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className="block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/10">
        <span className="block h-full origin-left rounded-full bg-laterite" style={{ transform: `scaleX(${v / 100})` }} />
      </span>
      <span className="figure w-9 shrink-0 text-right text-13 text-ink">
        {v}%<span className="sr-only"> complete</span>
      </span>
    </span>
  );
}

/** The whole card as one link, laid over the card so its foot (Assign) can sit above it. */
const CARD_LINK =
  "grid min-w-0 gap-2.5 outline-none after:absolute after:inset-0 after:rounded-(--radius-card) focus-visible:after:ring-2 focus-visible:after:ring-laterite";

const CARD = "relative flex h-full min-w-0 flex-col gap-2.5 p-2.5 transition-transform duration-200 hover:-translate-y-0.5 sm:p-3";

export function ProjectCardTile({
  card,
  onPick,
  foot,
}: {
  card: ProjectCard;
  /** Sets the role's project to this one; the link then opens the card's href. */
  onPick: () => void;
  /** The head of a line's foot: who is on it and "Assign". */
  foot?: ReactNode;
}) {
  const waiting = waitingWords(card.count, card.urgent);
  const markers = card.markers.slice(0, 2);
  // Read out with the project first, then where it stands and what waits there.
  const label = [
    card.sub ? `${card.title}, ${card.sub}` : card.title,
    card.stageWords,
    card.completeWords,
    ...markers.map((m) => m.words),
    waiting,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <div className={`glass ${CARD}`} data-project={card.projectId}>
      <Link href={card.href} onClick={onPick} className={CARD_LINK} aria-label={label}>
        <span className="relative block">
          <ProjectPicture project={card.project} thumbnail={card.picture} />
          <Markers markers={markers} />
        </span>
        <span className="grid min-w-0 gap-0.5 px-0.5">
          <span className="truncate text-15 font-semibold text-ink sm:text-17">{card.title}</span>
          {card.sub && <span className="lettering truncate text-ink-soft">{card.sub}</span>}
        </span>
        <span className="grid min-w-0 gap-1.5 px-0.5">
          {/* Two lines on a phone, where tiles stand two across; every tile keeps both, so the bars line up. */}
          <span className="line-clamp-2 text-13 text-ink max-sm:min-h-[2lh] sm:line-clamp-1">{card.stageWords}</span>
          <Progress percent={card.percent} />
        </span>
        {waiting && <span className="sr-only">{waiting}</span>}
      </Link>
      <CountBadge count={card.count} urgent={card.urgent} />
      {foot}
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

/** Who is on the project, as initials in small rounds: three at most ("+2" is the third). Nobody is one open round. */
function Faces({ people }: { people: LinePerson[] }) {
  const round = "lettering grid size-7 place-items-center rounded-full ring-2 ring-lime";
  if (people.length === 0) {
    return <span aria-hidden="true" className="block size-7 rounded-full border-[1.5px] border-dashed border-ink-soft" />;
  }
  const shown = people.length > 3 ? people.slice(0, 2) : people;
  const more = people.length - shown.length;
  return (
    <span aria-hidden="true" className="flex -space-x-1.5">
      {shown.map((p) => (
        <span key={`${p.personId}:${p.slot}`} title={`${p.name}, ${p.slotWords}`} className={`${round} bg-rosewood text-lime`}>
          {initials(p.name)}
        </span>
      ))}
      {more > 0 && <span className={`${round} bg-sand text-ink`}>+{more}</span>}
    </span>
  );
}

/**
 * The foot of a card for whoever hands projects down: the people on it now, and "Assign". One
 * quiet row, the whole of it the button (44 px), so the picture stays the loudest thing on the
 * card. It stands above the card's link.
 */
export function AssignFoot({
  card,
  disabled,
  onAssign,
}: {
  card: ProjectCard;
  /** A pause is running: nothing else starts until it is recorded or cancelled. */
  disabled: boolean;
  onAssign: (origin: HTMLButtonElement) => void;
}) {
  return (
    // A hairline parts the foot from the card; the row under it is the button.
    <div className="relative z-10 -mb-1 mt-auto border-t border-ink/10 pt-1">
      <button
        type="button"
        className="glass-row -mx-1 flex min-h-11 w-[calc(100%+0.5rem)] cursor-pointer items-center justify-between gap-2 px-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-laterite aria-disabled:cursor-default aria-disabled:opacity-60"
        aria-label={`Assign ${card.title}. On it now: ${card.lineWords}`}
        aria-haspopup="dialog"
        aria-disabled={disabled ? true : undefined}
        onClick={(event) => {
          if (!disabled) onAssign(event.currentTarget);
        }}
      >
        <Faces people={card.line} />
        <span className="flex shrink-0 items-center gap-1 text-13 font-semibold text-ink">
          Assign
          <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" aria-hidden="true" focusable="false">
            <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
    </div>
  );
}

/**
 * The quieter last card: Today across every project the person holds, with the figure of all
 * their rows. Its picture is the first four projects, small.
 */
export function AllProjectsTile({
  all,
  cards,
  onPick,
}: {
  all: AllProjectsCard;
  cards: ProjectCard[];
  onPick: () => void;
}) {
  const waiting = waitingWords(all.count, all.urgent);
  const four = cards.slice(0, 4);
  return (
    <div className={`glass-inner rounded-(--radius-card) ${CARD}`} data-project="all">
      <Link
        href={all.href}
        onClick={onPick}
        className={CARD_LINK}
        aria-label={[`All projects, ${all.projects} in one list`, waiting].filter(Boolean).join(". ")}
      >
        <span aria-hidden="true" className="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-1.5">
          {four.map((card) => (
            <ProjectPicture key={card.projectId} project={card.project} thumbnail={card.picture} className="aspect-auto! rounded-lg! opacity-80" />
          ))}
        </span>
        <span className="grid min-w-0 gap-0.5 px-0.5">
          <span className="truncate text-15 font-semibold text-ink sm:text-17">All projects</span>
          <span className="truncate text-13 text-ink-soft">
            {all.projects} {all.projects === 1 ? "project" : "projects"} in one list
          </span>
        </span>
        {waiting && <span className="sr-only">{waiting}</span>}
      </Link>
      <CountBadge count={all.count} urgent={all.urgent} />
    </div>
  );
}
