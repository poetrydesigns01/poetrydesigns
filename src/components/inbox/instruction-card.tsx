/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import type { InstructionKind } from "@/lib/change-data";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { formatShortDate, datePart } from "@/lib/format";
import { INSTRUCTION_PROBLEM_WORDS, INSTRUCTION_TEXT_MAX, type InstructionState, type InstructionView } from "@/lib/instructions";
import { instructionAnchor } from "@/lib/staff-routes";
import { InboxIcon, StateChip, type InboxIconName } from "./inbox-kit";

// One instruction, order or client change's hold as the site sees it on Tasks (Poetry, 12 Dec,
// D13): what it is, the words, who sent it and for which stage, its state as a word and an icon,
// and the buttons its person may press: Start, Pause (with a reason), Resume, Done. A hold is red
// while the client's change is open and turns green ("Work resumes") once the revised drawing is
// up. An order (stop, pause, hold) is lifted by whoever may (the sender, the architects, the
// Project Manager). The architect's "Sent to site" shows the same card, quieter, with Lift.

const KIND_ICON: Record<InstructionKind, InboxIconName> = {
  do: "pencil",
  stop: "stop",
  pause: "pause",
  hold: "lock",
  material: "box",
  change: "user",
  question: "chat",
};

/**
 * The icon beside a state's word. A hold that turned green reads "Work resumes", with a play sign;
 * a change on a stage still to come ("Stage to come"), a lock.
 */
export function stateIcon(x: Pick<InstructionView, "state" | "kind" | "inForce">): InboxIconName {
  const icons: Record<InstructionState, InboxIconName> = {
    new: x.kind === "change" ? "play" : "plus",
    doing: "hammer",
    paused: "pause",
    "on-hold": x.kind === "pause" ? "pause" : x.kind === "change" && !x.inForce ? "lock" : "stop",
    done: "check",
    lifted: "check",
  };
  return icons[x.state];
}

/** The kind of an instruction, as a quiet chip with its icon. */
export function KindChip({ x }: { x: Pick<InstructionView, "kind" | "kindWords"> }) {
  return (
    <span className="glass-chip gap-1 text-ink">
      <InboxIcon name={KIND_ICON[x.kind]} className="size-4" />
      {x.kindWords}
    </span>
  );
}

type Act = "doing" | "paused" | "done" | "lift" | "answer";

/** Who last moved it, on the architect's card: "Started by Suresh". */
const BY_WORDS: Partial<Record<InstructionState, string>> = { doing: "Started", paused: "Paused", done: "Done" };

/** The words of a press, for the pause bar: "Started", "Paused", "Done", "Lifted". */
const ACT_WORDS: Record<Act, string> = { doing: "started", paused: "paused", done: "done", lift: "lifted", answer: "answered" };

/**
 * The buttons on a card, for `me`: Start (new) or Resume (paused), Pause (new or doing; a reason
 * first), Done (doing), and Lift for an order in force. Answer: the sender's to a pause reason
 * (F40), the architect's to the site's question (F41); Close: the asker's, on a question. Each
 * press waits in the pause bar.
 */
