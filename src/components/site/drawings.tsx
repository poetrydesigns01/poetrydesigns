/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, type MouseEvent } from "react";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import { DrawingRow as KitRow } from "@/components/drawings/drawing-kit";
import { FlagLine } from "@/components/drawings/drawing-forms";
import { DRAWING_HREF, dayWords } from "@/lib/drawing-schedule";
import type { DrawingFlagView, DrawingGate, DrawingView } from "@/lib/drawings";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { CountPill, Icon, PanelHead } from "./site-kit";

// The site's side of the drawings (Poetry, 12 Dec). A drawing counts on site only once the
// architect has uploaded it here and the house's Project Manager has pressed Accept: that is what
// opens the work it is needed for. The Project Manager may flag it back to its architect (an
// error, or a detail missing); every site person on the house may ask the architect about it,
// and chase a drawing due within five days or late. The rows are the drawing kit's, so the site,
// the architects and the office read the same row.

/** Under every gate: a drawing sent another way does not open the work. */
export const PHONE_NOTE = "Phone or WhatsApp copies don't count.";

const first = (name: string) => name.split(" ")[0] || name;

/** "Waiting for S-212, E-201 in the app". */
function gateLine(gate: DrawingGate): string {
  const sheets = gate.missing.map((m) => m.sheet);
  const shown = sheets.length > 3 ? `${sheets.slice(0, 3).join(", ")} +${sheets.length - 3}` : sheets.join(", ");
  return `Waiting for ${shown} in the app`;
}

/**
 * The gate line on site Today, where a sheet already uploaded is an "Accept" row in Waiting on
 * you: "Waiting for E-201, P-201 · S-212 to accept in Waiting on you". Each sheet is said once
 * as a thing to do, never listed twice as waiting.
 */
