/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { ClientWeek } from "@/lib/site-stages";
import { stageFigure } from "@/lib/words";
import { postedWords, WeekBar, WeekPhotos, WeekVideos } from "./week-kit";
import { SITE_TEAM_WORDS } from "./week-on-site";

// The weeks the site posted while a stage was being built, inside that stage on the timeline:
// the day, how far the stage had got, a row of small photos (each opens full size) and the
// remarks, posted by the site team (she is not given the engineer's name). Newest first.

export function StageWeeks({ weeks, stageName }: { weeks: ClientWeek[]; stageName: string }) {
  if (weeks.length === 0) return null;
  return (
    <section aria-label={`On site, ${stageName}`} className="grid gap-2">
      <p className="lettering px-1 text-ink-soft">On site</p>
      <ul className="grid gap-2">
        {weeks.map((week) => (
          <li key={week.id} className="glass-inner grid gap-2.5 p-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="glass-chip">{postedWords(week)}</span>
              <span className="figure text-17 text-ink">{stageFigure(week.stage, week.percent)}</span>
              <span className="min-w-24 max-w-64 flex-1">
                <WeekBar percent={week.percent} label={`${stageName}, ${postedWords(week)}`} />
              </span>
            </p>
            <WeekPhotos week={week} caption={`${postedWords(week)} · ${week.work}`} layout="strip" />
            {week.remarks && <p className="max-w-[62ch] text-15 text-ink">{week.remarks}</p>}
            <WeekVideos videos={week.videos} />
            <p className="text-13 text-ink-soft">{SITE_TEAM_WORDS}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
