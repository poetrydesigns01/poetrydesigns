/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { ArrowIcon } from "@/components/client-home/icons";
import { NoHouse } from "@/components/client-home/no-house";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { TeamCard } from "@/components/client-home/team-card";
import { GettingStartedTasks } from "@/components/onboarding/getting-started";
import { StartProgress } from "@/components/onboarding/start-bits";
import { useClientHouse, useGettingStarted } from "@/lib/demo-store";

// A new client's getting-started list for the house she is looking at: check her details, book
// the first design meeting, send her documents. Her team sits beside it to meet, not as a task.
// Once all three are done the page says so and points home. A client who is not new (the
// sample's) has nothing to set up here.

export default function ClientStartPage() {
  const house = useClientHouse();
  const gs = useGettingStarted();
  if (!house.projectId || !gs) return <NoHouse title="Getting started" />;

  if (!gs.isNew) {
    return (
      <div className={CLIENT_PAGE}>
        <PageHead title="Getting started" />
        <section className="glass grid justify-items-start gap-3 p-5 sm:p-6">
          <p className="display text-22 text-ink">Nothing to set up</p>
          <HomeLink />
        </section>
      </div>
    );
  }

  const allDone = gs.done === gs.total;

  return (
    <div className={CLIENT_PAGE}>
      <PageHead title="Getting started">
        <span className={`glass-chip ${allDone ? "chip-done" : ""}`}>{gs.words}</span>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 content-start gap-3">
          <StartProgress done={gs.done} total={gs.total} />
          {allDone && (
            <section className="glass-dark grid justify-items-start gap-3 p-5 sm:p-6" aria-labelledby="start-done">
              <h2 id="start-done" className="display text-32">
                All set
              </h2>
              <Link href="/client" className="btn btn-primary gap-2">
                Open my home
                <ArrowIcon />
              </Link>
            </section>
          )}
          <GettingStartedTasks key={house.projectId} projectId={house.projectId} gs={gs} />
        </div>

        <aside className="grid min-w-0 content-start" aria-label="Your team">
          <TeamCard title="Meet your team" />
        </aside>
      </div>
    </div>
  );
}

function HomeLink() {
  return (
    <Link href="/client" className="btn btn-glass gap-2">
      Open my home
      <ArrowIcon />
    </Link>
  );
}
