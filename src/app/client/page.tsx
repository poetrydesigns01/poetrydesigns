/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { ApprovalsCard } from "@/components/client-home/approvals-card";
import { useClientHome } from "@/components/client-home/data";
import { ElevationPanel } from "@/components/client-home/elevation-panel";
import { KeyFigures } from "@/components/client-home/key-figures";
import { NextActionCard } from "@/components/client-home/next-action";
import { NpsCard } from "@/components/client-home/nps-card";
import { StageRail } from "@/components/client-home/stage-rail";
import { TeamCard } from "@/components/client-home/team-card";
import { WeekOnSite } from "@/components/client-home/week-on-site";
import "@/components/client-home/home.css";
import { client } from "@/lib/demo-data";
import { CLIENT_STAGES_HREF } from "@/lib/project-routes";

// Iyer Residence home: what is next for her (the next payment first, with GST, while one is
// due), her front elevation with the house rising (the one whole-house figure staff see too),
// this week on site (the photos, how far and the remarks the site posted on Saturday), three
// figures, the approvals stage by stage, and the timeline down the right side. Only this
// house: another house of hers is one line in her person menu. After a stage, one feedback
// question (0 to 10) sits under the greeting until answered.

export default function ClientHome() {
  const home = useClientHome();
  const { timeline } = home;

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5 lg:py-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid min-w-0 content-start gap-4 lg:gap-5">
        <header>
          <h1 className="display text-32 text-ink">Hello, {client.firstName}</h1>
        </header>

        <NpsCard />

        <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
          <NextActionCard actions={home.actions} count={home.count} />
          <ElevationPanel
            progress={home.progress}
            elevation={home.frontElevation}
            taskFigures={home.weeks[0]?.stage !== home.progress.milestone}
          />
        </div>

        <WeekOnSite weeks={home.weeks} allHref={CLIENT_STAGES_HREF.list} />

        <KeyFigures
          netCost={home.project?.netCost.amount ?? 0}
          paid={home.paid}
          handover={timeline?.handoverExpected ?? null}
          extraDays={timeline?.extraDays ?? 0}
        />

        <ApprovalsCard stages={home.designStages} />
      </div>

      <aside className="grid min-w-0 content-start gap-4 lg:gap-5" aria-label="Timeline and team">
        {timeline && (
          <div className="hidden lg:block">
            <StageRail timeline={timeline} progress={home.progress} />
          </div>
        )}
        <TeamCard />
      </aside>
    </div>
  );
}
