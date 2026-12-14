/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { StatusChip } from "@/components/register/status-chip";
import { useClientHouse, useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { datePart, formatDate, formatStampShort, inr, inrDelta } from "@/lib/format";
import type { RevisedPricingView } from "@/lib/pricing";
import type { Tone } from "@/lib/portal";
import { PRICE_WORDS } from "@/lib/words";
import { PricingDecision, ScheduleDecision } from "./client-decisions";
import { ScheduleTable, WhatChanged } from "./pricing-kit";

// Revised pricing for the client: after design, the signed rate stays and the final area and
// the add-ons are priced on top. Their sum is the Net cost; her contract value stays as signed.
// One page: the total with GST first and largest (the net cost before GST under it), beside the
// contract value (or what it was, after an earlier addendum) and the change, each with GST first, then what changed, her decision, then the instalments as
// they will be and, once the pricing is approved, the schedule to approve. Approving makes it
// the next addendum to her agreement. Each figure shows once.

function clientState(view: RevisedPricingView): { tone: Tone; words: string } {
  if (view.state === "sent") return { tone: "waiting", words: "To approve" };
  if (view.state === "returned") return { tone: "progress", words: "Question sent" };
  if (view.scheduleState === "waiting") return { tone: "waiting", words: "Schedule to approve" };
  return { tone: "done", words: "Approved" };
}

/**
 * The revised pricing she may see, across her own houses only (useClientHouse), the one waiting
 * on her first; drafts stay with staff.
 */
function useClientPricing(): { list: RevisedPricingView[]; current: ProjectId | null } {
  const firm = useFirm();
  const { houses, projectId } = useClientHouse();
  const rank = (v: RevisedPricingView) => (v.waitingOn === "client" ? 0 : v.state === "returned" ? 1 : 2);
  const list = firm.revisedPricing
    .filter((v) => v.forClient && houses.some((h) => h.id === v.projectId))
    .sort((a, b) => rank(a) - rank(b) || (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  return { list, current: projectId };
}

export function ClientPricingPage({ projectId }: { projectId?: ProjectId }) {
  const { list, current } = useClientPricing();
  // The house she is looking at, while it waits on her; else whichever of hers waits; else hers.
  const view = projectId
    ? (list.find((v) => v.projectId === projectId) ?? null)
    : (list.find((v) => v.projectId === current && v.waitingOn === "client") ??
      list.find((v) => v.waitingOn === "client") ??
      list.find((v) => v.projectId === current) ??
      list[0] ??
      null);

  return (
    <div className={CLIENT_PAGE}>
      <PageHead title="Revised pricing">{view && <span className="glass-chip">{view.projectName}</span>}</PageHead>
      {view ? (
        <PricingBody view={view} />
      ) : (
        <section className="glass grid justify-items-start gap-3 p-5 sm:p-6">
          <p className="text-17">Nothing to approve.</p>
          <Link href="/client" className="btn btn-glass">
            Home
          </Link>
        </section>
      )}
    </div>
  );
}

function PricingBody({ view }: { view: RevisedPricingView }) {
  const firm = useFirm();
  const project = firm.project(view.projectId);
  const state = clientState(view);
  const head = project ? firm.person(project.team.head) : undefined;
  const approved = view.state === "approved";
  // What the net cost moved from: the contract value as signed, or the net cost an earlier
  // addendum left (then "Was", since the contract value is only ever the signed figure).
  const fromSigned = view.previous.amount === view.contract.amount;
  // The net cost after every addendum, when it is not this pricing's own (a later change).
  const netNow = project && project.netCost.amount !== view.next.amount ? project.netCost.amount : null;

  return (
    <>
      <section aria-labelledby="rp-new" className="glass-dark grid gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div className="grid gap-1">
          <p className="flex flex-wrap items-center gap-2">
            <span id="rp-new" className="lettering text-lime/75">
              {PRICE_WORDS.total}
            </span>
            <StatusChip tone={state.tone}>{state.words}</StatusChip>
          </p>
          <p className="figure display-lg">{inr(view.next.total)}</p>
          <p className="text-15 text-lime/80">
            {PRICE_WORDS.net} <span className="figure">{inr(view.next.amount)}</span> {PRICE_WORDS.beforeGst}
            {view.validUntil && view.state === "sent" && <> · Valid until {formatDate(view.validUntil)}</>}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 md:text-right">
          <div>
            <dt className="lettering text-lime/75">{fromSigned ? PRICE_WORDS.contract : "Was"}</dt>
            <dd className="grid">
              <span className="figure text-22">{inr((fromSigned ? view.contract : view.previous).total)}</span>
              <span className="text-13 text-lime/75">
                <span className="figure">{inr((fromSigned ? view.contract : view.previous).amount)}</span> {PRICE_WORDS.beforeGst}
              </span>
            </dd>
          </div>
          <div>
            <dt className="lettering text-lime/75">Change</dt>
            <dd className="grid">
              <span className="figure text-22">{inrDelta(view.difference.total)}</span>
              <span className="text-13 text-lime/75">
                <span className="figure">{inrDelta(view.difference.amount)}</span> {PRICE_WORDS.beforeGst}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-5">
        <section aria-labelledby="rp-what" className="glass-strong grid gap-4 p-4 sm:p-5">
          <h2 id="rp-what" className="text-17 font-semibold">
            What changed
          </h2>
          <WhatChanged view={view} />
        </section>

        <div className="grid min-w-0 gap-4 lg:gap-5">
          <section aria-labelledby="rp-decide" id="decide" className="glass grid scroll-mt-24 gap-3 p-4 sm:p-5">
            <h2 id="rp-decide" className="text-17 font-semibold">
              Your decision
            </h2>
            {(view.note || view.sentNote) && view.state !== "returned" && (
              <div className="glass-inner grid gap-1 p-3">
                <p className="lettering text-ink-soft">From {firm.person(view.sentBy ?? view.savedBy)?.first ?? "Poetry"}</p>
                {view.sentNote && <p className="text-15">{view.sentNote}</p>}
                {view.note && <p className="text-15">{view.note}</p>}
              </div>
            )}
            {view.state === "returned" && view.returned ? (
              <div className="grid gap-2">
                <p className="text-17">Your question is with {head?.first ?? "the team"}.</p>
                <div className="glass-inner grid gap-1 p-3">
                  <p className="lettering text-ink-soft">You asked · {formatStampShort(view.returned.at)}</p>
                  <p className="text-15">{view.returned.note}</p>
                </div>
              </div>
            ) : (
              <PricingDecision projectId={view.projectId} />
            )}
          </section>

          {approved && project && (
            <section aria-labelledby="rp-history" className="glass grid gap-2 p-4 sm:p-5">
              <h2 id="rp-history" className="lettering text-ink-soft">
                Value history
              </h2>
              <ul className="grid gap-1.5">
                {project.valueHistory.map((row, i) => (
                  <li key={`${row.label}-${i}`} className="flex items-baseline justify-between gap-3">
                    <span className="grid min-w-0">
                      <span className="truncate text-15">{i === 0 ? "Contract value" : row.label}</span>
                      {row.at && <span className="text-13 text-ink-soft">{formatDate(datePart(row.at))}</span>}
                    </span>
                    <span className="figure text-15 whitespace-nowrap">{i === 0 ? inr(row.amount) : inrDelta(row.amount)}</span>
                  </li>
                ))}
                {netNow !== null && (
                  <li className="flex items-baseline justify-between gap-3 border-t border-ink/10 pt-1.5">
                    <span className="text-15 font-semibold">Net cost, before GST</span>
                    <span className="figure text-15 font-semibold whitespace-nowrap">{inr(netNow)}</span>
                  </li>
                )}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* From 1024 px the table keeps the left column and the note and decision the right, as above. */}
      <section
        id="schedule"
        aria-labelledby="rp-schedule"
        className="glass-strong grid scroll-mt-24 items-start gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-x-8"
      >
        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 id="rp-schedule" className="text-17 font-semibold">
              {approved ? "Payment schedule" : "New instalments"}
            </h2>
            <span className="text-13 text-ink-soft">With GST</span>
          </div>
          <ScheduleTable rows={view.schedule} />
        </div>
        <div className="grid min-w-0 gap-4 lg:sticky lg:top-24 lg:pt-10">
          {view.gap.noteWithGst && <p className="text-15 text-ink-soft">{view.gap.noteWithGst}</p>}
          {view.scheduleState !== null ? (
            <ScheduleDecision projectId={view.projectId} />
          ) : (
            <p className="text-15 text-ink-soft">Approve the pricing first.</p>
          )}
        </div>
      </section>
    </>
  );
}
