/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm } from "@/lib/demo-store";
import { DRAWING_HREF } from "@/lib/drawing-schedule";
import type { ArchitectScore, DrawingFlagView, DrawingView } from "@/lib/drawings";
import type { PersonId } from "@/lib/firm-data";
import { datePart, daysBetween, formatShortDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";

// An architect's drawing score and what it is made of: speed (drawings uploaded by their
// target, and how late the late ones were) and accuracy (flags from site, errors the Head
// Architect accepted, and how fast they were corrected). The figures come from
// firm.architectScore (lib/drawings.ts); these parts only draw them, the same on the team
// page, the architect's own page and the admin's appraisal.

/** The architect's own page: their score, its parts and the drawings behind it. */
export function scoreHref(person: PersonId): string {
  return `/staff/architect/team/${person}`;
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

/** The score in a ring out of 100. */
export function ScoreRing({ score, size = "lg" }: { score: ArchitectScore; size?: "lg" | "sm" }) {
  const r = 26;
  const length = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(1, score.score / 100));
  const box = size === "lg" ? "size-24 sm:size-28" : "size-14";
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${box}`} role="img" aria-label={`Score ${score.score} of 100, ${score.bandWords}`}>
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
      <span aria-hidden="true" className={`figure relative leading-none text-ink ${size === "lg" ? "text-32" : "text-17"}`}>
        {score.score}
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

/** "2.5 d", "–". */
export function dayWords(days: number | null): string {
  if (days === null) return "–";
  return `${Number.isInteger(days) ? days : days.toFixed(1)} d`;
}

/** The two parts of a score, each with its facts. */
export function ScoreParts({ score }: { score: ArchitectScore }) {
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
        <Fact label="Avg days late" value={score.late === 0 ? "–" : dayWords(score.avgDaysLate)} late={score.avgDaysLate >= 3} />
      </Part>
      <Part label="Accuracy" value={score.accuracy} max={40} tone={partTone(score.accuracy, 40)}>
        <Fact label="Flags from site" value={score.escalations} late={score.escalations > 0} />
        <Fact label="Errors accepted" value={score.errors} late={score.errors > 0} />
        <Fact label="Corrections" value={score.rectifications === 0 ? "–" : `${score.rectifications} · ${dayWords(score.avgRectifyDays)}`} />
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
        <li>Speed, 60: on time share × 40, plus 20 less a point for each 0.7 day late on average.</li>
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

/** Days late on first upload, or still not uploaded past its target. 0 when on time. */
export function lateOf(d: DrawingView): number {
  if (d.firstUploadedAt) return Math.max(0, daysBetween(d.target, datePart(d.firstUploadedAt)));
  return d.daysToTarget < 0 ? d.daysLate : 0;
}

/** The drawings that count on the score, newest first. */
export function countedDrawings(drawings: DrawingView[]): DrawingView[] {
  const when = (d: DrawingView) => (d.firstUploadedAt ? datePart(d.firstUploadedAt) : d.target);
  return drawings.filter((d) => d.firstUploadedAt || d.daysToTarget < 0).sort((a, b) => when(b).localeCompare(when(a)) || a.sheet.localeCompare(b.sheet));
}

function DrawingChip({ d }: { d: DrawingView }) {
  const late = lateOf(d);
  if (!d.firstUploadedAt) return <StatusChip tone="late">{`Not uploaded · ${late} d`}</StatusChip>;
  if (late > 0) return <StatusChip tone="late">{`${late} d late`}</StatusChip>;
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
          const sub = `${d.projectName} · ${d.firstUploadedAt ? `Uploaded ${formatShortDate(datePart(d.firstUploadedAt))}` : `Due ${formatShortDate(d.target)}`}`;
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
    parts.push(`Corrected in ${Math.max(0, daysBetween(datePart(f.answer.at), datePart(f.rectifiedAt)))} d`);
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
      {tile("Score", s.score, s.bandWords, s.band === "low")}
      {tile("Speed", `${s.speed} / 60`, s.counted === 0 ? "Nothing due yet" : `${s.onTime} of ${s.counted} on time`, s.speed < 36)}
      {tile("Accuracy", `${s.accuracy} / 40`, `${s.escalations} flags · ${s.errors} errors`, s.accuracy < 24)}
      {tile(
        "Corrections",
        s.rectifications,
        s.rectifications > 0 ? `${dayWords(s.avgRectifyDays)} avg · ${s.slowRectifications} slow` : undefined,
        s.slowRectifications > 0,
      )}
    </dl>
  );
}
