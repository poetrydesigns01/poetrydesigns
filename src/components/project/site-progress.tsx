/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { Empty, Panel } from "@/components/admin/glass-kit";
import { postedWords } from "@/components/client-home/week-kit";
import { freshWeek, WeekBody, WeekPicker } from "@/components/client-home/week-on-site";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { useProjectViewer } from "./viewer";
import "./site-progress.css";

// The site, on the project record, for any staff who open the project (the stage tiles went
// with the Stages tab on 19 Dec: the stages stand down the project's page).
//
// SiteWeeks (Project facts): the week's photos as the site posted them on Saturday, with the
// stage, % complete and the remarks; earlier weeks one tap away; and whether this week's are
// still due. No scores: those stay on the Project Manager's and the admin's screens.

/** The dates under the week on the record: two months of Saturdays. */
const WEEKS_SHOWN = 8;

export function SiteWeeks({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const [chosen, setChosen] = useState<string | null>(null);
  const weekly = firm.weeklyProgress(projectId);
  // The same weeks the client reads: photos, how far, remarks. Staff may read any project's.
  const weeks = firm.clientWeekly(projectId, viewer.id);
  if (weeks.length === 0 && !weekly.applies) return null;
  const week = weeks.find((w) => w.id === chosen) ?? weeks[0];
  const latest = !week || week.id === weeks[0].id;

  return (
    <Panel
      title={!latest ? "Earlier on site" : freshWeek(weeks) ? "This week on site" : "Latest from site"}
      className="week-box"
      aside={
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          {/* This Saturday's photos, while they are still to come or late. */}
          {weekly.marker && <StatusChip tone={weekly.tone}>{weekly.marker}</StatusChip>}
          {week && <span className="glass-chip">{postedWords(week)}</span>}
        </span>
      }
    >
      {week ? (
        <div className="grid gap-3 px-1">
          <WeekBody week={week} layout="beside" />
          <WeekPicker weeks={weeks} shown={week.id} onChoose={setChosen} limit={WEEKS_SHOWN} />
        </div>
      ) : (
        <Empty>No photos yet</Empty>
      )}
    </Panel>
  );
}
