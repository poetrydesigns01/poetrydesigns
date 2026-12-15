/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { dated, Empty, IconArrow, Panel, StepDots } from "@/components/architect/glass-ui";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { EmptyCard } from "@/components/shared/empty-card";
import { useDemo, useFirm } from "@/lib/demo-store";
import { DESK_HREF } from "@/lib/desk";
import type { DraftView } from "@/lib/firm";
import { ONBOARDING } from "@/lib/prospects";
import { useActor, useMe } from "./prospect-bits";
import { draftNextWords, draftTitle, openedTitle } from "./draft-steps";
import { DraftsPanel } from "./approvals";
import { InviteLine } from "./client-invites";

// Onboarding: clients being set up (the four steps as dots) and the ones opened, each opened
// one with its clients' sign-in status ("Not signed in · Resend" or "Signed in 4 Dec").
// "+ New client" starts a new empty draft; a lead who pays the sign-up arrives here filled in
// from the enquiry. No slots, no limit. The Business Head also sees the executives' drafts,
// whose rates below the sheet he approves; the admin sees every draft.

/** A draft someone has started: created here, saved once, or filled in from a lead. */
function started(d: DraftView): boolean {
  return !d.opened && (!!d.startedAt || d.stepsDone > 0 || !!d.fromProspect);
}

export function OnboardList() {
  const firm = useFirm();
  const demo = useDemo();
  const meId = useMe();
  const actor = useActor();
  const pause = usePause();
  const router = useRouter();
  const actorRole = firm.person(actor)?.role;
  // The admin looks after every client; BD sees their own, the Business Head his executives' too.
  const admin = actorRole === "admin";
  const mayStart = actorRole === "bd" || admin;
  const drafts = admin ? firm.drafts : firm.drafts.filter((d) => d.by === meId);
  const working = drafts.filter(started).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const opened = drafts.filter((d) => d.opened).sort((a, b) => (b.openedAt ?? "").localeCompare(a.openedAt ?? ""));
  const team = !admin && firm.isBusinessHead(meId) ? firm.drafts.filter((d) => d.by !== meId && started(d)) : [];
  const signedUpOn = (prospectId?: string) => (prospectId ? firm.prospect(prospectId)?.signUp?.on : undefined);
  const owner = (d: DraftView) => (d.by !== meId || admin ? (firm.person(d.by)?.first ?? "") : "");

  const newClient = () => {
    if (pause.pending !== null) return;
    const { createDraft } = demo;
    pause.start({
      what: "A new client in Onboarding",
      commit: () => {
        const id = createDraft(actor);
        if (id) router.push(DESK_HREF.onboard(id));
      },
    });
  };

  return (
    <>
      <StaffBoard
        place={ONBOARDING}
        headline={working.length === 0 ? "Nothing in setup" : `${working.length} in setup`}
        primary={mayStart ? { label: "New client", onClick: newClient } : undefined}
        chip={false}
      />
      {working.length === 0 && team.length === 0 && opened.length === 0 ? (
        <div className="mt-6 grid gap-4 lg:mt-8">
          <EmptyCard
            words="New clients appear here: start one, or mark a lead's sign-up paid"
            icon="file"
            action={{ label: "Leads under discussion", href: DESK_HREF.prospects }}
          />
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-4 lg:mt-8 min-[1200px]:grid-cols-2">
          <Panel title="Setting up">
            {working.length === 0 ? (
              <Empty>None</Empty>
            ) : (
              <ul className="grid grid-cols-1 gap-1">
                {working.map((d) => {
                  const signedUp = signedUpOn(d.fromProspect?.prospectId);
                  const who = owner(d);
                  return (
                    <li key={d.id}>
                      <Link
                        href={DESK_HREF.onboard(d.id)}
                        className="glass-row flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-laterite"
                      >
                        <span className="min-w-0 flex-[1_1_10rem]">
                          <span className="block truncate text-15 font-semibold text-ink">{draftTitle(d)}</span>
                          <span className="block text-13 text-ink-soft">
                            {who ? `${who} · ` : ""}
                            {draftNextWords(d, firm)}
                          </span>
                        </span>
                        {d.rateApproval?.blocked ? (
                          <StatusChip tone={d.rateApproval.tone}>Rate · {d.rateApproval.stateWords}</StatusChip>
                        ) : signedUp ? (
                          <StatusChip tone="done">Signed up {dated(signedUp)}</StatusChip>
                        ) : d.startedAt ? (
                          <span className="text-13 text-ink-soft">Started {dated(d.startedAt)}</span>
                        ) : null}
                        <StepDots done={d.stepsDone} label={`${d.stepsDone} of 4 steps`} />
                        <IconArrow className="text-ink-soft" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          {team.length > 0 && <DraftsPanel drafts={team} title="Executives" owners link={false} />}
          <Panel title="Opened">
            {opened.length === 0 ? (
              <Empty>None yet</Empty>
            ) : (
              <ul className="grid grid-cols-1 gap-1">
                {opened.map((d) => {
                  const project = d.projectId ? firm.project(d.projectId) : undefined;
                  const code = project?.code;
                  const title = openedTitle(d, project?.name);
                  return (
                    <li key={d.id} className="glass-row grid gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <Link
                        href={DESK_HREF.onboard(d.id)}
                        className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-laterite"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-15 font-semibold text-ink">{title}</span>
                          <span className="block text-13 text-ink-soft">
                            {[code, d.openedAt ? `Opened ${dated(d.openedAt)}` : "Opened", owner(d)].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <IconArrow className="shrink-0 text-ink-soft" />
                      </Link>
                      {d.projectId && (
                        <div role="group" className="min-w-0 sm:justify-self-end" aria-label={`Client sign-in, ${title}`}>
                          <InviteLine projectId={d.projectId} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
