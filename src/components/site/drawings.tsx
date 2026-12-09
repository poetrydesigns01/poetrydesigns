/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { DrawingFlagKind } from "@/lib/drawing-data";
import { TimelineMeter, timelineLine } from "@/components/drawings/drawing-kit";
import { DRAWING_HREF, dayWords } from "@/lib/drawing-schedule";
import type { DrawingFlagView, DrawingGate, DrawingView } from "@/lib/drawings";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { CountPill, Icon, PanelHead } from "./site-kit";

// The site's side of the drawing register. A drawing counts on site only once the architect
// has uploaded it here and the engineer has pressed Received: that is what opens the work
// it is needed for. From a drawing the engineer can also flag it to the Head Architect.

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
 * The gate line on site Today, where a sheet already uploaded is a "Receive" row in Waiting on
 * you: "Waiting for E-201, P-201 · S-212 to receive in Waiting on you". Each sheet is said once
 * as a thing to do, never listed twice as waiting.
 */
function gateTodayLine(gate: DrawingGate): string {
  const list = (sheets: string[]) => (sheets.length > 3 ? `${sheets.slice(0, 3).join(", ")} +${sheets.length - 3}` : sheets.join(", "));
  const toGet = gate.missing.filter((m) => m.why !== "not-received").map((m) => m.sheet);
  const toReceive = gate.missing.filter((m) => m.why === "not-received").map((m) => m.sheet);
  return [toGet.length > 0 ? `Waiting for ${list(toGet)}` : "", toReceive.length > 0 ? `${list(toReceive)} to receive in Waiting on you` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** How a drawing stands for the site, as a chip. */
function siteDrawingChip(d: DrawingView): { words: string; tone: Tone } {
  if (d.correcting) return { words: "Being corrected", tone: "late" };
  if (d.state === "uploaded") return { words: "To receive", tone: "waiting" };
  if (d.state === "received") return { words: "Received", tone: "done" };
  if (d.overdue) return { words: `${dayWords(d.daysLate)} late`, tone: "late" };
  if (d.clock === "waiting") return { words: "Not started", tone: "locked" };
  return { words: "Not uploaded", tone: d.dueSoon ? "waiting" : "locked" };
}

/** A flag as its engineer follows it: sent, accepted, rectified, closed. */
function flagChip(f: DrawingFlagView): { words: string; tone: Tone } {
  switch (f.state) {
    case "with-head":
      return { words: "Sent", tone: "waiting" };
    case "with-architect":
      return { words: "Accepted", tone: "progress" };
    case "with-engineer":
      return { words: "Rectified", tone: "progress" };
    case "resolved":
      return { words: f.kind === "late" ? "Received" : "Rectified", tone: "done" };
    default:
      return { words: "Closed", tone: "locked" };
  }
}

/** "Rev 1 · Ananya · 10 Nov", or who draws it and its timeline: "Ananya · Day 3 of 5 · due in 2 days". */
function drawingSub(d: DrawingView): { words: string; late: boolean } {
  const latest = d.revisions[d.revisions.length - 1];
  if (d.state === "received" && latest) return { words: `Rev ${d.rev} · received ${formatShortDate(d.receivedAt ?? latest.at)}`, late: false };
  if (d.state === "uploaded" && latest) return { words: `Rev ${d.rev} · ${first(latest.byName)} · ${formatShortDate(latest.at)}`, late: false };
  return { words: `${first(d.byName)} · ${timelineLine(d)}`, late: d.overdue };
}

// ---- Received ----

/** One press, then the pause: the engineer has the latest revision in the app. Nothing when he cannot receive it. */
export function ReceiveButton({ drawingId, person, quiet = false }: { drawingId: string; person: PersonId; quiet?: boolean }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const d = firm.drawing(drawingId);
  if (!d || !firm.canReceiveDrawing(d.id, person)) return null;
  const busy = pause.pending !== null;
  const receive = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const { receiveDrawing } = demo;
    pause.start({
      what: `${d.sheet} rev ${d.rev}, received`,
      origin: event.currentTarget,
      commit: () => {
        receiveDrawing(d.id, person);
      },
    });
  };
  return (
    <button
      type="button"
      className={`btn ${quiet ? "btn-glass" : "btn-primary"} btn-sm gap-1.5`}
      aria-label={`Received ${d.sheet} rev ${d.rev}`}
      aria-disabled={busy ? true : undefined}
      onClick={receive}
    >
      <Icon name="check" className="size-4.5" />
      Received
    </button>
  );
}

// ---- Flag ----

const KIND_WORDS: Record<DrawingFlagKind, string> = {
  error: "Error in drawing",
  late: "Drawing late",
  missing: "Missing detail",
};

/** The kinds a drawing can be flagged for: late before it is uploaded, an error or a missing detail after. */
function kindsFor(d: DrawingView): DrawingFlagKind[] {
  return d.rev === 0 ? ["late"] : ["error", "missing"];
}

/** Kind, a short note, then the pause. Goes to the Head Architect. */
function FlagForm({ drawing, person, onDone }: { drawing: DrawingView; person: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const kinds = kindsFor(drawing);
  const [kind, setKind] = useState<DrawingFlagKind>(kinds[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const busy = pause.pending !== null;
  const head = firm.person(firm.headArchitect)?.first ?? "Head Architect";

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const words = note.trim();
    if (!words) return setError(true);
    setError(false);
    const { flagDrawing } = demo;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    pause.start({
      verb: "Sending",
      what: `Flag on ${drawing.sheet} to ${head}`,
      origin: submitter instanceof HTMLElement ? submitter : null,
      commit: () => {
        if (flagDrawing(drawing.id, kind, words, person)) onDone();
      },
    });
  };

  return (
    <form onSubmit={send} noValidate className="glass-inner grid gap-3 p-3" aria-label={`Flag ${drawing.sheet}`}>
      <div role="group" aria-label="Kind" className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {KIND_WORDS[k]}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor={`${ids}-note`} className="sr-only">
          {kind === "late" ? "Needed for" : "What is wrong"}
        </label>
        <input
          id={`${ids}-note`}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError(false);
          }}
          placeholder={kind === "late" ? "Needed for" : "What is wrong"}
          className={field}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${ids}-error` : undefined}
        />
        {error && (
          <p id={`${ids}-error`} className="late-text mt-1.5 text-15" role="alert">
            Add one line
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-glass btn-sm" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm gap-1.5" aria-disabled={busy ? true : undefined}>
          <Icon name="flag" className="size-4.5" />
          Flag to Head Architect
        </button>
      </div>
    </form>
  );
}

// ---- One drawing ----

/** A drawing row: sheet and title, rev, who and when, Received when it waits for him, and Flag. */
export function DrawingRow({ d, person, receive = true }: { d: DrawingView; person: PersonId; receive?: boolean }) {
  const firm = useFirm();
  const [flagging, setFlagging] = useState(false);
  const sub = drawingSub(d);
  const chip = siteDrawingChip(d);
  const receivable = receive && firm.canReceiveDrawing(d.id, person);
  // Late only once it is overdue or due within the week; an error or missing detail on any uploaded revision.
  const canFlag = firm.canFlagDrawing(d.id, person) && (d.rev > 0 || d.overdue || d.dueSoon);
  const flag = d.openFlag ? flagChip(d.openFlag) : null;
  // What he is about to receive: the file and the architect's note on what changed.
  const latest = d.state === "uploaded" ? d.revisions[d.revisions.length - 1] : undefined;
  return (
    <li id={d.id} className="glass-inner grid scroll-mt-24 gap-2 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="grid min-w-0 flex-1 basis-44 gap-0.5">
          <p className="text-15 text-ink">
            <span className="figure">{d.sheet}</span> {d.title}
          </p>
          <p className={`text-13 ${sub.late ? "late-text" : "text-ink-soft"}`}>{sub.words}</p>
          <TimelineMeter d={d} className="mt-0.5" />
          {d.siteRisk && d.state === "pending" && <p className="text-13 text-brass-deep">{d.siteWords}</p>}
          {latest && (
            <p className="text-13 text-ink">
              {latest.file}
              {latest.note && (
                <>
                  {" · "}
                  <q>{latest.note}</q>
                </>
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {flag && (
            <StatusChip tone={flag.tone}>{`Flag ${flag.words.toLowerCase()}`}</StatusChip>
          )}
          {receivable ? <ReceiveButton drawingId={d.id} person={person} /> : <StatusChip tone={chip.tone}>{chip.words}</StatusChip>}
          {canFlag && !flagging && (
            <button
              type="button"
              className="link inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-15 text-ink"
              aria-label={`Flag ${d.sheet}`}
              onClick={() => setFlagging(true)}
            >
              Flag
            </button>
          )}
        </div>
      </div>
      {flagging && canFlag && <FlagForm drawing={d} person={person} onDone={() => setFlagging(false)} />}
    </li>
  );
}

// ---- The gate ----

/** A task that cannot start: which drawings it waits for and why, with Received where he can open it himself. */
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
                {m.whyWords}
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

// ---- Flags he raised ----

/** One flag: the drawing, what he said, where it stands, and the Head Architect's answer. */
function FlagRow({ f, person }: { f: DrawingFlagView; person: PersonId }) {
  const firm = useFirm();
  const chip = flagChip(f);
  const head = f.answer ? (firm.person(f.answer.by)?.first ?? "Head Architect") : null;
  return (
    <li className="glass-inner grid gap-1.5 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="grid min-w-0 flex-1 basis-44 gap-0.5">
          <p className="text-15 text-ink">
            <span className="figure">{f.sheet}</span> {f.title}
          </p>
          <p className="truncate text-13 text-ink-soft" title={f.note}>
            {f.kindWords} · {formatShortDate(f.at)} · {f.note}
          </p>
        </div>
        <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
      </div>
      {f.answer && (
        <p className="text-13 text-ink">
          <span className="font-semibold">{head}:</span>{" "}
          {f.answer.note ?? (f.answer.answer === "accept" ? "Accepted" : "Closed")} · {formatShortDate(f.answer.at)}
        </p>
      )}
      {f.state === "with-engineer" && (
        <div className="flex justify-end">
          <ReceiveButton drawingId={f.drawingId} person={person} />
        </div>
      )}
    </li>
  );
}

export function MyFlags({ flags, person, id }: { flags: DrawingFlagView[]; person: PersonId; id?: string }) {
  const headId = useId();
  const open = flags.filter((f) => f.open).length;
  return (
    <section id={id} className="glass scroll-mt-24 p-2 sm:p-3" aria-labelledby={headId}>
      <PanelHead id={headId} title="My flags" icon="flag" count={flags.length}>
        {open > 0 && <StatusChip tone="waiting">{open} open</StatusChip>}
      </PanelHead>
      {flags.length === 0 ? (
        <p className="px-2 pb-2 text-15 text-ink-soft">None raised</p>
      ) : (
        <ul className="grid gap-1.5">
          {flags.map((f) => (
            <FlagRow key={f.id} f={f} person={person} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- Today ----

/**
 * Today's drawings: the tasks that wait on drawings. A drawing to receive is a row of
 * "Waiting on you" with its Received button (step 1), so it is neither listed nor counted here.
 */
export function DrawingsToday({ projectId, person }: { projectId: ProjectId; person: PersonId }) {
  const firm = useFirm();
  const id = useId();
  const s = firm.siteDrawingsFor(person);
  const gated = s.gated.filter((g) => g.projectId === projectId);
  const openFlags = s.flags.filter((f) => f.projectId === projectId && f.open).length;
  // With nothing gated: "No drawings yet" before the first sheet, never "All received".
  const emptyWords = firm.siteDrawings.some((d) => d.projectId === projectId) ? "No work waiting on drawings" : "No drawings yet";
  return (
    <section className="glass p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Drawings" icon="sheet">
        <Link
          href={DRAWING_HREF.siteProject(projectId)}
          className="link inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-15 text-ink"
        >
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
        <Link
          href={`${DRAWING_HREF.siteProject(projectId)}#flags`}
          className="link mt-1 inline-flex min-h-11 items-center gap-2 px-2 text-15 text-ink"
        >
          My flags <CountPill n={openFlags} />
        </Link>
      )}
    </section>
  );
}
