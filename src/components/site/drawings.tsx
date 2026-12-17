/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { type MouseEvent } from "react";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import { DrawingRow as KitRow } from "@/components/drawings/drawing-kit";
import { dayWords } from "@/lib/drawing-schedule";
import type { DrawingGate, DrawingView } from "@/lib/drawings";
import type { PersonId } from "@/lib/firm-data";
import { Icon } from "./site-kit";

// The site's side of the drawings (Poetry, 12 Dec). A drawing counts on site only once the
// architect has uploaded it here and the house's Project Manager has pressed Accept: that is what
// opens the work it is needed for. The Project Manager may flag it back to its architect (an
// error, or a detail missing); every site person on the house may ask the architect about it,
// and chase a drawing due within five days or late. The rows are the drawing kit's, so the site,
// the architects and the office read the same row.

/** Under every gate: a drawing sent another way does not open the work. */
export const PHONE_NOTE = "Phone or WhatsApp copies don't count.";

const first = (name: string) => name.split(" ")[0] || name;

/** "Waiting for S-212, P-201 in the app". */
function gateLine(gate: DrawingGate): string {
  const sheets = gate.missing.map((m) => m.sheet);
  const shown = sheets.length > 3 ? `${sheets.slice(0, 3).join(", ")} +${sheets.length - 3}` : sheets.join(", ");
  return `Waiting for ${shown} in the app`;
}

/** Why a task waits on a drawing, in the site's words: "Not accepted in the app" for one uploaded and not accepted yet. */
function whyWords(m: DrawingGate["missing"][number]): string {
  if (m.why === "not-received") return "Not accepted in the app";
  if (m.why === "being-corrected") return "Flagged back";
  return m.whyWords;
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
      what: `${d.sheet} revision ${d.rev}, accepted`,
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
      aria-label={`Accept ${d.sheet} revision ${d.rev}`}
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

// ---- Today ----
