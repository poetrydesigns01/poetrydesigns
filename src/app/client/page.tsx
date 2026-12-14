/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRouter } from "next/navigation";
import { ApprovalsCard } from "@/components/client-home/approvals-card";
import { useClientHome } from "@/components/client-home/data";
import { ElevationPanel } from "@/components/client-home/elevation-panel";
import { KeyFigures } from "@/components/client-home/key-figures";
import { NextActionCard } from "@/components/client-home/next-action";
import { buildingStepOf, nextStepOf, NextStepCard } from "@/components/client-home/next-step";
import { NoHouse } from "@/components/client-home/no-house";
import { NpsCard } from "@/components/client-home/nps-card";
import { StageRail } from "@/components/client-home/stage-rail";
import { TeamCard } from "@/components/client-home/team-card";
import { WeekOnSite } from "@/components/client-home/week-on-site";
import { Welcome } from "@/components/client-home/welcome";
import "@/components/client-home/home.css";
import { GettingStartedCard } from "@/components/onboarding/getting-started";
import { FirstMeetingCard } from "@/components/onboarding/meeting-card";
import { CLIENT_START_HREF } from "@/lib/client-start";
import { useDemo, useGettingStarted } from "@/lib/demo-store";
import { CLIENT_STAGES_HREF } from "@/lib/project-routes";

// Her home, for the house she is looking at. A new client (in design, joined through her invite,
// with or without the sign-up paid) or a house brought in while being built first gets a welcome,
// once. In design: what is next for her, what Poetry does next, her designs as they come, three
// figures ("Payment schedule coming" until there is one), her team and the timeline. Once
// building: what is next for her (the next payment first, with GST, while one is due), her front
// elevation with the house rising (the one whole-house figure staff see too), this week on site,
// three figures, the approvals stage by stage, and the timeline down the right side. Another house
// of hers is one line in her person menu. After a stage, one feedback question (0 to 10) sits
// under the greeting until answered. A new client's welcome leads into her getting-started list
// (/client/start); after it, a compact "Getting started · 1 of 3 done" card sits under the
// greeting until all three tasks are done. Her first design meeting keeps its own card ("Your
// first meeting") until the day has passed, and says who moved it when the Project Head did.

export default function ClientHome() {
  const home = useClientHome();
  const demo = useDemo();
  const router = useRouter();
  const gs = useGettingStarted();
  const { firm, house, project, timeline } = home;

  if (!project) return <NoHouse title={house.person?.first ? `Hello, ${house.person.first}` : "Home"} />;

  const first = house.person?.first ?? "";
  const head = firm.person(project.team.head);
  const step =
    home.phase === "design"
      ? nextStepOf({
          payments: home.payments,
          designStages: home.designStages,
          timeline,
          headName: head?.first ?? "",
          scheduled: home.scheduled,
        })
      : buildingStepOf(home.progress);
  const welcomeKey = `welcome:${house.personId ?? ""}` as const;
  // New: a house brought in while being built, or a house in design she joined through an invite
  // (the sample's clients have none). The sign-up paid at signing does not count against it.
  const isNew = !!project.portalFrom || (home.phase === "design" && !!house.personId && !!firm.inviteOf(house.personId));

  if (isNew && house.personId && !demo.taught[welcomeKey]) {
    const poc = firm.person(firm.advisorOf(project.id));
    // Her contacts are business development and the Project Head (Poetry, 12 Dec): the site team
    // talks to the architects, never to her directly.
    const team = [
      ...(poc ? [{ role: "Your point of contact, client relations", name: poc.name, phone: poc.phone }] : []),
      ...(head ? [{ role: "Project Head", name: head.name, phone: head.phone }] : []),
    ];
    return (
      <Welcome
        first={first}
        project={project}
        team={team}
        step={step}
        payments={home.payments}
        scheduled={home.scheduled}
        cta={gs?.show ? "Get started" : undefined}
        onOpen={() => {
          demo.teach(welcomeKey);
          if (gs?.show) router.push(CLIENT_START_HREF);
        }}
      />
    );
  }

  // Her first design meeting stays in view until its day has gone by (none on the sample).
  const meeting = firm.designMeeting(project.id);

  const figures = (
    <KeyFigures
      netCost={home.money?.netCost ?? project.netCost.amount}
      paid={home.paid}
      handover={timeline?.handoverExpected ?? null}
      extraDays={timeline?.extraDays ?? 0}
      scheduled={home.scheduled}
    />
  );
  const rail = timeline && (
    <div className="hidden lg:block">
      <StageRail timeline={timeline} progress={home.progress} portalFrom={project.portalFrom} projectId={project.id} />
    </div>
  );

  if (home.phase === "design") {
    return (
      <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5 lg:py-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 content-start gap-4 lg:gap-5">
          <header>
            <h1 className="display text-32 text-ink">Hello, {first}</h1>
          </header>

          {gs && <GettingStartedCard gs={gs} />}

          <FirstMeetingCard meeting={meeting} />

          <NpsCard />

          <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
            <NextActionCard actions={home.actions} count={home.count} />
            <NextStepCard step={step} />
          </div>

          <ApprovalsCard stages={home.designStages} />

          {figures}
        </div>

        <aside className="grid min-w-0 content-start gap-4 lg:gap-5" aria-label="Team and timeline">
          <TeamCard />
          {rail}
        </aside>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5 lg:py-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid min-w-0 content-start gap-4 lg:gap-5">
        <header>
          <h1 className="display text-32 text-ink">Hello, {first}</h1>
        </header>

        {gs && <GettingStartedCard gs={gs} />}

        <FirstMeetingCard meeting={meeting} />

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

        {figures}

        <ApprovalsCard stages={home.designStages} />
      </div>

      <aside className="grid min-w-0 content-start gap-4 lg:gap-5" aria-label="Timeline and team">
        {rail}
        <TeamCard />
      </aside>
    </div>
  );
}
