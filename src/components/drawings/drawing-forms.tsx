/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState } from "react";
import { day, IconChat, IconCheck, IconFile, IconSend, IconUpload, rowBtn, rowPrimary } from "@/components/architect/glass-ui";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import { FLAG_WORDS, PM_FLAG_KINDS, type DrawingFlagKind } from "@/lib/drawing-data";
import { GFC_WORDS, type DrawingAnswerView, type DrawingFlagView, type DrawingView } from "@/lib/drawings";
import type { PersonId } from "@/lib/firm-data";
import { datePart, formatShortDate } from "@/lib/format";
import { today } from "@/lib/clock";
import type { Tone } from "@/lib/portal";

// The pieces of a drawing row's actions (Poetry, 12 Dec): the architect uploads, re-uploads for
// a flag or replies to it; the house's Project Manager accepts a revision or flags it back to its
// architect (an error, or a detail missing) with a comment; the site people and the architects
// on the house ask and answer questions on the sheet, and the site chases a drawing due within
// five days or late. Every write waits in the five-second pause. Rights come from the firm.

const field = "glass-field block min-h-12 w-full px-3 text-17 text-ink placeholder:text-ink-soft";
const area = "glass-field block min-h-24 w-full px-3 py-2 text-17 leading-snug text-ink placeholder:text-ink-soft";

/** The longest note, reply or question a drawing takes (the firm refuses more). */
const TEXT_MAX = 400;

/** "Ananya Rao" read as "Ananya". */
export function first(name: string): string {
  return name.split(" ")[0] || name;
}

// The setting-out drawing's tag, what it stands for and the rule that picks it: one rule, the
// lib's (lib/drawings.ts gives the same on a DrawingView), shared with Setup's list.
export { GFC_TAG, GFC_WORDS, isSettingOut } from "@/lib/drawings";

/** "GFC/GA" beside a sheet number; a screen reader says what it stands for. */
export function GfcChip({ tag, words, className = "" }: { tag?: string; words?: string; className?: string }) {
  if (!tag) return null;
  return (
    <span className={`glass-chip shrink-0 font-semibold text-ink ${className}`} title={words ?? GFC_WORDS}>
      <span aria-hidden="true">{tag}</span>
      <span className="sr-only">{words ?? GFC_WORDS}</span>
    </span>
  );
}

/** Which side of the drawing a person writes from: the site, the architects, or the office (admin, BD). */
export type DrawingSide = "site" | "architect" | "office";

export function useSideOf(me: PersonId): DrawingSide {
  const role = useFirm().person(me)?.role;
  return role === "site" ? "site" : role === "architect" ? "architect" : "office";
}

/** The Head Architect watches flags on other architects' drawings; he answers only his own. */
export function useMayAnswer(d: DrawingView, me: PersonId): boolean {
  const firm = useFirm();
  const flag = d.openFlag;
  if (!flag || flag.state !== "with-architect" || !firm.canReplyFlag(flag.id, me)) return false;
  return !firm.isHeadArchitect(me) || d.by === me;
}

/** Where a drawing stands, as one chip: the same words for the site and the architects. */
export function drawingChip(d: DrawingView): { tone: Tone; words: string } {
  const f = d.openFlag;
  if (f?.state === "with-architect" && f.kind !== "late") return { tone: "late", words: f.kind === "missing" ? "Detail missing" : "Flagged back" };
  if (f?.state === "with-pm") return { tone: "progress", words: f.rectifiedRev !== undefined ? `Revision ${f.rectifiedRev} to accept` : "Answered, to check" };
  if (d.state === "received") return { tone: "done", words: d.rev > 1 ? `Revision ${d.rev} accepted` : "Accepted" };
  if (d.state === "uploaded") return { tone: "progress", words: "To accept" };
  if (d.overdue) return { tone: "late", words: d.daysLate === 1 ? "1 day late" : `${d.daysLate} days late` };
  if (d.clock === "waiting") return { tone: "locked", words: "Not started" };
  return { tone: d.alert ? "waiting" : "locked", words: "Not uploaded" };
}

/** The open flag in one line, and the architect's reply under it. */
export function FlagLine({ flag }: { flag: DrawingFlagView }) {
  return (
    <div className="mt-2 grid gap-1 text-15 text-ink">
      <p>
        <span className={`font-semibold ${flag.state === "with-architect" ? "late-text" : ""}`}>{flag.kindWords}</span>
        {` · ${first(flag.byName)}: `}
        <q>{flag.note}</q>
        <span className="text-ink-soft">{` · ${flag.stateWords}`}</span>
      </p>
      {flag.reply && (
        <p>
          <span className="font-semibold">{`${first(flag.reply.byName)} replied: `}</span>
          <q>{flag.reply.note}</q>
        </p>
      )}
    </div>
  );
}

