/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm, useSeesArchitectScores, useSeesSiteScores, useStoreReady } from "@/lib/demo-store";
import { DRAWING_HREF, dayWords } from "@/lib/drawing-schedule";
import type { ArchitectScore, DrawingFlagView, DrawingView } from "@/lib/drawings";
import type { PersonId } from "@/lib/firm-data";
import { datePart, daysBetween, formatShortDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import type { SiteScore } from "@/lib/site-stages";

// An architect's drawing score and what it is made of: speed (drawings uploaded within their
// timeline, and how late the late ones were) and accuracy (flags from site, errors the Head
// Architect accepted, and how fast they were corrected). The figures come from
// firm.architectScore (lib/drawings.ts); these parts only draw them, the same on the team
// page, the architect's own page and the admin's appraisal. Only senior architects and the
// admin see a score (useSeesArchitectScores); a junior architect sees due dates and delays
// instead (TimingCard, DrawingTimes), which never read the score.
//
// The site team's delay score (firm.siteScoreFor: stage timelines 70, Saturday photos 30)
// draws with the same ring: SiteScoreFigures and SiteScoreFormula are its parts. Only the
// Project Manager and the admin see one (useShowsSiteScores); a project engineer never does.

/** The architect's own page: their score, its parts and the drawings behind it (due dates and delays for a junior). */
export function scoreHref(person: PersonId): string {
  return `/staff/architect/team/${person}`;
}

/**
 * Whether this tab shows architect scores, viewed as `viewer`: senior architects and the admin,
 * never a junior architect signed in. Never in the server's copy either: it is drawn before the
 * tab's session is known (as the default viewer), so a score there could reach a junior's page.
 */
export function useShowsScores(viewer: PersonId): boolean {
  const ready = useStoreReady();
  const sees = useSeesArchitectScores(viewer);
  return ready && sees;
}

/**
 * Whether this tab shows site delay scores, viewed as `viewer`: the Project Manager and the
 * admin, never a project engineer signed in. Never in the server's copy either, which is drawn
 * before the tab's session is known.
 */
export function useShowsSiteScores(viewer: PersonId): boolean {
  const ready = useStoreReady();
  const sees = useSeesSiteScores(viewer);
  return ready && sees;
}

const FILL: Record<Tone, string> = {
  done: "text-kota",
  waiting: "text-brass",
  late: "text-brick",
  locked: "text-ink/30",
  progress: "text-laterite",
};

const BAR: Record<Tone, string> = {
  done: "bg-kota",
  waiting: "bg-brass",
  late: "bg-brick",
  locked: "bg-ink/25",
  progress: "bg-laterite",
};

/** A score as the ring reads it: an architect's drawing score or a site delay score. */
export type RingScore = Pick<ArchitectScore, "score" | "bandWords" | "tone"> & { scoreWords?: string };

/** The score in a ring out of 100. `label` names it for a screen reader: "Delay score". */
export function ScoreRing({ score, size = "lg", label = "Score" }: { score: RingScore; size?: "lg" | "sm"; label?: string }) {
  const r = 26;
  const length = 2 * Math.PI * r;
  // A new architect's score reads "New" (fewer than 3 drawings counted): an empty ring.
  const fresh = score.scoreWords === "New";
  const share = fresh ? 0 : Math.max(0, Math.min(1, score.score / 100));
  const box = size === "lg" ? "size-24 sm:size-28" : "size-14";
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${box}`} role="img" aria-label={fresh ? `${label}: new, fewer than 3 drawings` : `${label} ${score.score} of 100, ${score.bandWords}`}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90" aria-hidden="true" focusable="false">
        <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth={size === "lg" ? 5 : 6} className="text-ink/10" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={size === "lg" ? 5 : 6}
          strokeLinecap="round"
          strokeDasharray={`${share * length} ${length}`}
          className={FILL[score.tone]}
        />
      </svg>
      <span aria-hidden="true" className={`figure relative leading-none text-ink ${fresh ? "text-15" : size === "lg" ? "text-32" : "text-17"}`}>
        {fresh ? "New" : score.score}
      </span>
    </span>
  );
}

/** One part of the score as a bar: "Speed 52 / 60". */
function Part({ label, value, max, tone, children }: { label: string; value: number; max: number; tone: Tone; children: ReactNode }) {
  const share = max === 0 ? 0 : Math.max(0, Math.min(1, value / max));
  return (
    <section aria-label={label} className="glass-inner grid min-w-0 content-start gap-2 p-3 sm:p-4">
      <p className="flex items-baseline justify-between gap-3">
        <span className="lettering text-ink-soft">{label}</span>
        <span className="text-15 text-ink-soft">
          <span className="figure text-22 text-ink">{value}</span> / {max}
        </span>
      </p>
      <span
        role="meter"
        aria-label={`${label}, ${value} of ${max}`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="block h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
      >
        <span className={`block h-full origin-left rounded-full ${BAR[tone]}`} style={{ transform: `scaleX(${share})` }} />
      </span>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1">{children}</dl>
    </section>
  );
}

function Fact({ label, value, late = false }: { label: string; value: ReactNode; late?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-13 text-ink-soft">{label}</dt>
      <dd className={`figure text-17 ${late ? "late-text" : "text-ink"}`}>{value}</dd>
    </div>
  );
}

function partTone(value: number, max: number): Tone {
  const share = max === 0 ? 1 : value / max;
  return share >= 0.8 ? "done" : share >= 0.6 ? "waiting" : "late";
}

/** "2.5 d", "–": an average, where the label already says days. */
function shortDays(days: number | null): string {
  if (days === null) return "–";
  return `${Number.isInteger(days) ? days : days.toFixed(1)} d`;
}

/** The two parts of a score, each with its facts. */
function ScoreParts({ score }: { score: ArchitectScore }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Part label="Speed" value={score.speed} max={60} tone={partTone(score.speed, 60)}>
        <Fact
          label="On time"
          value={score.counted === 0 ? "–" : `${score.onTime} of ${score.counted}`}
          late={score.onTimePercent !== null && score.onTimePercent < 80}
        />
        <Fact label="Share" value={score.onTimePercent === null ? "–" : `${score.onTimePercent}%`} />
        <Fact label="Late" value={score.late} late={score.late > 0} />
        <Fact label="Avg days late" value={score.late === 0 ? "–" : shortDays(score.avgDaysLate)} late={score.avgDaysLate >= 3} />
      </Part>
      <Part label="Accuracy" value={score.accuracy} max={40} tone={partTone(score.accuracy, 40)}>
        <Fact label="Flags from site" value={score.escalations} late={score.escalations > 0} />
        <Fact label="Errors accepted" value={score.errors} late={score.errors > 0} />
        <Fact label="Corrections" value={score.rectifications === 0 ? "–" : `${score.rectifications} · ${shortDays(score.avgRectifyDays)}`} />
        <Fact label="Slow corrections" value={score.slowRectifications} late={score.slowRectifications > 0} />
      </Part>
    </div>
  );
}

/** How the score is worked out, folded away. */
export function ScoreFormula() {
  return (
    <details className="group px-1">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-15 text-ink-soft hover:text-ink">How it is scored</summary>
      <ul className="grid gap-1 pb-2 text-13 text-ink-soft">
        <li>Speed, 60: share uploaded within the timeline × 40, plus 20 less a point for each 0.7 day late on average.</li>
        <li>Accuracy, 40: less 2 for each flag from site (not those closed as no error), 6 for each error accepted, 2 for each correction slower than 3 days.</li>
      </ul>
    </details>
  );
}

/** The score as a hero: ring, band and the parts. */
export function ScoreCard({ person, title = "Drawing score", aside }: { person: PersonId; title?: string; aside?: ReactNode }) {
  const firm = useFirm();
  const score = firm.architectScore(person);
  return (
    <section aria-label={title} className="glass-strong grid gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <ScoreRing score={score} />
        <div className="grid min-w-44 flex-1 gap-1.5">
          <p className="lettering text-ink-soft">{title}</p>
          <p className="flex flex-wrap items-center gap-2">
            <StatusChip tone={score.tone}>{score.bandWords}</StatusChip>
            {score.counted > 0 && <span className="text-15 text-ink-soft">{score.counted} drawings counted</span>}
          </p>
          {score.lines.length > 0 && <p className="text-15 text-ink">{score.lines.slice(0, 3).join(" · ")}</p>}
        </div>
        {aside && <div className="max-sm:basis-full">{aside}</div>}
      </div>
      <ScoreParts score={score} />
      <ScoreFormula />
    </section>
  );
}

// ---- The drawings behind it ----

/** Days late against its timeline: the first upload after its due date, or still not uploaded past it. 0 when on time. */
function lateOf(d: DrawingView): number {
  if (d.firstUploadedAt) return Math.max(0, d.uploadDaysLate ?? 0);
  return d.overdue ? d.daysLate : 0;
}

/** The day a drawing counts from: its first upload, else its due date. */
function countedOn(d: DrawingView): string {
  return d.firstUploadedAt ? datePart(d.firstUploadedAt) : (d.dueOn ?? d.target);
}

/** The drawings that count (uploaded, or not uploaded past their due date), newest first. */
function countedDrawings(drawings: DrawingView[]): DrawingView[] {
  return drawings
    .filter((d) => d.firstUploadedAt || d.overdue)
    .sort((a, b) => countedOn(b).localeCompare(countedOn(a)) || a.sheet.localeCompare(b.sheet));
}

function DrawingChip({ d }: { d: DrawingView }) {
  const late = lateOf(d);
  if (!d.firstUploadedAt) return <StatusChip tone="late">{`Not uploaded · ${dayWords(late)} late`}</StatusChip>;
  if (late > 0) return <StatusChip tone="late">{`${dayWords(late)} late`}</StatusChip>;
  return <StatusChip tone="done">On time</StatusChip>;
}

/** Drawings counted on the score: sheet, project, uploaded or due, and on time or late. */
export function ScoreDrawings({ person, limit = 8, links = true }: { person: PersonId; limit?: number; links?: boolean }) {
  const firm = useFirm();
  const [all, setAll] = useState(false);
  const rows = countedDrawings(firm.drawingsBy(person));
  const shown = all ? rows : rows.slice(0, limit);
  if (rows.length === 0) return <p className="px-1 py-3 text-15 text-ink-soft">No drawings due yet</p>;
  return (
    <div className="grid gap-2">
      <ul className="grid gap-1">
        {shown.map((d) => {
          const sub = `${d.projectName} · ${d.timelineWords} · ${d.firstUploadedAt ? `uploaded ${formatShortDate(datePart(d.firstUploadedAt))}` : `due ${formatShortDate(d.dueOn ?? d.target)}`}`;
          const flags = d.flags.filter((f) => f.architect === person);
          const body = (
            <>
              <span className="glass-chip figure w-16 shrink-0 justify-center">{d.sheet}</span>
              <span className="grid min-w-44 flex-1 sm:min-w-0">
                <span className="truncate text-15 text-ink">{d.title}</span>
                <span className="truncate text-13 text-ink-soft">{sub}</span>
              </span>
              <span className="ml-auto flex shrink-0 flex-wrap justify-end gap-1.5">
                {flags.map((f) => (
                  <StatusChip key={f.id} tone={f.answer?.answer === "accept" ? "late" : f.open ? "waiting" : "locked"}>
                    {f.answer?.answer === "accept" ? `${f.kindWords}, accepted` : f.state === "closed" ? "Not an error" : f.kindWords}
                  </StatusChip>
                ))}
                <DrawingChip d={d} />
              </span>
            </>
          );
          return (
            <li key={d.id}>
              {links ? (
                <Link
                  href={DRAWING_HREF.drawing(d.projectId, d.id)}
                  className="glass-row flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 hover:bg-white/60 sm:flex-nowrap"
                >
                  {body}
                </Link>
              ) : (
                <div className="glass-row flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 sm:flex-nowrap">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > limit && (
        <button type="button" className="btn btn-glass no-print min-h-11 justify-self-start px-4 text-15" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}

function flagSub(f: DrawingFlagView): string {
  const parts = [f.projectName, `Flagged by ${f.byName.split(" ")[0]} ${formatShortDate(datePart(f.at))}`];
  if (f.answer?.answer === "accept" && f.rectifiedAt) {
    parts.push(`Corrected in ${dayWords(Math.max(0, daysBetween(datePart(f.answer.at), datePart(f.rectifiedAt))))}`);
  }
  return parts.join(" · ");
}

/** Flags from site against the architect's drawings, open first. */
export function ScoreFlags({ person }: { person: PersonId }) {
  const firm = useFirm();
  const flags = firm.drawingFlags.filter((f) => f.architect === person).sort((a, b) => Number(b.open) - Number(a.open) || b.at.localeCompare(a.at));
  if (flags.length === 0) return <p className="px-1 py-3 text-15 text-ink-soft">No flags from site</p>;
  return (
    <ul className="grid gap-1">
      {flags.map((f) => (
        <li key={f.id} className="glass-row grid gap-1 px-3 py-2">
          <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <span className="min-w-0 text-15 text-ink">
              <span className="font-semibold">{f.kindWords}</span> on <span className="figure">{f.sheet}</span>
            </span>
            <StatusChip tone={f.tone}>{f.stateWords}</StatusChip>
          </p>
          <p className="truncate text-13 text-ink-soft">{flagSub(f)}</p>
          {f.note && <p className="text-13 text-ink-soft">“{f.note}”</p>}
        </li>
      ))}
    </ul>
  );
}

/** A compact row for a list of architects: initials, name, status, score. Links to their page. */
export function ScoreRow({
  person,
  status,
  reasons = [],
  href,
}: {
  person: PersonId;
  status?: "green" | "flag";
  reasons?: string[];
  href: string;
}) {
  const firm = useFirm();
  const p = firm.person(person);
  const score = firm.architectScore(person);
  const name = p?.name ?? person;
  return (
    <Link href={href} className="glass-row flex min-h-14 items-center gap-3 px-3 py-2.5 hover:bg-white/60">
      <ScoreRing score={score} size="sm" />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-15 font-semibold text-ink">{name}</span>
          {status === "green" && <StatusChip tone="done">On track</StatusChip>}
          {status === "flag" && <StatusChip tone="late">Flag</StatusChip>}
        </span>
        <span className="truncate text-13 text-ink-soft">
          {reasons.length > 0 ? reasons.slice(0, 2).join(" · ") : score.lines.slice(0, 2).join(" · ") || "No drawings due yet"}
        </span>
      </span>
      <StatusChip tone={score.tone} className="shrink-0 max-sm:hidden">
        {score.bandWords}
      </StatusChip>
    </Link>
  );
}

/** The score's figures as tiles, for a printed appraisal. */
export function ScoreFigures({ person }: { person: PersonId }) {
  const firm = useFirm();
  const s = firm.architectScore(person);
  const tile = (label: string, value: ReactNode, sub?: string, late = false) => (
    <div className="glass-inner grid min-w-0 content-start gap-0.5 px-3 py-2.5">
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className={`figure text-22 ${late ? "late-text" : "text-ink"}`}>{value}</dd>
      {sub && <dd className="truncate text-13 text-ink-soft">{sub}</dd>}
    </div>
  );
  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {tile("Score", s.scoreWords, s.band === "new" ? "Under 3 drawings" : s.bandWords, s.band === "low")}
      {tile("Speed", `${s.speed} / 60`, s.counted === 0 ? "Nothing due yet" : `${s.onTime} of ${s.counted} on time`, s.speed < 36)}
      {tile("Accuracy", `${s.accuracy} / 40`, `${s.escalations} flags · ${s.errors} errors`, s.accuracy < 24)}
      {tile(
        "Corrections",
        s.rectifications,
        s.rectifications > 0 ? `${shortDays(s.avgRectifyDays)} avg · ${s.slowRectifications} slow` : undefined,
        s.slowRectifications > 0,
      )}
    </dl>
  );
}

// ---- The site team's delay score ----

/** A site delay score's figures as tiles: the score, its two parts and the days late. */
export function SiteScoreFigures({ score }: { score: SiteScore }) {
  const tile = (label: string, value: ReactNode, sub?: string, late = false) => (
    <div className="glass-inner grid min-w-0 content-start gap-0.5 px-3 py-2.5">
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className={`figure text-22 ${late ? "late-text" : "text-ink"}`}>{value}</dd>
      {sub && <dd className="truncate text-13 text-ink-soft">{sub}</dd>}
    </div>
  );
  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {tile("Score", score.score, score.bandWords, score.band === "low")}
      {tile(
        "Timelines",
        `${score.timeline} / 70`,
        score.counted === 0 ? "No stage counted yet" : `${score.onTime} of ${score.counted} stages on time`,
        score.timeline < 42,
      )}
      {tile(
        "Photos",
        `${score.photos} / 30`,
        score.weeks === 0 ? "No Saturday due yet" : `${score.weeksOnTime} of ${score.weeks} Saturdays`,
        score.photos < 18,
      )}
      {tile(
        "Days late",
        score.late === 0 ? "–" : score.daysLate,
        score.late === 0 ? "Every stage on time" : `${score.late} ${score.late === 1 ? "stage" : "stages"} · ${shortDays(score.avgDaysLate)} avg`,
        score.late > 0,
      )}
    </dl>
  );
}

/** How a site delay score is worked out, folded away. */
export function SiteScoreFormula({ score }: { score: SiteScore }) {
  return (
    <details className="group px-1">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-15 text-ink-soft hover:text-ink">How it is scored</summary>
      <p className="max-w-[70ch] pb-2 text-13 text-ink-soft">{score.formula}</p>
    </details>
  );
}

// ---- Due dates and delays, with no score (junior architects) ----

type DrawingTiming = {
  /** Not uploaded, or being corrected. */
  open: number;
  /** Not uploaded past the due date. */
  lateNow: number;
  /** Started, due within the week. */
  dueSoon: number;
  /** Uploaded, or late now. */
  counted: number;
  onTime: number;
  late: number;
  /** Over the late ones; 0 with none. */
  avgDaysLate: number;
};

/** An architect's due dates and delays from their drawings alone: never the score. */
export function timingOf(drawings: DrawingView[]): DrawingTiming {
  const counted = countedDrawings(drawings);
  const lates = counted.map(lateOf).filter((n) => n > 0);
  return {
    open: drawings.filter((d) => d.state === "pending" || d.correcting).length,
    lateNow: drawings.filter((d) => d.overdue).length,
    dueSoon: drawings.filter((d) => d.dueSoon).length,
    counted: counted.length,
    onTime: counted.length - lates.length,
    late: lates.length,
    avgDaysLate: lates.length === 0 ? 0 : Math.round((lates.reduce((n, x) => n + x, 0) / lates.length) * 10) / 10,
  };
}

/** Due dates and delays as four tiles: late now, due this week, on time, and how late on average. */
export function TimingCard({ person, title = "Due dates and delays", aside }: { person: PersonId; title?: string; aside?: ReactNode }) {
  const firm = useFirm();
  const t = timingOf(firm.drawingsBy(person));
  const tile = (label: string, value: ReactNode, late = false) => (
    <div className="glass-inner grid min-w-0 content-start gap-0.5 px-3 py-2.5">
      <dt className="lettering truncate text-ink-soft">{label}</dt>
      <dd className={`figure text-22 ${late ? "late-text" : "text-ink"}`}>{value}</dd>
    </div>
  );
  return (
    <section aria-label={title} className="glass-strong grid gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="lettering text-ink-soft">{title}</p>
        {aside}
      </div>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tile("Late now", t.lateNow, t.lateNow > 0)}
        {tile("Due this week", t.dueSoon)}
        {tile("On time", t.counted === 0 ? "–" : `${t.onTime} of ${t.counted}`)}
        {tile("Days late, avg", t.late === 0 ? "–" : shortDays(t.avgDaysLate), t.avgDaysLate >= 3)}
      </dl>
    </section>
  );
}

/** Where one drawing stands for its architect: days late, due in N days, not started, or on time. */
function timeChip(d: DrawingView): { tone: Tone; words: string } {
  if (d.correcting) return { tone: "late", words: "Being corrected" };
  if (d.state === "pending") {
    if (d.overdue) return { tone: "late", words: `${dayWords(d.daysLate)} late` };
    if (d.clock === "waiting") return { tone: "locked", words: "Not started" };
    return { tone: d.dueSoon ? "waiting" : "locked", words: d.dueWords || d.clockWords };
  }
  const late = lateOf(d);
  return late > 0 ? { tone: "late", words: `${dayWords(late)} late` } : { tone: "done", words: "On time" };
}

/** Open first (late, then by due date, then not started), then uploaded, newest first. */
function timeOrder(drawings: DrawingView[]): DrawingView[] {
  const rank = (d: DrawingView) => (d.correcting ? 0 : d.overdue ? 1 : d.state === "pending" && d.clock !== "waiting" ? 2 : d.state === "pending" ? 3 : 4);
  return [...drawings].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    if (rank(a) === 4) return countedOn(b).localeCompare(countedOn(a)) || a.sheet.localeCompare(b.sheet);
    if (rank(a) === 1) return b.daysLate - a.daysLate;
    return a.expectedDueOn.localeCompare(b.expectedDueOn) || a.sheet.localeCompare(b.sheet);
  });
}

/** An architect's drawings with their timeline, due date and delay: no score. */
export function DrawingTimes({ person, limit = 8 }: { person: PersonId; limit?: number }) {
  const firm = useFirm();
  const [all, setAll] = useState(false);
  const rows = timeOrder(firm.drawingsBy(person));
  const shown = all ? rows : rows.slice(0, limit);
  if (rows.length === 0) return <p className="px-1 py-3 text-15 text-ink-soft">No drawings yet</p>;
  return (
    <div className="grid gap-2">
      <ul className="grid gap-1">
        {shown.map((d) => {
          const chip = timeChip(d);
          const when = d.firstUploadedAt
            ? `uploaded ${formatShortDate(datePart(d.firstUploadedAt))}`
            : d.dueOn
              ? `due ${formatShortDate(d.dueOn)}`
              : `after stage ${d.afterStage ?? d.stage - 1}`;
          return (
            <li key={d.id}>
              <Link
                href={DRAWING_HREF.drawing(d.projectId, d.id)}
                className="glass-row flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 hover:bg-white/60 sm:flex-nowrap"
              >
                <span className="glass-chip figure w-16 shrink-0 justify-center">{d.sheet}</span>
                <span className="grid min-w-44 flex-1 sm:min-w-0">
                  <span className="truncate text-15 text-ink">{d.title}</span>
                  <span className="truncate text-13 text-ink-soft">{`${d.projectName} · ${d.timelineWords} · ${when}`}</span>
                </span>
                <StatusChip tone={chip.tone} className="ml-auto shrink-0">
                  {chip.words}
                </StatusChip>
              </Link>
            </li>
          );
        })}
      </ul>
      {rows.length > limit && (
        <button type="button" className="btn btn-glass min-h-11 justify-self-start px-4 text-15" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}