function Actions({ x, me }: { x: InstructionView; me: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const [pausing, setPausing] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const busy = pause.pending !== null;

  const may = (state: "doing" | "paused" | "done") => firm.canSetInstructionState(x.id, state, me);
  const start = x.state === "new" && may("doing");
  const resume = x.state === "paused" && may("doing");
  const mayPause = x.state === "doing" && may("paused");
  const done = x.state === "doing" && may("done");
  const lift = x.order && x.inForce && firm.canLiftInstruction(x.id, me);
  const answer = firm.canAnswerInstruction(x.id, me);
  // The asker closes a question once it is answered (or withdraws it before).
  const close = x.kind === "question" && x.from === me && firm.canLiftInstruction(x.id, me);
  if (!start && !resume && !mayPause && !done && !lift && !answer && !close) return null;

  const run = (event: MouseEvent<HTMLButtonElement>, act: Act, words?: string) => {
    if (busy) return;
    if (act === "paused" && !words?.trim()) {
      setError(INSTRUCTION_PROBLEM_WORDS.note);
      return;
    }
    if (act === "answer" && !words?.trim()) {
      setError(INSTRUCTION_PROBLEM_WORDS.text);
      return;
    }
    setError("");
    const { setInstructionState, liftInstruction, answerInstruction } = demo;
    pause.start({
      what: `${x.kindWords}, stage ${x.n}, ${ACT_WORDS[act]}`,
      origin: event.currentTarget,
      commit: () => {
        const r = act === "lift" ? liftInstruction(x.id, words, me) : act === "answer" ? answerInstruction(x.id, words ?? "", me) : setInstructionState(x.id, act, words, me);
        if (!r.ok) setError(INSTRUCTION_PROBLEM_WORDS[r.reason]);
        else {
          setPausing(false);
          setLifting(false);
          setAnswering(false);
          setNote("");
        }
      },
    });
  };

  const btn = "btn btn-glass min-h-12 gap-1.5 px-4 text-15";
  const primary = "btn btn-primary min-h-12 gap-1.5 px-4 text-15";
  const asking = pausing || lifting || answering;

  return (
    <div className="grid gap-2">
      {!asking && (
        <div className="flex flex-wrap gap-2">
          {(start || resume) && (
            <button type="button" className={primary} aria-disabled={busy ? true : undefined} onClick={(e) => run(e, "doing")}>
              <InboxIcon name="play" className="size-4.5" />
              {resume ? "Resume" : "Start"}
            </button>
          )}
          {done && (
            <button type="button" className={primary} aria-disabled={busy ? true : undefined} onClick={(e) => run(e, "done")}>
              <InboxIcon name="check" className="size-4.5" />
              Done
            </button>
          )}
          {mayPause && (
            <button type="button" className={btn} onClick={() => setPausing(true)}>
              <InboxIcon name="pause" className="size-4.5" />
              Pause
            </button>
          )}
          {lift && (
            <button type="button" className={btn} onClick={() => setLifting(true)}>
              <InboxIcon name="play" className="size-4.5" />
              Lift
            </button>
          )}
          {answer && (
            <button type="button" className={primary} onClick={() => setAnswering(true)}>
              <InboxIcon name="chat" className="size-4.5" />
              Answer
            </button>
          )}
          {close && (
            <button type="button" className={btn} aria-disabled={busy ? true : undefined} onClick={(e) => run(e, "lift")}>
              <InboxIcon name="check" className="size-4.5" />
              {x.state === "done" ? "Close" : "Withdraw"}
            </button>
          )}
        </div>
      )}
      {asking && (
        <div className="glass-inner grid gap-2 p-3">
          <label htmlFor={`${ids}-note`} className="text-15 font-semibold text-ink">
            {pausing ? "Why are you pausing it?" : answering ? "Your answer" : "Note (optional)"}
          </label>
          <input
            id={`${ids}-note`}
            value={note}
            maxLength={INSTRUCTION_TEXT_MAX}
            onChange={(event) => {
              setNote(event.target.value);
              setError("");
            }}
            placeholder={pausing ? "Waiting for steel, rain, ..." : answering ? "Use sheet S-204, rev 2" : "Work can go on"}
            className={field}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${ids}-error` : undefined}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              aria-disabled={busy ? true : undefined}
              onClick={(e) => run(e, pausing ? "paused" : answering ? "answer" : "lift", note)}
            >
              <InboxIcon name={pausing ? "pause" : answering ? "send" : "play"} className="size-4.5" />
              {pausing ? "Pause work" : answering ? "Send answer" : "Lift the order"}
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                if (busy) pause.cancel();
                setPausing(false);
                setLifting(false);
                setAnswering(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p id={`${ids}-error`} role="alert" className="late-text text-15 font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * One card. `me` acts on it; `waiting` marks a card the rail's Tasks badge counts. `showHouse`
 * names the house (a Project Manager sees all his houses). `sent` is the architect's view: to
 * whom it went instead of from whom.
 */
export function InstructionCard({
  x,
  me,
  waiting = false,
  showHouse = true,
  sent = false,
}: {
  x: InstructionView;
  me: PersonId;
  waiting?: boolean;
  showHouse?: boolean;
  sent?: boolean;
}) {
  const firm = useFirm();
  const change = x.changeId ? firm.siteChange(x.changeId) : undefined;
  // Red only while it holds work: a change on a stage still to come holds it when it opens (F52).
  const held = x.state === "on-hold" && x.inForce;
  const toCome = x.kind === "change" && x.state === "on-hold" && !x.inForce;
  const who = sent ? `To ${x.toWords || "the site"}` : `From ${x.fromFirst}`;
  const meta = [who, `Stage ${x.n}${x.work ? ` · ${x.work}` : ""}`, showHouse ? x.projectName : null, formatShortDate(datePart(x.at))].filter(Boolean).join(" · ");
  const latest = x.history[x.history.length - 1];
  // A site engineer reads a hold as "Stage 4 · On hold" only (Poetry, 19 Dec): no reason, no
  // change and no link to it. The Project Manager keeps the detail.
  const engineer = firm.person(me)?.role === "site" && !firm.isProjectManager(me);
  if (engineer && (held || toCome) && (x.kind === "change" || x.kind === "hold" || x.kind === "stop"))
    return (
      <li id={instructionAnchor(x.id)} data-waiting={waiting ? "" : undefined} className="glass grid scroll-mt-24 gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-17 font-semibold text-ink">
            Stage {x.n} · {toCome ? "On hold when it opens" : "On hold"}
          </p>
          <StateChip tone="locked" icon="lock">
            On hold
          </StateChip>
        </div>
        <p className="text-13 text-ink-soft">{[showHouse ? x.projectName : null, x.work || null].filter(Boolean).join(" · ")}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={x.stageHref} className="btn btn-glass min-h-12 gap-1.5 px-4 text-15">
            Stage {x.n}
            <InboxIcon name="arrow" className="size-4.5" />
          </Link>
        </div>
      </li>
    );
  return (
    <li
      id={instructionAnchor(x.id)}
      data-waiting={waiting ? "" : undefined}
      className={`glass grid scroll-mt-24 gap-3 p-3 sm:p-4 ${held ? "border-l-4 border-brick" : x.kind === "change" && x.state === "new" ? "border-l-4 border-kota" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <KindChip x={x} />
        <StateChip tone={x.tone} icon={stateIcon(x)}>
          {x.stateWords}
        </StateChip>
      </div>
      <p className="text-17 font-semibold text-ink">{x.text}</p>
      {x.materialWords && (
        <p className="flex items-center gap-2 text-15 text-ink">
          <InboxIcon name="box" className="size-5 text-laterite" />
          {x.materialWords}
        </p>
      )}
      {change && (held || toCome || x.state === "new") && (
        <p className={`flex items-start gap-2 text-15 ${held ? "late-text font-semibold" : toCome ? "text-ink" : "text-kota"}`}>
          <InboxIcon name={held ? "stop" : toCome ? "lock" : "play"} className="mt-0.5 size-5" />
          <span>{held || toCome ? change.holdWords || change.siteWords : change.siteWords}</span>
        </p>
      )}
      {x.note && (x.state === "paused" || x.state === "lifted") && (
        <p className="text-15 text-ink">
          <span className="font-semibold">{x.state === "paused" ? "Reason: " : "Note: "}</span>
          {x.note}
        </p>
      )}
      {x.answer && (
        <p className="glass-inner flex items-start gap-2 p-2 text-15 text-ink">
          <InboxIcon name="chat" className="mt-0.5 size-5 text-kota" />
          <span>
            <span className="font-semibold">{x.answer.byFirst}: </span>
            {x.answer.note}
          </span>
        </p>
      )}
      <p className="text-13 text-ink-soft">
        {meta}
        {sent && latest && latest.state !== "lifted" ? ` · ${BY_WORDS[latest.state] ?? "Updated"} by ${latest.byName.split(" ")[0]}` : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={x.stageHref} className="btn btn-glass min-h-12 gap-1.5 px-4 text-15">
          Stage {x.n}
          <InboxIcon name="arrow" className="size-4.5" />
        </Link>
        {change && (
          <Link href={change.href} className="link inline-flex min-h-12 items-center px-3 text-15 text-ink">
            See the change
          </Link>
        )}
      </div>
      <Actions x={x} me={me} />
    </li>
  );
}
