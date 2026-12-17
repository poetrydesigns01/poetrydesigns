/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { dayWords, stageChip } from "@/components/admin/admin-data";
import { Count, Empty, Icon, Initials, inrShort, Panel, StatCard } from "@/components/admin/glass-kit";
import { StatusChip } from "@/components/register/status-chip";
import { ThumbnailUpload } from "@/components/shared/thumbnail-upload";
import { useFirm, useSeesMoney, useSeesNetCost } from "@/lib/demo-store";
import type { FeeView } from "@/lib/fees";
import { SITE_ROLE_WORDS, type PersonId, type ProjectId } from "@/lib/firm-data";
import { datePart, formatShortDate, hours, inr, listWords } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { instalmentsPaid } from "@/lib/money";
import { PROJECT_HREF } from "@/lib/project-routes";
import { withProjectCodes } from "@/lib/project-label";
import { canSeeMoney, canSeeNetCost } from "@/lib/visibility";
import { PRICE_WORDS, stageFigure } from "@/lib/words";
import { ClientSignIn, clientsToSignIn } from "./client-sign-in";
import { NewClientPanels, TeamSuggestedPanel } from "./onboard-panels";
import { currentStage, Fact, StageStrip, Stats } from "./record-kit";
import { requestTitle } from "./requests";
import { SiteWeeks } from "./site-progress";
import { InviteCard } from "./team";
import { useProjectViewer } from "./viewer";

// The project at a glance: three figures (the contract value as signed, before GST, with the net
// cost under it once an addendum moved it; how complete the whole project is, "42%", the same
// figure as its card and the client's home, with the open stage's own figure and clock under it),
// the week on site (the photos, % complete and remarks the site posted on Saturday, as the
// client sees them), the contract as a list of facts, the team as rows (the Project Manager and
// the project engineers by their own titles), the
// hand-off note, the instalments as one strip with the one that matters now, the client's
// latest score (0 to 10; the NPS counts each client's latest answer, so a project shows that
// score, not an NPS of its own), the architect fees, and (for the Project Head and the admin)
// the project's picture. The clients' sign-in (S5) leads the page while one of them still has
// to sign in and the viewer sends invites (business development, the admin); otherwise it sits
// under the team.
//
// Business development, finance and the admin read it (the site and the architects open the
// shared project screen instead). The Net cost is theirs alone (canSeeNetCost); a role that
// sees no money at all (canSeeMoney) reads the built-up area for the contract value, the house
// for the contract, and no instalments, rate or fees.

type Member = { id: PersonId; role: string };

const BAND: Record<"promoter" | "passive" | "detractor", { words: string; tone: Tone }> = {
  promoter: { words: "Promoter", tone: "done" },
  passive: { words: "Passive", tone: "waiting" },
  detractor: { words: "Detractor", tone: "late" },
};

const FEE_CHIP: Record<FeeView["state"], { words: string; tone: Tone }> = {
  "with-client": { words: "With client", tone: "waiting" },
  approved: { words: "To bill", tone: "progress" },
  declined: { words: "Declined", tone: "locked" },
  billed: { words: "Billed", tone: "progress" },
  paid: { words: "Paid", tone: "done" },
  waived: { words: "Waived", tone: "done" },
};

