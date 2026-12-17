/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { day, IconArrow, IconChat, IconCheck, IconHistory, IconSend, IconUpload, rowBtn, rowPrimary } from "@/components/architect/glass-ui";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useStaffRole } from "@/components/register/staff-shell";
import { useDemo, useFirm } from "@/lib/demo-store";
import { dayWords } from "@/lib/drawing-schedule";
import type { DrawingView } from "@/lib/drawings";
import type { PersonId } from "@/lib/firm-data";
import { drawingAnchor } from "@/lib/project-routes";
import { projectTitle } from "@/lib/project-label";
import {
  AcceptForm,
  AnswerLine,
  ChaseButton,
  drawingChip,
  first,
  FlagBackForm,
  FlagLine,
  GfcChip,
  History,
  QueryLine,
  ReplyForm,
  Thread,
  UploadForm,
  useMayAnswer,
  useSideOf,
} from "./drawing-forms";

// One drawing as a row, the same for every role (Poetry, 12 Dec): the sheet (with "GFC/GA" on the
// setting-out drawing), its title, one status chip, its timeline ("Day 3 of 5 · due in 2 days")
// and who draws it. The buttons follow who is looking: the architect uploads, re-uploads for a
// flag or replies to it; the house's Project Manager accepts or flags it back; the site people
// and the architects ask and answer questions, and the site chases a drawing due soon or late.
// The Head Architect sees a flag but answers only on his own drawings. A link to
// "#drawing-<id>" (or the older "#<id>") brings the row into view and rings it.

/** "Due in 2 days" read inside a line: "due in 2 days". */
function inLine(words: string): string {
  return words ? words.charAt(0).toLowerCase() + words.slice(1) : words;
}

/** Where a drawing's timeline stands: "Day 3 of 5 · due in 2 days", "9 days · starts after stage 2", "5 days · 2 days late". "" once uploaded. */
export function timelineLine(d: DrawingView): string {
  if (d.state !== "pending") return "";
  if (d.clock === "waiting") return `${d.timelineWords} · ${inLine(d.clockWords)}`;
  if (d.clock === "late") return `${d.timelineWords} · ${d.clockWords}`;
  if (d.dayOf !== null) return `Day ${d.dayOf} of ${d.timelineDays} · ${inLine(d.dueWords)}`;
  return `${d.timelineWords} · ${inLine(d.dueWords)}`;
}

/** The line under the title: the timeline while not uploaded, else the latest revision (and how late the first upload was). */
function drawingWhen(d: DrawingView): ReactNode {
  if (d.state === "pending") {
    const words = timelineLine(d);
    return d.clock === "late" ? <span className="late-text">{words}</span> : words;
  }
  const rev = d.state === "received" ? `Revision ${d.rev} · accepted ${day(d.receivedAt)}` : `Revision ${d.rev} · sent ${day(d.uploadedAt)}`;
  const late = d.uploadDaysLate ?? 0;
  if (late <= 0) return rev;
  return (
    <>
      {`${rev} · `}
      <span className="late-text">{`${dayWords(late)} late`}</span>
    </>
  );
}

/** A thin bar for a drawing's timeline while it runs: day N of its days, full and brick once late. Nothing before it starts or once uploaded. */
export function TimelineMeter({ d, className = "" }: { d: DrawingView; className?: string }) {
  if (d.state !== "pending" || d.clock === "waiting" || d.timelineDays <= 0) return null;
  const late = d.clock === "late";
  const now = late ? d.timelineDays : Math.min(d.timelineDays, Math.max(0, d.dayOf ?? 0));
  const share = now / d.timelineDays;
  const bar = late ? "bg-brick" : (d.daysLeft ?? d.timelineDays) <= 1 ? "bg-brass" : "bg-laterite";
  return (
    <span
      role="meter"
      aria-label={late ? `${d.timelineWords}, ${d.clockWords}` : `Day ${now} of ${d.timelineDays}`}
      aria-valuemin={0}
      aria-valuemax={d.timelineDays}
      aria-valuenow={now}
      className={`block h-1 w-full max-w-48 overflow-hidden rounded-full bg-ink/10 ${className}`}
    >
      <span className={`block h-full origin-left rounded-full ${bar}`} style={{ transform: `scaleX(${share})` }} />
    </span>
  );
}

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

/** The address's anchor ("drawing-iyer-d04", or "iyer-d04" from older links), "" on the server. */
export function useHashTarget(): string {
  return useSyncExternalStore(subscribeHash, readHash, () => "");
}

type Open = "upload" | "accept" | "flag" | "reply" | "talk" | "history" | null;

/**
 * A drawing row. `me` decides the buttons; `showProject` names the project under the title
 * (lists across projects); `href` makes the title a link; `stageHref` adds "Open stage" (the
 * Drawings tab); `accept` false leaves Accept to a list elsewhere on the page; `variant` "inner"
 * sits the row inside a card (site screens). The row's id is the drawing's own ("iyer-d04"), or
 * its anchor ("drawing-iyer-d04") with `anchor`, for a page that does not wrap the row in one.
 */
