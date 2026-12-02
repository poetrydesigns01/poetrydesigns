/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { day, IconCheck, IconFile, IconHistory, IconUpload, rowBtn, rowPrimary } from "@/components/architect/glass-ui";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { FLAG_WORDS, type DrawingFlagKind } from "@/lib/drawing-data";
import type { DrawingFlagView, DrawingView } from "@/lib/drawings";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { formatShortDate, datePart } from "@/lib/format";
import type { Tone } from "@/lib/portal";

// One drawing of the register as a glass row: the sheet, its title, one status chip, the
// date that matters and who draws it. The row's buttons follow who is looking: an architect
// uploads (or corrects) with the file picked from the device, the project's engineer
// receives it or flags it, the Head Architect answers a flag. Every write waits in the
// five-second pause. A small disclosure keeps the drawing's history.

const field = "glass-field block min-h-12 w-full px-3 text-17 text-ink placeholder:text-ink-soft";

/** The register's five words for where a drawing stands. */
export function drawingChip(d: DrawingView): { tone: Tone; words: string } {
  if (d.correcting) return { tone: "late", words: "Being corrected" };
  if (d.openFlag?.state === "with-head") return { tone: "late", words: "Flagged" };
  if (d.state === "received") return { tone: "done", words: "Received" };
  if (d.state === "uploaded") return { tone: "progress", words: "Waiting for engineer" };
  if (d.overdue) return { tone: "late", words: "Overdue" };
  return { tone: d.dueSoon ? "waiting" : "locked", words: "Not uploaded" };
}

/** The date that matters now: the target while not uploaded, else the latest revision. */
export function drawingWhen(d: DrawingView): ReactNode {
  if (d.state === "pending") {
    if (d.overdue) return <span className="late-text">{`Due ${day(d.target)} · ${d.daysLate} d late`}</span>;
    return `Due ${day(d.target)}`;
  }
  if (d.state === "received") return `Rev ${d.rev} · received ${day(d.receivedAt)}`;
  return `Rev ${d.rev} · sent ${day(d.uploadedAt)}`;
}

function first(name: string): string {
  return name.split(" ")[0] ?? name;
}

type Open = "upload" | "receive" | "flag" | "answer" | "history" | null;

/**
 * A drawing row. `me` decides the buttons; `showProject` names the project under the title
 * (lists across projects); `href` makes the title a link (to the project's register).
 */