export function ProjectOverview({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const money = useSeesMoney() && canSeeMoney(viewer.role);
  const net = useSeesNetCost() && canSeeNetCost(viewer.role);
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;

  const invite = firm.architectTeam(p.id).members.find((m) => m.personId === viewer.id && m.state === "invited");
  const nps = firm.npsForProject(p.id);
  const latest = nps.latest;
  const earlier = nps.answers.slice(1, 4);
  const fees = firm.feesFor(p.id);
  const mayPicture = viewer.admin || viewer.id === p.team.head;
  // The area as signed: the original value at the signed rate (as the Estimate works it out).
  const signedArea = p.ratePerSqFt > 0 ? Math.round(p.originalValue / p.ratePerSqFt) : 0;

  const stages = money ? firm.payments(p.id) : [];
  const now = currentStage(stages);
  const timeline = firm.timeline(p.id);
  // One whole-project figure, the same as the cards and the client's home: "42% complete". The
  // open stage's own figure always names its stage: "Stage 4: 55% · Day 17 of 28".
  const progress = firm.projectProgressView(p.id);
  const openStage = firm.stageBoard(p.id)?.open ?? null;

  const team: Member[] = [];
  const add = (id: PersonId, role: string) => {
    const known = team.find((m) => m.id === id);
    if (known) known.role = `${known.role} · ${role}`;
    else team.push({ id, role });
  };
  add(p.team.head, "Project Head");
  add(firm.advisorOf(p.id), "Contact");
  p.team.architects.forEach((id) => add(id, "Architect"));
  p.team.engineers.forEach((id) => add(id, firm.isProjectManager(id) ? SITE_ROLE_WORDS.role : SITE_ROLE_WORDS.engineer));
  p.team.procurement.forEach((id) => add(id, "Procurement"));
  const onboarder = firm.person(p.onboardedBy)?.name ?? p.onboardedBy;
  const sendsInvites = viewer.role === "bd" || viewer.admin;
  const signInFirst = sendsInvites && clientsToSignIn(firm, p.id);

  // Columns follow the tab's own width: from 1280 px the chat panel sits beside it.
  return (
    <div className="grid gap-5 @container">
      {invite && <InviteCard projectId={p.id} invite={invite} />}
      {signInFirst && <ClientSignIn projectId={p.id} canSend={sendsInvites} />}
      {/* A team the portal suggested when the workspace opened before step 4, until it is confirmed. */}
      <TeamSuggestedPanel projectId={p.id} />

      <Stats cols={3} label="At a glance">
        {/* The contract stays as signed; addenda move the net cost (Poetry, 4 Dec). */}
        {money ? (
          <StatCard
            label={PRICE_WORDS.contract}
            value={inrShort(p.signedContract.amount)}
            sub={
              net && p.netCostChanged
                ? `${PRICE_WORDS.net} ${inrShort(p.netCost.amount)} · both ${PRICE_WORDS.beforeGst}`
                : "Before GST"
            }
            icon="file"
          />
        ) : (
          <StatCard
            label="Built-up"
            value={p.builtUpArea > 0 ? p.builtUpArea.toLocaleString("en-IN") : "–"}
            sub={p.builtUpArea > 0 ? "sq ft" : "Not entered"}
            icon="file"
          />
        )}
        <StatCard
          label="Complete"
          value={`${progress.percent}%`}
          sub={
            openStage ? (
              <span className={openStage.late ? "late-text" : undefined}>
                {/* Each half keeps its words together, so "Day 14 of 28" never splits at a line end. */}
                <span className="whitespace-nowrap">{stageFigure(openStage.n, openStage.percent)}</span> ·{" "}
                <span className="whitespace-nowrap">{openStage.clockWords}</span>
              </span>
            ) : (
              progress.words || stageChip(p)
            )
          }
          icon="hammer"
        />
        <StatCard
          label="Handover"
          value={timeline ? dayWords(timeline.handoverExpected) : "–"}
          sub={
            timeline && timeline.extraDays > 0 ? (
              <span className="late-text">+{timeline.extraDays} days</span>
            ) : timeline ? (
              "On plan"
            ) : undefined
          }
          icon="clock"
        />
      </Stats>

      <SiteWeeks projectId={p.id} />

      {stages.length > 0 && (
        <Panel
          title="Instalments"
          aside={
            <Link href={PROJECT_HREF.stages(p.id)} className="link inline-flex min-h-11 items-center gap-1 text-15">
              Stages <Icon name="arrow" />
            </Link>
          }
        >
          <div className="grid gap-4 px-1">
            <p className="text-15 text-ink">{instalmentsPaid(stages).words}</p>
            <StageStrip stages={stages} />
            {now && (
              <div className="glass-inner flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3">
                <span className="grid min-w-0">
                  <span className="lettering text-ink-soft">{now.instalmentLabel}</span>
                  <span className="truncate text-15 font-semibold">{now.name}</span>
                </span>
                <span className="flex flex-wrap items-center gap-3">
                  {/* Received in part: what is left, and what came in, as Money in says it. */}
                  <span className="grid justify-items-end">
                    <span className="figure text-17">{inr(now.partWords ? now.outstanding : now.total)}</span>
                    <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
                    {now.partWords && <span className="figure text-13 text-ink-soft">{now.partWords}</span>}
                  </span>
                  <StatusChip tone={now.tone}>{now.status}</StatusChip>
                </span>
              </div>
            )}
          </div>
        </Panel>
      )}

      <div className="grid gap-5 @2xl:grid-cols-2">
        <Panel title={money ? "Contract" : "House"}>
          {/* Category and code are in the header above, so they are not said twice. */}
          <dl className="grid grid-cols-2 gap-x-6 px-1 [&>div:last-child]:border-b-0">
            <Fact label="Clients" wide>
              {listWords(p.clients)}
            </Fact>
            <Fact label="Signed">{p.signedOn ? dayWords(p.signedOn) : "–"}</Fact>
            <Fact label="Built-up">
              {p.builtUpArea > 0 ? (
                <>
                  <span className="figure">{p.builtUpArea.toLocaleString("en-IN")}</span> sq ft
                </>
              ) : (
                <span className="text-ink-soft">Not entered</span>
              )}
              {/* An addendum may have added area since signing: say the signed figure too, so it
                  agrees with the Estimate and the agreement ("3,200 sq ft at ₹2,600"). */}
              {signedArea > 0 && signedArea !== p.builtUpArea && (
                <span className="block text-13 text-ink-soft">
                  <span className="figure">{signedArea.toLocaleString("en-IN")}</span> sq ft as signed
                </span>
              )}
            </Fact>
            {money && (
              <Fact label="Rate">
                {p.ratePerSqFt > 0 ? (
                  <>
                    <span className="figure">{inr(p.ratePerSqFt)}</span> / sq ft
                  </>
                ) : (
                  <span className="text-ink-soft">Not entered</span>
                )}
              </Fact>
            )}
            <Fact label="Perimeter">
              {p.plotPerimeter > 0 ? (
                <>
                  <span className="figure">{p.plotPerimeter}</span> ft
                </>
              ) : (
                <span className="text-ink-soft">Added on the first site visit</span>
              )}
            </Fact>
            <Fact label="Address" wide>
              <span className="block">
                Layout <span className="figure">{p.layout.toUpperCase()}</span> · Plot <span className="figure">{p.plotNo}</span>
              </span>
              {p.address}
            </Fact>
          </dl>
        </Panel>

        <Panel
          title="Team"
          aside={
            <Link href={`/staff/projects/${p.id}/team`} className="link inline-flex min-h-11 items-center gap-1 text-15">
              Team <Icon name="arrow" />
            </Link>
          }
        >
          <ul className="grid gap-1">
            {team.map((m) => {
              const person = firm.person(m.id);
              return (
                <li key={m.id} className="glass-row flex items-center gap-3 px-3 py-2">
                  <Initials name={person?.name ?? m.id} />
                  <span className="min-w-0 flex-1 truncate text-15 font-semibold">{person?.name ?? m.id}</span>
                  <span className="glass-chip shrink-0">{m.role}</span>
                </li>
              );
            })}
          </ul>
          {p.handoff && (
            <figure className="glass-inner mt-3 grid gap-1.5 px-3 py-3">
              <blockquote className="text-15">&ldquo;{withProjectCodes(p.handoff, firm.projects, viewer.role)}&rdquo;</blockquote>
              <figcaption className="lettering text-ink-soft">
                {onboarder}
                {p.onboardedOn ? ` · ${dayWords(p.onboardedOn)}` : ""}
              </figcaption>
            </figure>
          )}
        </Panel>
      </div>

      {/* A new client's first design meeting, documents and details, once there is any. */}
      <NewClientPanels projectId={p.id} />

      {!signInFirst && <ClientSignIn projectId={p.id} canSend={sendsInvites} />}

      <div className={`grid items-start gap-5 @xl:grid-cols-2 ${mayPicture ? "@4xl:grid-cols-3" : ""}`}>
        <Panel title="Client score" aside={latest ? <span className="glass-chip">{latest.point}</span> : undefined}>
          {latest ? (
            <div className="grid gap-3 px-1">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className={`figure text-32 leading-none ${latest.band === "detractor" ? "late-text" : "text-ink"}`}>{latest.score}</span>
                <span className="text-13 text-ink-soft">/ 10</span>
                <StatusChip tone={BAND[latest.band].tone}>{BAND[latest.band].words}</StatusChip>
              </p>
              {latest.comment && (
                <blockquote className="glass-inner px-3 py-2.5 text-15">&ldquo;{latest.comment}&rdquo;</blockquote>
              )}
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 text-ink-soft">
                <span>{formatShortDate(datePart(latest.at))}</span>
                {earlier.length > 0 && (
                  <span>
                    · Before <span className="figure text-ink">{earlier.map((a) => a.score).join(", ")}</span>
                  </span>
                )}
                <span>· {nps.answers.length === 1 ? "1 answer" : `${nps.answers.length} answers`}</span>
              </p>
            </div>
          ) : (
            <Empty>No score yet</Empty>
          )}
        </Panel>

        {money && (
          <Panel title="Fees" aside={<Count n={fees.length} />}>
            {fees.length === 0 ? (
              <Empty>No fees</Empty>
            ) : (
              <ul className="grid gap-1">
                {fees.map((f) => {
                  const r = firm.clientRequest(f.requestId);
                  const chip = FEE_CHIP[f.state];
                  return (
                    <li key={f.requestId} className="glass-row flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2.5">
                      <span className="grid min-w-0 flex-[1_1_9rem]">
                        <span className="truncate text-15 font-semibold">{r ? requestTitle(r) : f.requestId}</span>
                        <span className="truncate text-13 text-ink-soft">
                          {[hours(f.hours), f.invoiceNo ?? formatShortDate(datePart(f.generatedAt))].join(" · ")}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="grid justify-items-end">
                          <span className={`figure text-15 ${f.state === "waived" ? "text-ink-soft line-through" : ""}`}>{inr(f.total)}</span>
                          <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
                        </span>
                        <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}

        {mayPicture && (
          <Panel title="Picture">
            <ThumbnailUpload projectId={p.id} by={viewer.admin ? undefined : viewer.id} className="px-1" />
          </Panel>
        )}
      </div>
    </div>
  );
}