function gateTodayLine(gate: DrawingGate): string {
  const list = (sheets: string[]) => (sheets.length > 3 ? `${sheets.slice(0, 3).join(", ")} +${sheets.length - 3}` : sheets.join(", "));
  const toGet = gate.missing.filter((m) => m.why !== "not-received").map((m) => m.sheet);
  const toAccept = gate.missing.filter((m) => m.why === "not-received").map((m) => m.sheet);
  return [toGet.length > 0 ? `Waiting for ${list(toGet)}` : "", toAccept.length > 0 ? `${list(toAccept)} to accept in Waiting on you` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Why a task waits on a drawing, in the site's words: "Not accepted in the app" for one uploaded and not accepted yet. */
function whyWords(m: DrawingGate["missing"][number]): string {
  if (m.why === "not-received") return "Not accepted in the app";
  if (m.why === "being-corrected") return "Flagged back";
  return m.whyWords;
}

/** A flag as the site follows it: with the architect, answered, accepted, closed. */
function flagChip(f: DrawingFlagView): { words: string; tone: Tone } {
  switch (f.state) {
    case "with-head":
    case "with-architect":
      return { words: `With ${first(f.architectName)}`, tone: "late" };
    case "with-engineer":
    case "with-pm":
      return { words: f.rectifiedRev !== undefined ? `Rev ${f.rectifiedRev} to accept` : "Answered, to check", tone: "progress" };
    case "resolved":
      return { words: f.kind === "late" ? "Accepted" : f.rectifiedRev !== undefined ? "Corrected" : "Answered", tone: "done" };
    default:
      return { words: f.reflagged ? "Flagged again" : "Closed", tone: "locked" };
  }
}

// ---- Accept ----

/** One press, then the pause: the Project Manager accepts the latest revision in the app. Nothing when he may not accept it. */
export function ReceiveButton({ drawingId, person, quiet = false }: { drawingId: string; person: PersonId; quiet?: boolean }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const d = firm.drawing(drawingId);
  if (!d || !firm.canReceiveDrawing(d.id, person)) return null;
  const busy = pause.pending !== null;
  const accept = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const { receiveDrawing } = demo;
    pause.start({
      what: `${d.sheet} rev ${d.rev}, accepted`,
      origin: event.currentTarget,
      commit: () => {
        receiveDrawing(d.id, person);
      },
    });
  };
  return (
    <button
      type="button"
      className={`btn ${quiet ? "btn-glass" : "btn-primary"} btn-sm min-h-11 gap-1.5`}
      aria-label={`Accept ${d.sheet} rev ${d.rev}`}
      aria-disabled={busy ? true : undefined}
      onClick={accept}
    >
      <Icon name="check" className="size-4.5" />
      Accept
    </button>
  );
}

// ---- One drawing ----

/**
 * A drawing row on a site screen: the drawing kit's row inside a card. Accept and Flag back for
 * the Project Manager, Ask and Chase for every site person on the house. `receive` false leaves
 * Accept to a list elsewhere on the page.
 */
export function DrawingRow({ d, person, receive = true }: { d: DrawingView; person: PersonId; receive?: boolean }) {
  return <KitRow d={d} me={person} accept={receive} variant="inner" />;
}

// ---- The gate ----

/** A task that cannot start: which drawings it waits for and why, with Accept where he may accept it himself. */
export function GateBlock({ gate, person }: { gate: DrawingGate; person: PersonId }) {
  const firm = useFirm();
  // A drawing not uploaded and not late says where its timeline stands: "due in 2 days", "starts after stage 3".
  const dueOf = (id: string) => {
    const words = firm.drawing(id)?.dueWords ?? "";
    return words ? ` · ${words.charAt(0).toLowerCase()}${words.slice(1)}` : "";
  };
  return (
    <div className="glass-inner grid gap-2 p-3" role="status">
      <p className="flex items-center gap-2 text-15 font-semibold text-ink">
        <Icon name="lock" className="size-4.5 text-brass-deep" />
        {gateLine(gate)}
      </p>
      <ul className="grid gap-1">
        {gate.missing.map((m) => (
          <li key={m.drawingId} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 text-15 text-ink">
              <span className="figure">{m.sheet}</span>{" "}
              <span className={`text-13 ${m.daysLate > 0 ? "late-text" : "text-ink-soft"}`}>
                {whyWords(m)}
                {m.why === "not-uploaded" && ` · ${first(m.byName)}`}
                {m.daysLate > 0 ? ` · ${dayWords(m.daysLate)} late` : m.why === "not-uploaded" ? dueOf(m.drawingId) : ""}
              </span>
            </span>
            {m.why === "not-received" && <ReceiveButton drawingId={m.drawingId} person={person} />}
          </li>
        ))}
      </ul>
      <p className="text-13 text-ink-soft">{PHONE_NOTE}</p>
    </div>
  );
}

// ---- Flags ----

/** One flag: the drawing, what was said, where it stands, the architect's reply, and Accept when it is back with him. */
function FlagRow({ f, person }: { f: DrawingFlagView; person: PersonId }) {
  const chip = flagChip(f);
  return (
    <li className="glass-inner grid gap-1.5 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="grid min-w-0 flex-1 basis-44 gap-0.5">
          <p className="text-15 text-ink">
            <span className="figure">{f.sheet}</span> {f.title}
          </p>
          <p className="text-13 text-ink-soft">{`${f.kindWords} · ${formatShortDate(f.at)}`}</p>
        </div>
        <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
      </div>
      {f.open ? (
        <FlagLine flag={f} />
      ) : (
        <p className="truncate text-13 text-ink-soft" title={f.note}>
          {f.note}
        </p>
      )}
      {f.state === "with-pm" && (
        <div className="flex justify-end">
          <ReceiveButton drawingId={f.drawingId} person={person} />
        </div>
      )}
    </li>
  );
}

/** The flags a site person raised, open first: where each stands with the architect. */
export function MyFlags({ flags, person, id }: { flags: DrawingFlagView[]; person: PersonId; id?: string }) {
  const headId = useId();
  const open = flags.filter((f) => f.open).length;
  const sorted = [...flags].sort((a, b) => Number(b.open) - Number(a.open));
  return (
    <section id={id} className="glass scroll-mt-24 p-2 sm:p-3" aria-labelledby={headId}>
      <PanelHead id={headId} title="My flags" icon="flag" count={flags.length}>
        {open > 0 && <StatusChip tone="waiting">{open} open</StatusChip>}
      </PanelHead>
      {flags.length === 0 ? (
        <p className="px-2 pb-2 text-15 text-ink-soft">None raised</p>
      ) : (
        <ul className="grid gap-1.5">
          {sorted.map((f) => (
            <FlagRow key={f.id} f={f} person={person} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- Today ----

/**
 * Today's drawings: the tasks that wait on drawings. A drawing to accept is a row of
 * "Waiting on you" with its Accept button, so it is neither listed nor counted here.
 */
export function DrawingsToday({ projectId, person }: { projectId: ProjectId; person: PersonId }) {
  const firm = useFirm();
  const id = useId();
  const s = firm.siteDrawingsFor(person);
  const gated = s.gated.filter((g) => g.projectId === projectId);
  const openFlags = s.flags.filter((f) => f.projectId === projectId && f.open).length;
  // With nothing gated: "No drawings yet" before the first sheet, never "All accepted".
  const emptyWords = firm.siteDrawings.some((d) => d.projectId === projectId) ? "No work waiting on drawings" : "No drawings yet";
  return (
    <section className="glass p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Drawings" icon="sheet">
        <Link href={DRAWING_HREF.project(projectId)} className="link inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-15 text-ink">
          All
        </Link>
      </PanelHead>
      {gated.length === 0 ? (
        <p className="px-2 pb-2 text-15 text-ink-soft">{emptyWords}</p>
      ) : (
        <div className="grid gap-3">
          <ul className="grid gap-1" aria-label="Waiting on drawings">
            {gated.map((g) => (
              <li key={g.taskId} className="glass-row flex items-center gap-2.5 px-3 py-2.5">
                <Icon name="lock" className="size-4.5 text-brass-deep" />
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate text-15 text-ink">{g.title}</span>
                  <span className="text-13 text-ink-soft">{gateTodayLine(g.gate)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="px-2 text-13 text-ink-soft">{PHONE_NOTE}</p>
        </div>
      )}
      {openFlags > 0 && (
        <Link href={DRAWING_HREF.project(projectId)} className="link mt-1 inline-flex min-h-11 items-center gap-2 px-2 text-15 text-ink">
          My flags <CountPill n={openFlags} />
        </Link>
      )}
    </section>
  );
}
