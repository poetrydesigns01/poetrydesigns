/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { dayWords } from "@/components/admin/admin-data";
import { Count, Empty, Icon, Initials, inrShort, Panel, StatCard } from "@/components/admin/glass-kit";
import { StatusChip } from "@/components/register/status-chip";
import { ThumbnailUpload } from "@/components/shared/thumbnail-upload";
import { useFirm, useSeesMoney, useSeesNetCost } from "@/lib/demo-store";
import type { FeeView } from "@/lib/fees";
import { SITE_ROLE_WORDS, type PersonId, type ProjectId } from "@/lib/firm-data";
import { datePart, formatShortDate, hours, inr, listWords } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { withProjectCodes } from "@/lib/project-label";
import { canSeeMoney, canSeeNetCost } from "@/lib/visibility";
import { PRICE_WORDS } from "@/lib/words";
import { ClientSignIn, clientsToSignIn } from "./client-sign-in";
import { NewClientPanels, TeamSuggestedPanel } from "./onboard-panels";
import { Fact, Stats } from "./record-kit";
import { requestTitle } from "./requests";
import { SiteWeeks } from "./site-progress";
import { InviteCard } from "./team";
import { useProjectViewer } from "./viewer";

// The project's facts, folded under its stages for business development, finance and the admin
// (Poetry, 19 Dec: one project page for every role; the stages, with how complete each is, run
// down it, and the instalments moved to the Money tab). Two figures (the contract value as
// signed, before GST, with the net cost under it once an addendum moved it; the expected
// handover), the week on site (the photos, % complete and remarks the site posted on Saturday,
// as the client sees them), the contract as a list of facts, the team as rows (the Project
// Manager and the site engineers by their own titles), the hand-off note, the client's latest
// score (0 to 10; the NPS counts each client's latest answer, so a project shows that score, not
// an NPS of its own), the architect fees, and (for the Project Head and the admin) the project's
// picture. ProjectTopPanels go above the stages: an invitation to answer, the clients' sign-in
// (S5; first while one of them still has to sign in and the viewer sends invites, business
// development or the admin), a suggested team to confirm, and a new client's first design
// meeting, documents and details (their anchors, "#design-meeting", stay in view).
//
// The Net cost is theirs alone (canSeeNetCost); a role that sees no money at all (canSeeMoney)
// reads the built-up area for the contract value, the house for the contract, and no rate or fees.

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

/** What goes above the stages: an invitation to answer, the clients still to sign in, a suggested team to confirm. */
export function ProjectTopPanels({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const invite = firm.architectTeam(p.id).members.find((m) => m.personId === viewer.id && m.state === "invited");
  const sendsInvites = viewer.role === "bd" || viewer.admin;
  const signInFirst = sendsInvites && clientsToSignIn(firm, p.id);
  return (
    <>
      {invite && <InviteCard projectId={p.id} invite={invite} />}
      {signInFirst && <ClientSignIn projectId={p.id} canSend={sendsInvites} />}
      {/* A team the portal suggested when the workspace opened before step 4, until it is confirmed. */}
      <TeamSuggestedPanel projectId={p.id} />
      {/* A new client's first design meeting, documents and details, once there is any. */}
      <NewClientPanels projectId={p.id} />
      {!signInFirst && <ClientSignIn projectId={p.id} canSend={sendsInvites} />}
    </>
  );
}

export function ProjectFacts({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const money = useSeesMoney() && canSeeMoney(viewer.role);
  const net = useSeesNetCost() && canSeeNetCost(viewer.role);
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;

  const nps = firm.npsForProject(p.id);
  const latest = nps.latest;
  const earlier = nps.answers.slice(1, 4);
  const fees = firm.feesFor(p.id);
  const mayPicture = viewer.admin || viewer.id === p.team.head;
  // The area as signed: the original value at the signed rate (as the Estimate works it out).
  const signedArea = p.ratePerSqFt > 0 ? Math.round(p.originalValue / p.ratePerSqFt) : 0;

  const timeline = firm.timeline(p.id);

  const team: Member[] = [];
  const add = (id: PersonId, role: string) => {
    const known = team.find((m) => m.id === id);
    if (known) known.role = `${known.role} · ${role}`;
    else team.push({ id, role });
  };
  add(p.team.head, "Project Head");
  add(firm.advisorOf(p.id), "Contact");
  p.team.architects.forEach((id) => add(id, "Architect"));
  const manager = firm.projectManagerOf(p.id);
  if (manager) add(manager, SITE_ROLE_WORDS.role);
  p.team.engineers.filter((id) => id !== manager).forEach((id) => add(id, firm.isProjectManager(id) ? SITE_ROLE_WORDS.role : SITE_ROLE_WORDS.engineer));
  p.team.procurement.forEach((id) => add(id, "Procurement"));
  const onboarder = firm.person(p.onboardedBy)?.name ?? p.onboardedBy;

  // Columns follow the tab's own width: from 1280 px the chat panel sits beside it.
  return (
    <div className="grid gap-5 @container">
      <Stats cols={2} label="At a glance">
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