export function DrawingRow({
  d,
  me,
  showProject = false,
  href,
  focused = false,
  rowRef,
}: {
  d: DrawingView;
  me: PersonId;
  showProject?: boolean;
  href?: string;
  focused?: boolean;
  rowRef?: (el: HTMLLIElement | null) => void;
}) {
  const firm = useFirm();
  const pause = usePause();
  const [open, setOpen] = useState<Open>(null);
  const chip = drawingChip(d);
  const canUpload = firm.canUploadDrawing(d.id, me);
  const canReceive = firm.canReceiveDrawing(d.id, me);
  const canFlag = firm.canFlagDrawing(d.id, me);
  const flag = d.openFlag;
  const canAnswer = !!flag && firm.canAnswerFlag(flag.id, me);
  const hasHistory = d.revisions.length > 0 || d.flags.length > 0;

  const toggle = (next: Exclude<Open, null>) => {
    if (open === next) {
      if (pause.pending !== null) pause.cancel();
      setOpen(null);
    } else setOpen(next);
  };
  const close = () => setOpen(null);

  // A new revision of a drawing already issued is a quiet icon; a first upload or a correction says so.
  const quiet = d.rev > 0 && !d.correcting;
  const sub = [showProject ? d.projectName : null, d.by === me ? null : first(d.byName), d.extra ? null : d.discipline]
    .filter(Boolean)
    .join(" · ");

  return (
    <li
      ref={rowRef}
      id={d.id}
      className={`glass-row scroll-mt-28 px-3 py-2.5 ${focused ? "ring-2 ring-laterite/60" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:grid md:grid-cols-[3.75rem_minmax(0,1fr)_auto_auto]">
        <span className="figure w-[3.75rem] shrink-0 text-15 text-ink">{d.sheet}</span>
        <div className="min-w-0 flex-[1_1_12rem]">
          {href ? (
            <Link href={href} className="link line-clamp-2 text-15 font-semibold text-ink md:line-clamp-1">
              {d.title}
            </Link>
          ) : (
            <p className="line-clamp-2 text-15 font-semibold text-ink md:line-clamp-1">{d.title}</p>
          )}
          <p className="truncate text-13 text-ink-soft">
            {drawingWhen(d)}
            {sub ? ` · ${sub}` : ""}
          </p>
        </div>
        <span className="flex items-center gap-1.5">
          <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
        </span>
        <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5 md:ml-0">
          {canAnswer && (
            <button type="button" className={open === "answer" ? rowBtn : rowPrimary} aria-expanded={open === "answer"} onClick={() => toggle("answer")}>
              {open === "answer" ? "Close" : "Answer"}
            </button>
          )}
          {canUpload && (quiet && open !== "upload" ? (
            <button
              type="button"
              className={`${rowBtn} size-11 p-0`}
              aria-expanded={false}
              aria-label={`Upload ${d.sheet} rev ${d.rev + 1}`}
              title={`Upload rev ${d.rev + 1}`}
              onClick={() => toggle("upload")}
            >
              <IconUpload />
            </button>
          ) : (
            <button
              type="button"
              className={open !== "upload" && (d.correcting || d.overdue || d.dueSoon) ? rowPrimary : rowBtn}
              aria-expanded={open === "upload"}
              aria-label={open === "upload" ? `Close upload of ${d.sheet}` : `${d.correcting ? "Correct" : "Upload"} ${d.sheet}`}
              onClick={() => toggle("upload")}
            >
              {open === "upload" ? (
                "Close"
              ) : (
                <>
                  <IconUpload /> {d.correcting ? "Correct" : "Upload"}
                </>
              )}
            </button>
          ))}
          {canReceive && (
            <button type="button" className={open === "receive" ? rowBtn : rowPrimary} aria-expanded={open === "receive"} onClick={() => toggle("receive")}>
              {open === "receive" ? "Close" : (
                <>
                  <IconCheck /> Receive
                </>
              )}
            </button>
          )}
          {canFlag && (
            <button type="button" className={rowBtn} aria-expanded={open === "flag"} onClick={() => toggle("flag")}>
              {open === "flag" ? "Close" : "Flag"}
            </button>
          )}
          {hasHistory && (
            <button
              type="button"
              className={`${rowBtn} size-11 p-0`}
              aria-expanded={open === "history"}
              aria-label={`History of ${d.sheet}`}
              title="History"
              onClick={() => toggle("history")}
            >
              <IconHistory />
            </button>
          )}
        </span>
      </div>
      {flag && flag.open && open !== "answer" && open !== "history" && !(open === "upload" && d.correcting) && (
        <p className="mt-2 text-13 text-ink-soft">
          <span className="font-semibold text-ink">{flag.kindWords}</span>
          {` · ${first(flag.byName)}: `}
          <q>{flag.note}</q>
          {` · ${flag.stateWords}`}
        </p>
      )}
      {open === "upload" && <UploadForm d={d} by={me} onDone={close} />}
      {open === "receive" && <ReceiveForm d={d} by={me} onDone={close} />}
      {open === "flag" && <FlagForm d={d} by={me} onDone={close} />}
      {open === "answer" && flag && <AnswerForm flag={flag} by={me} onDone={close} />}
      {open === "history" && <History d={d} />}
    </li>
  );
}

/** The file picked from the device (its name kept) and a note; a revision says what changed. */
function UploadForm({ d, by, onDone }: { d: DrawingView; by: PersonId; onDone: () => void }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const input = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [file, setFile] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const rev = d.rev + 1;
  const waiting = pause.pending !== null;

  const send = (origin: HTMLElement) => {
    if (waiting) return;
    if (!file) return setError("Choose the file");
    if (rev > 1 && note.trim().length < 3) return setError("Say what changed");
    setError("");
    const { uploadDrawing } = demo;
    const chosen = file;
    const words = note.trim();
    pause.start({
      what: `${d.sheet} rev ${rev} uploaded`,
      origin,
      commit: () => {
        uploadDrawing(d.id, { file: chosen, note: words || undefined }, by);
        onDone();
      },
    });
  };

  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      {d.correcting && d.openFlag && (
        <p className="text-15 text-ink">
          <span className="font-semibold">{`${d.openFlag.kindWords} · ${first(d.openFlag.byName)}: `}</span>
          <q>{d.openFlag.note}</q>
          {d.openFlag.answer?.note && (
            <>
              <br />
              <span className="font-semibold">{`${firm.person(d.openFlag.answer.by)?.first ?? d.openFlag.answer.by}: `}</span>
              <q>{d.openFlag.answer.note}</q>
            </>
          )}
        </p>
      )}
      <input
        ref={input}
        id={`${id}-file`}
        type="file"
        accept=".pdf,.dwg,.dxf,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const picked = e.currentTarget.files?.[0];
          if (picked) {
            setFile(picked.name);
            setError("");
          }
          e.currentTarget.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={pickRef}
          type="button"
          className="btn btn-glass min-h-11 gap-1.5 px-4 text-15"
          onClick={() => input.current?.click()}
        >
          <IconFile /> {file ? "Change file" : "Choose file"}
        </button>
        <span className="min-w-0 truncate text-15 text-ink">{file || <span className="text-ink-soft">{`${d.sheet} rev ${rev}`}</span>}</span>
      </div>
      <label className="grid gap-1">
        <span className="text-13 text-ink-soft">{rev > 1 ? "What changed" : "Note (optional)"}</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} />
      </label>
      <p role="status" aria-live="polite" className="text-13">
        {error && <span className="late-text">{error}</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={rowPrimary} aria-disabled={waiting} onClick={(e) => send(e.currentTarget)}>
          <IconUpload /> {`Upload rev ${rev}`}
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The engineer confirms the drawing is in hand; only this opens the site work it is needed for. */
function ReceiveForm({ d, by, onDone }: { d: DrawingView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const latest = d.revisions[d.revisions.length - 1];
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      {latest && (
        <p className="flex items-center gap-2 text-15 text-ink">
          <IconFile className="text-ink-soft" />
          <span className="min-w-0 truncate">{latest.file}</span>
        </p>
      )}
      {latest?.note && <p className="text-15 text-ink-soft"><q>{latest.note}</q></p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={rowPrimary}
          aria-disabled={pause.pending !== null}
          onClick={(e) => {
            if (pause.pending !== null) return;
            const { receiveDrawing } = demo;
            pause.start({
              what: `${d.sheet} rev ${d.rev} received`,
              origin: e.currentTarget,
              commit: () => {
                receiveDrawing(d.id, by);
                onDone();
              },
            });
          }}
        >
          <IconCheck /> {`Received rev ${d.rev}`}
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The engineer flags a drawing to the Head Architect: an error or a missing detail, or late. */
function FlagForm({ d, by, onDone }: { d: DrawingView; by: PersonId; onDone: () => void }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const kinds: DrawingFlagKind[] = d.state === "pending" ? ["late"] : ["error", "missing"];
  const [kind, setKind] = useState<DrawingFlagKind>(kinds[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const head = firm.person(firm.headArchitect)?.first ?? "the Head Architect";
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      {kinds.length > 1 && (
        <div role="group" aria-label="What is wrong" className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {FLAG_WORDS[k]}
            </button>
          ))}
        </div>
      )}
      <label className="grid gap-1">
        <span className="text-13 text-ink-soft">{kind === "late" ? "What the site is waiting for" : "What is wrong"}</span>
        <textarea
          className="glass-field block min-h-20 w-full px-3 py-2 text-17 leading-snug text-ink"
          value={note}
          maxLength={240}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <p role="status" aria-live="polite" className="text-13">
        {error && <span className="late-text">{error}</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={rowPrimary}
          aria-disabled={pause.pending !== null}
          onClick={(e) => {
            if (pause.pending !== null) return;
            if (note.trim().length < 3) return setError("Say what is wrong");
            setError("");
            const { flagDrawing } = demo;
            const words = note.trim();
            const chosen = kind;
            pause.start({
              verb: "Sending",
              what: `${FLAG_WORDS[chosen]} on ${d.sheet}, to ${head}`,
              origin: e.currentTarget,
              commit: () => {
                flagDrawing(d.id, chosen, words, by);
                onDone();
              },
            });
          }}
        >
          {`Flag to ${head}`}
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The Head Architect accepts a flag (the architect corrects it) or closes it, with a note. */
function AnswerForm({ flag, by, onDone }: { flag: DrawingFlagView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const answer = (choice: "accept" | "close", origin: HTMLElement) => {
    if (pause.pending !== null) return;
    if (choice === "close" && note.trim().length < 3) return setError(flag.kind === "late" ? "Add a note" : "Say why it is not an error");
    setError("");
    const { answerFlag } = demo;
    const words = note.trim();
    pause.start({
      what: choice === "accept" ? `${flag.sheet} sent back to ${first(flag.architectName)}` : `Flag on ${flag.sheet} closed`,
      origin,
      commit: () => {
        answerFlag(flag.id, choice, words, by);
        onDone();
      },
    });
  };
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      <p className="text-15 text-ink">
        <span className="font-semibold">{`${flag.kindWords} · ${first(flag.byName)}, ${day(flag.at)}`}</span>
        <br />
        <q>{flag.note}</q>
      </p>
      <label className="grid gap-1">
        <span className="text-13 text-ink-soft">{`Note to ${first(flag.architectName)}`}</span>
        <input className={field} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p role="status" aria-live="polite" className="text-13">
        {error && <span className="late-text">{error}</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={rowPrimary} aria-disabled={pause.pending !== null} onClick={(e) => answer("accept", e.currentTarget)}>
          {flag.kind === "late" ? "Chase" : "Accept, correct it"}
        </button>
        <button type="button" className={rowBtn} aria-disabled={pause.pending !== null} onClick={(e) => answer("close", e.currentTarget)}>
          {flag.kind === "late" ? "Close" : "Not an error"}
        </button>
      </div>
    </div>
  );
}

type Step = { at: string; key: string; words: string; note?: string; tone?: Tone };

/** Uploads, receipts, flags and answers, oldest first. */
function History({ d }: { d: DrawingView }) {
  const firm = useFirm();
  const name = (id: PersonId | undefined) => (id ? (firm.person(id)?.first ?? id) : "");
  const steps: Step[] = [];
  for (const r of d.revisions) {
    steps.push({ at: r.at, key: `u${r.rev}`, words: `Rev ${r.rev} uploaded · ${first(r.byName)}`, note: r.note ? `${r.file} · ${r.note}` : r.file });
    if (r.receivedAt) steps.push({ at: r.receivedAt, key: `r${r.rev}`, words: `Rev ${r.rev} received · ${name(r.receivedBy)}`, tone: "done" });
  }
  for (const f of d.flags) {
    steps.push({ at: f.at, key: `f${f.id}`, words: `${f.kindWords} flagged · ${first(f.byName)}`, note: f.note, tone: "late" });
    if (f.answer)
      steps.push({
        at: f.answer.at,
        key: `a${f.id}`,
        words: f.answer.answer === "accept" ? `Accepted · ${name(f.answer.by)}` : `Closed · ${name(f.answer.by)}`,
        note: f.answer.note,
      });
  }
  steps.sort((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key));
  return (
    <ol className="glass-inner mt-2 grid gap-2 p-3" aria-label={`History of ${d.sheet}`}>
      {steps.map((s) => (
        <li key={s.key} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 text-13">
          <span className="figure text-ink-soft">{formatShortDate(datePart(s.at))}</span>
          <span className="min-w-0">
            <span className={`block ${s.tone === "late" ? "late-text" : "text-ink"}`}>{s.words}</span>
            {s.note && <span className="block truncate text-ink-soft">{s.note}</span>}
          </span>
        </li>
      ))}
      <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 text-13">
        <span className="figure text-ink-soft">{formatShortDate(d.target)}</span>
        <span className="text-ink-soft">{`Target · before ${d.beforeName}`}</span>
      </li>
    </ol>
  );
}