/** The question still waiting for a reply, in one line. */
export function QueryLine({ d }: { d: DrawingView }) {
  const q = d.openQuery;
  if (!q) return null;
  const withWho = q.waitingOn === "architect" ? first(d.byName) : "the site";
  return (
    <p className="mt-2 flex items-start gap-1.5 text-15 text-ink">
      <IconChat className="mt-1 text-ink-soft" />
      <span className="min-w-0">
        <span className="font-semibold">{`${q.first} asks: `}</span>
        <q>{q.text}</q>
        <span className="text-ink-soft">{` · with ${withWho}`}</span>
      </span>
    </p>
  );
}

/** The reply to the viewer's own question, in one line, while they have not read it. */
export function AnswerLine({ answer }: { answer: DrawingAnswerView }) {
  return (
    <p className="mt-2 flex items-start gap-1.5 text-15 text-ink">
      <IconChat className="mt-1 text-ink-soft" />
      <span className="min-w-0">
        <span className="font-semibold">{`${answer.first} answered: `}</span>
        <q>{answer.text}</q>
      </span>
    </p>
  );
}

function Status({ error }: { error: string }) {
  return (
    <p role="status" aria-live="polite" className="text-15">
      {error && <span className="late-text">{error}</span>}
    </p>
  );
}

/** The file picked from the device (its name kept) and a note; a revision says what changed. Answers a flag when one waits on the architect. */
export function UploadForm({ d, by, onDone }: { d: DrawingView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [file, setFile] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const rev = d.rev + 1;
  const flag = d.openFlag?.state === "with-architect" ? d.openFlag : undefined;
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
      what: `${d.sheet} revision ${rev} uploaded`,
      origin,
      commit: () => {
        if (uploadDrawing(d.id, { file: chosen, note: words || undefined }, by) !== null) onDone();
      },
    });
  };

  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      {flag && <FlagLine flag={flag} />}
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
        <button type="button" className="btn btn-glass min-h-11 gap-1.5 px-4 text-15" onClick={() => input.current?.click()}>
          <IconFile /> {file ? "Change file" : "Choose file"}
        </button>
        <span className="min-w-0 truncate text-15 text-ink">{file || <span className="text-ink-soft">{`${d.sheet} revision ${rev}`}</span>}</span>
      </div>
      <label className="grid gap-1">
        <span className="text-15 text-ink-soft">{rev > 1 ? "What changed" : "Note (optional)"}</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} />
      </label>
      <Status error={error} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={rowPrimary} aria-disabled={waiting} onClick={(e) => send(e.currentTarget)}>
          <IconUpload /> {`Upload revision ${rev}`}
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The Project Manager accepts the latest revision, or the architect's answer to his flag. Only this opens the site work it is needed for. */
export function AcceptForm({ d, by, onDone }: { d: DrawingView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const latest = d.revisions[d.revisions.length - 1];
  const answered = d.openFlag?.state === "with-pm" ? d.openFlag : undefined;
  const onlyReply = !!answered && d.state === "received";
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      {latest && (
        <p className="flex items-center gap-2 text-15 text-ink">
          <IconFile className="text-ink-soft" />
          <span className="min-w-0 truncate">{latest.file}</span>
        </p>
      )}
      {latest?.note && !onlyReply && (
        <p className="text-15 text-ink-soft">
          <q>{latest.note}</q>
        </p>
      )}
      {answered && <FlagLine flag={answered} />}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={rowPrimary}
          aria-disabled={pause.pending !== null}
          onClick={(e) => {
            if (pause.pending !== null) return;
            const { receiveDrawing } = demo;
            pause.start({
              what: `${d.sheet} revision ${d.rev}, accepted`,
              origin: e.currentTarget,
              commit: () => {
                if (receiveDrawing(d.id, by)) onDone();
              },
            });
          }}
        >
          <IconCheck /> {onlyReply ? "Accept the answer" : `Accept revision ${d.rev}`}
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The Project Manager flags a drawing back to its architect: an error or a detail missing, with a comment. */
export function FlagBackForm({ d, by, onDone }: { d: DrawingView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [kind, setKind] = useState<DrawingFlagKind>(PM_FLAG_KINDS[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const to = first(d.byName);
  const busy = pause.pending !== null;
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      <div role="group" aria-label="What is wrong" className="flex flex-wrap gap-2">
        {PM_FLAG_KINDS.map((k) => (
          <button key={k} type="button" className="chip min-h-11" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {FLAG_WORDS[k]}
          </button>
        ))}
      </div>
      <label htmlFor={`${ids}-note`} className="grid gap-1">
        <span className="text-15 text-ink-soft">{kind === "missing" ? "What is missing" : "What is wrong"}</span>
        <textarea
          id={`${ids}-note`}
          className={area}
          value={note}
          maxLength={TEXT_MAX}
          onChange={(e) => {
            setNote(e.target.value);
            setError("");
          }}
        />
      </label>
      <Status error={error} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={rowPrimary}
          aria-disabled={busy}
          onClick={(e) => {
            if (busy) return;
            if (note.trim().length < 3) return setError(kind === "missing" ? "Say what is missing" : "Say what is wrong");
            setError("");
            const { flagDrawing } = demo;
            const words = note.trim();
            const chosen = kind;
            pause.start({
              verb: "Sending",
              what: `${FLAG_WORDS[chosen]} on ${d.sheet}, to ${to}`,
              origin: e.currentTarget,
              commit: () => {
                if (flagDrawing(d.id, chosen, words, by)) onDone();
              },
            });
          }}
        >
          <IconSend /> {`Flag back to ${to}`}
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The architect answers a flag with a reply instead of a new revision; it goes back to the Project Manager. */
export function ReplyForm({ flag, by, onDone }: { flag: DrawingFlagView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const to = first(flag.byName);
  const busy = pause.pending !== null;
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      <FlagLine flag={flag} />
      <label htmlFor={`${ids}-reply`} className="grid gap-1">
        <span className="text-15 text-ink-soft">{`Your reply to ${to}`}</span>
        <textarea
          id={`${ids}-reply`}
          className={area}
          value={note}
          maxLength={TEXT_MAX}
          onChange={(e) => {
            setNote(e.target.value);
            setError("");
          }}
        />
      </label>
      <Status error={error} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={rowPrimary}
          aria-disabled={busy}
          onClick={(e) => {
            if (busy) return;
            if (note.trim().length < 3) return setError("Write your reply");
            setError("");
            const { replyToFlag } = demo;
            const words = note.trim();
            pause.start({
              verb: "Sending",
              what: `Reply on ${flag.sheet}, to ${to}`,
              origin: e.currentTarget,
              commit: () => {
                if (replyToFlag(flag.id, words, by)) onDone();
              },
            });
          }}
        >
          <IconSend /> Send reply
        </button>
        <button type="button" className={rowBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The site chases a drawing not uploaded and due within five days (or late): one press, then the pause. Once a day. */
export function ChaseButton({ d, me }: { d: DrawingView; me: PersonId }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  if (!firm.canChaseDrawing(d.id, me)) return null;
  if (d.chasedAt && datePart(d.chasedAt) === today()) return null;
  const to = first(d.byName);
  const busy = pause.pending !== null;
  return (
    <button
      type="button"
      className={d.overdue ? rowPrimary : rowBtn}
      aria-disabled={busy}
      aria-label={`Chase ${to} for ${d.sheet}`}
      onClick={(e) => {
        if (busy) return;
        const { commentDrawing } = demo;
        pause.start({
          verb: "Sending",
          what: `Chase ${to} for ${d.sheet}`,
          origin: e.currentTarget,
          commit: () => {
            commentDrawing(d.id, "", "chase", me);
          },
        });
      }}
    >
      <IconSend /> Chase
    </button>
  );
}

/** Questions and replies on a drawing, oldest first, with a box to ask or reply for whoever may write. */
export function Thread({ d, me, onDone }: { d: DrawingView; me: PersonId; onDone?: () => void }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const side = useSideOf(me);
  const ids = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const canWrite = firm.canCommentDrawing(d.id, me);
  const q = d.openQuery;
  // A question waiting on my side gets a reply; anything else is a new question.
  const replying = !!q && (q.waitingOn === side || (side === "office" && q.side !== "office"));
  const label = replying ? `Answer ${q.first}` : side === "site" ? `Ask ${first(d.byName)}` : side === "architect" ? "Ask the site" : "Ask a question";
  const busy = pause.pending !== null;
  return (
    <div className="glass-inner mt-2 grid gap-3 p-3">
      {d.comments.length === 0 ? (
        <p className="text-15 text-ink-soft">No questions yet</p>
      ) : (
        <ol className="grid gap-2" aria-label={`Questions on ${d.sheet}`}>
          {d.comments.map((c) => (
            <li key={c.id} className="grid gap-0.5 text-15">
              <span className="text-13 text-ink-soft">
                <span className="font-semibold text-ink">{c.first}</span>
                {` · ${formatShortDate(datePart(c.at))}`}
              </span>
              <span className={c.kind === "chase" ? "text-ink-soft" : "text-ink"}>
                {c.kind === "chase" ? (c.text ? `Chased: ${c.text}` : "Chased the drawing") : c.text}
              </span>
            </li>
          ))}
        </ol>
      )}
      {canWrite && (
        <form
          noValidate
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) return;
            const words = text.trim();
            if (!words) return setError(replying ? "Write your answer" : "Write your question");
            setError("");
            const { commentDrawing } = demo;
            const kind = replying ? "reply" : "query";
            const submitter = (e.nativeEvent as SubmitEvent).submitter;
            pause.start({
              verb: "Sending",
              what: `${replying ? "Answer" : "Question"} on ${d.sheet}`,
              origin: submitter instanceof HTMLElement ? submitter : null,
              commit: () => {
                if (commentDrawing(d.id, words, kind, me)) {
                  setText("");
                  onDone?.();
                }
              },
            });
          }}
        >
          <label htmlFor={`${ids}-text`} className="text-15 text-ink-soft">
            {label}
          </label>
          <textarea
            id={`${ids}-text`}
            className={area}
            value={text}
            maxLength={TEXT_MAX}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
          <Status error={error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={rowPrimary} aria-disabled={busy}>
              <IconSend /> Send
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

type Step = { at: string; key: string; words: string; note?: string; tone?: Tone };

/** Uploads, acceptances, flags and their answers, oldest first, then the drawing's timeline. */
export function History({ d }: { d: DrawingView }) {
  const firm = useFirm();
  const name = (id: PersonId | undefined) => (id ? (firm.person(id)?.first ?? id) : "");
  const steps: Step[] = [];
  for (const r of d.revisions) {
    steps.push({ at: r.at, key: `u${r.rev}`, words: `Revision ${r.rev} uploaded · ${first(r.byName)}`, note: r.note ? `${r.file} · ${r.note}` : r.file });
    if (r.receivedAt) steps.push({ at: r.receivedAt, key: `r${r.rev}`, words: `Revision ${r.rev} accepted · ${name(r.receivedBy)}`, tone: "done" });
  }
  for (const f of d.flags) {
    steps.push({ at: f.at, key: `f${f.id}`, words: `${f.kindWords} · flagged by ${first(f.byName)}`, note: f.note, tone: "late" });
    if (f.answer)
      steps.push({
        at: f.answer.at,
        key: `a${f.id}`,
        words: f.answer.answer === "accept" ? `Sent to correct · ${name(f.answer.by)}` : `Closed · ${name(f.answer.by)}`,
        note: f.answer.note,
      });
    if (f.reply) steps.push({ at: f.reply.at, key: `p${f.id}`, words: `Replied · ${first(f.reply.byName)}`, note: f.reply.note });
  }
  if (d.startedOn) steps.push({ at: d.startedOn, key: "0-start", words: `Started · ${d.timelineWords}`, tone: "locked" });
  if (d.dueOn) steps.push({ at: d.dueOn, key: "z-due", words: `Due · before ${d.beforeName}`, tone: d.overdue ? "late" : "locked" });
  steps.sort((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key));
  return (
    <ol className="glass-inner mt-2 grid gap-2 p-3" aria-label={`History of ${d.sheet}`}>
      {steps.map((s) => (
        <li key={s.key} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 text-13">
          <span className="figure text-ink-soft">{day(s.at)}</span>
          <span className="min-w-0">
            <span className={`block ${s.tone === "late" ? "late-text" : s.tone === "locked" ? "text-ink-soft" : "text-ink"}`}>{s.words}</span>
            {s.note && <span className="block truncate text-ink-soft">{s.note}</span>}
          </span>
        </li>
      ))}
      {!d.startedOn && (
        <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 text-13">
          <span className="figure text-ink-soft">–</span>
          <span className="text-ink-soft">{`${d.timelineWords} · ${d.clockWords.charAt(0).toLowerCase()}${d.clockWords.slice(1)}`}</span>
        </li>
      )}
    </ol>
  );
}
