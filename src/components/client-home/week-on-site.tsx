/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { datePart, formatShortDate, formatStampShort } from "@/lib/format";
import { saturdayOnOrBefore, type ClientWeek } from "@/lib/site-stages";
import { ArrowIcon } from "./icons";
import { postedWords, WeekBar, WeekPhotos, WeekVideos } from "./week-kit";
import { today } from "@/lib/clock";

// The week on site, as the site team posted it for her on Saturday: the photos large across
// the panel (one lead, four beside it, each opening full size), then how far the stage has
// got, the stage and the day, and the remarks written for her. Earlier weeks are one tap away on the row of dates. Nothing
// internal shows here: no timings, no scores, and no names from the site: she reads "Posted by
// the site team" (Poetry, 12 Dec). WeekBody and WeekPicker are also what the staff's project
// record draws a week with, where the poster's name stays.

/** Who posted a week's photos, as the client reads it. */
export const SITE_TEAM_WORDS = "Posted by the site team";

/** The dates on the row: the newest weeks; the rest are on the timeline, inside their stage. */
const WEEKS_ON_ROW = 4;

/**
 * One week's body: the photos, the figure, the stage, the remarks and who wrote them.
 * `stack` (her home): the photos across the whole panel, the words under them. `beside` (the
 * staff's record): the photos at the left, the words at the right once the panel is wide.
 */
export function WeekBody({
  week,
  aside,
  layout = "stack",
  byTeam = false,
}: {
  week: ClientWeek;
  aside?: ReactNode;
  layout?: "stack" | "beside";
  /** The client's screens: the remarks say "Posted by the site team", not the engineer's name. */
  byTeam?: boolean;
}) {
  const caption = `${postedWords(week)} · ${week.work}`;
  return (
    <div className="week-body" data-layout={layout}>
      <div className="grid min-w-0 gap-2">
        <WeekPhotos week={week} caption={caption} />
        <WeekVideos videos={week.videos} />
      </div>
      <div className="week-words">
        <div className="grid gap-2">
          {/* A single stage's figure is always said with its stage: "Stage 4: 55%" (D2). */}
          <p className="grid gap-1">
            <span className="flex items-baseline gap-2">
              <span className="text-17 font-semibold text-ink">{week.stageName}:</span>
              <span className="figure text-32 leading-none text-ink">
                {week.percent}
                <span className="text-17">%</span>
              </span>
            </span>
            <span className="text-15 font-semibold leading-snug text-ink">{week.work}</span>
          </p>
          <WeekBar percent={week.percent} label={`${week.stageName}, ${week.work}`} />
        </div>
        {week.remarks && (
          <figure className="glass-inner grid gap-1.5 px-3.5 py-3">
            <blockquote className="text-17 leading-snug text-ink">{week.remarks}</blockquote>
            <figcaption className="text-13 text-ink-soft">
              {byTeam ? SITE_TEAM_WORDS : `${week.byName}${week.byTitle ? ` · ${week.byTitle}` : ""}`}
            </figcaption>
          </figure>
        )}
        {aside}
      </div>
    </div>
  );
}

/** Whether the newest week is last Saturday's (or newer): "This week on site" then, "Latest from site" when older. */
export function freshWeek(weeks: ClientWeek[]): boolean {
  return weeks.length > 0 && weeks[0].week >= saturdayOnOrBefore(today());
}

/** The row of dates under a week: the newest few, the one shown pressed, and a way to the rest. */
export function WeekPicker({
  weeks,
  shown,
  onChoose,
  allHref,
  allLabel = "All weeks",
  limit = WEEKS_ON_ROW,
}: {
  weeks: ClientWeek[];
  /** The id of the week on screen. */
  shown: string;
  onChoose: (id: string) => void;
  /** Where every week is listed, once there are more than the row holds. */
  allHref?: string;
  allLabel?: string;
  /** How many dates the row holds, newest first. */
  limit?: number;
}) {
  if (weeks.length <= 1) return null;
  const row = weeks.slice(0, limit);
  // Two uploads on one day are told apart by their time, and two in one minute by their order:
  // "11 Nov, 4:10 pm · 2" is the second upload of that minute.
  const repeated = (words: string[]) => new Set(words.filter((d, i) => words.indexOf(d) !== i));
  const sameDay = repeated(row.map((w) => datePart(w.at)));
  const timed = row.map((w) => (sameDay.has(datePart(w.at)) ? formatStampShort(w.at) : formatShortDate(w.at)));
  const sameTime = repeated(timed);
  const labels = timed.map((t, i) => (sameTime.has(t) ? `${t} · ${timed.slice(i).filter((x) => x === t).length}` : t));
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-ink/10 pt-3" role="group" aria-label="Weeks">
      {row.map((w, i) => {
        const on = w.id === shown;
        return (
          <button
            key={w.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChoose(w.id)}
            className={`figure inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-15 ${
              on ? "bg-rosewood font-semibold text-lime" : "bg-white/50 text-ink hover:bg-white/80"
            }`}
          >
            {labels[i]}
          </button>
        );
      })}
      {allHref && weeks.length > row.length && (
        <Link href={allHref} className="link ml-1 inline-flex min-h-11 items-center gap-1.5 text-15 text-ink">
          {allLabel}
          <ArrowIcon />
        </Link>
      )}
    </div>
  );
}

export function WeekOnSite({ weeks, allHref }: { weeks: ClientWeek[]; allHref?: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  if (weeks.length === 0) return null;
  const week = weeks.find((w) => w.id === chosen) ?? weeks[0];
  const latest = week.id === weeks[0].id;
  // "This week" while the newest upload is last Saturday's; older than that it says so.
  const fresh = freshWeek(weeks);

  return (
    <section className="glass-strong week-box grid gap-3 p-4 sm:p-5" aria-labelledby="week-title">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="grid gap-0.5">
          <p className="lettering text-ink-soft">Progress</p>
          <h2 id="week-title" className="display text-22 text-ink">
            {latest ? (fresh ? "This week on site" : "Latest from site") : "Earlier on site"}
          </h2>
        </div>
        <span className="glass-chip chip-progress" aria-live="polite">
          {postedWords(week)}
        </span>
      </div>

      <WeekBody week={week} byTeam />

      <WeekPicker weeks={weeks} shown={week.id} onChoose={setChosen} allHref={allHref} />
    </section>
  );
}