export function DrawingRow({
  d,
  me,
  showProject = false,
  href,
  focused = false,
  rowRef,
  stageHref,
  accept = true,
  variant = "row",
  anchor = false,
}: {
  d: DrawingView;
  me: PersonId;
  showProject?: boolean;
  href?: string;
  focused?: boolean;
  rowRef?: (el: HTMLLIElement | null) => void;
  stageHref?: string;
  accept?: boolean;
  variant?: "row" | "inner";
  anchor?: boolean;
}) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const role = useStaffRole();
  const side = useSideOf(me);
  const mayAnswer = useMayAnswer(d, me);
  const [open, setOpen] = useState<Open>(null);
  const hash = useHashTarget();
  const target = hash === drawingAnchor(d.id) || hash === d.id;
  const own = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (target) own.current?.scrollIntoView({ block: "center" });
  }, [target]);

  // The reply to my own question stays on the row while I am here. Coming to the drawing from
  // its row on Today, or opening its questions, marks it read: "Ananya answered on P-201" then
  // leaves Today and the Drawings count. A marker only, so no pause.
  const answer = d.answers.find((a) => a.to === me) ?? null;
  const [shown, setShown] = useState(answer);
  if (answer && answer.id !== shown?.id) setShown(answer);
  const reading = !!answer && (target || open === "talk");
  const markSeen = useEffectEvent(() => demo.seeDrawing(d.id, me));
  useEffect(() => {
    if (reading) markSeen();
  }, [reading, answer?.id]);

  const chip = drawingChip(d);
  const flag = d.openFlag;
  const flagWithArchitect = flag?.state === "with-architect";
  // A flag waiting on the architect is answered by whoever may answer it; the Head Architect only watches.
  const canUpload = firm.canUploadDrawing(d.id, me) && (!flagWithArchitect || mayAnswer);
  const reUpload = canUpload && flagWithArchitect && d.rev > 0;
  const canReply = mayAnswer && d.rev > 0;
  const canAccept = accept && firm.canReceiveDrawing(d.id, me);
  const canFlag = firm.canFlagDrawing(d.id, me);
  const talks = d.comments.filter((c) => c.kind !== "chase").length;
  const showTalk = firm.canCommentDrawing(d.id, me) || talks > 0;
  // A question waiting on me stands out as Answer: the site's question on the drawing's own
  // architect, an architect's question on the site people of the house.
  const q = d.openQuery;
  const answerDue = !!q && firm.canCommentDrawing(d.id, me) && (q.waitingOn === "architect" ? d.by === me : q.waitingOn === "site" && side === "site");
  const hasHistory = d.revisions.length > 0 || d.flags.length > 0;

  const toggle = (next: Exclude<Open, null>) => {
    if (open === next) {
      if (pause.pending !== null) pause.cancel();
      setOpen(null);
    } else setOpen(next);
  };
  const close = () => setOpen(null);

  // A new revision of a drawing already issued is a quiet icon; a first upload or a re-upload for a flag says so.
  const quiet = d.rev > 0 && !reUpload;
  const project = showProject ? projectTitle({ name: d.projectName, code: d.projectCode }, role) : null;
  const sub = [project, d.by === me ? null : first(d.byName), d.extra ? null : d.discipline].filter(Boolean).join(" · ");
  const shell = variant === "inner" ? "glass-inner" : "glass-row";

  return (
    <li
      ref={(el) => {
        own.current = el;
        rowRef?.(el);
      }}
      id={anchor ? drawingAnchor(d.id) : d.id}
      className={`${shell} @container scroll-mt-28 px-3 py-2.5 ${focused || target ? "ring-2 ring-laterite/60" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 @xl:grid @xl:grid-cols-[4.75rem_minmax(0,1fr)_auto] @4xl:grid-cols-[4.75rem_minmax(0,1fr)_auto_auto]">
        <span className="flex w-[4.75rem] shrink-0 flex-col items-start gap-1">
          <span className="figure text-15 text-ink">{d.sheet}</span>
          <GfcChip tag={d.tag} words={d.tagWords} />
        </span>
        <div className="min-w-0 flex-[1_1_12rem]">
          {href ? (
            // On a phone the title is the row's way in: a 44 px tap target (the padding reaches into
            // the row's own space, so the row keeps its height).
            <Link href={href} className="link relative line-clamp-2 text-15 font-semibold text-ink max-md:-my-[11px] max-md:py-[11px] md:line-clamp-1">
              {d.title}
            </Link>
          ) : (
            <p className="line-clamp-2 text-15 font-semibold text-ink md:line-clamp-1">{d.title}</p>
          )}
          {/* Two lines on a narrow row, so the condition after the days ("starts when …") stays in sight. */}
          <p className="line-clamp-2 text-13 text-ink-soft">
            {drawingWhen(d)}
            {sub ? ` · ${sub}` : ""}
          </p>

          <TimelineMeter d={d} className="mt-1" />
          {d.siteRisk && (d.state === "pending" || d.correcting) && <p className="truncate text-13 text-brass-deep">{d.siteWords}</p>}
          {d.state === "pending" && d.chasedWords && <p className="truncate text-13 text-ink-soft">{d.chasedWords}</p>}
        </div>
        <span className="flex items-center gap-1.5">
          <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
        </span>
        <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5 empty:hidden @xl:col-[2/-1] @4xl:col-auto @4xl:ml-0">
          {canAccept && (
            <button type="button" className={open === "accept" ? rowBtn : rowPrimary} aria-expanded={open === "accept"} onClick={() => toggle("accept")}>
              {open === "accept" ? (
                "Close"
              ) : (
                <>
                  <IconCheck /> Accept
                </>
              )}
            </button>
          )}
          {canFlag && (
            <button
              type="button"
              className={rowBtn}
              aria-expanded={open === "flag"}
              aria-label={open === "flag" ? `Close flag on ${d.sheet}` : `Flag ${d.sheet} back to ${first(d.byName)}`}
              onClick={() => toggle("flag")}
            >
              {open === "flag" ? "Close" : flag?.state === "with-pm" ? "Flag again" : "Flag back"}
            </button>
          )}
          {canReply && (
            <button type="button" className={open === "reply" ? rowBtn : rowPrimary} aria-expanded={open === "reply"} onClick={() => toggle("reply")}>
              {open === "reply" ? (
                "Close"
              ) : (
                <>
                  <IconSend /> Reply
                </>
              )}
            </button>
          )}
          {canUpload &&
            (quiet && open !== "upload" ? (
              <button
                type="button"
                className={`${rowBtn} size-11 p-0`}
                aria-expanded={false}
                aria-label={`Upload ${d.sheet} revision ${d.rev + 1}`}
                title={`Upload revision ${d.rev + 1}`}
                onClick={() => toggle("upload")}
              >
                <IconUpload />
              </button>
            ) : (
              <button
                type="button"
                className={open !== "upload" && (flagWithArchitect || d.alert || d.overdue) ? rowPrimary : rowBtn}
                aria-expanded={open === "upload"}
                aria-label={open === "upload" ? `Close upload of ${d.sheet}` : `${reUpload ? "Re-upload" : "Upload"} ${d.sheet}`}
                onClick={() => toggle("upload")}
              >
                {open === "upload" ? (
                  "Close"
                ) : (
                  <>
                    <IconUpload /> {reUpload ? "Re-upload" : "Upload"}
                  </>
                )}
              </button>
            ))}
          {d.state === "pending" && d.alert && <ChaseButton d={d} me={me} />}
          {showTalk && (
            <button
              type="button"
              className={answerDue && open !== "talk" ? rowPrimary : rowBtn}
              aria-expanded={open === "talk"}
              aria-label={answerDue ? `Answer the question on ${d.sheet}` : `Questions on ${d.sheet}${talks > 0 ? `, ${talks}` : ""}`}
              onClick={() => toggle("talk")}
            >
              <IconChat />
              {/* The word beside the icon, not the icon alone (F68). */}
              {answerDue && open !== "talk" ? " Answer" : " Questions"}
              {!(answerDue && open !== "talk") && talks > 0 ? <span className="figure"> {talks}</span> : null}
            </button>
          )}
          {hasHistory && (
            <button
              type="button"
              className={rowBtn}
              aria-expanded={open === "history"}
              aria-label={`History of ${d.sheet}`}
              onClick={() => toggle("history")}
            >
              <IconHistory /> History
            </button>
          )}
          {stageHref && (
            <Link href={stageHref} className="link inline-flex min-h-11 items-center gap-1.5 px-2 text-15 text-ink">
              Open stage <IconArrow />
            </Link>
          )}
        </span>
      </div>
      {flag && open !== "upload" && open !== "reply" && open !== "accept" && open !== "history" && <FlagLine flag={flag} />}
      {open !== "talk" && <QueryLine d={d} />}
      {open !== "talk" && shown && !d.openQuery && <AnswerLine answer={shown} />}
      {open === "upload" && <UploadForm d={d} by={me} onDone={close} />}
      {open === "accept" && <AcceptForm d={d} by={me} onDone={close} />}
      {open === "flag" && <FlagBackForm d={d} by={me} onDone={close} />}
      {open === "reply" && flag && <ReplyForm flag={flag} by={me} onDone={close} />}
      {open === "talk" && <Thread d={d} me={me} />}
      {open === "history" && <History d={d} />}
    </li>
  );
}
