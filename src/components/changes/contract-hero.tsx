/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { withGst } from "@/lib/demo-data";
import { useFirm, useProjection } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { addDays, formatDate, inr, inrDelta } from "@/lib/format";
import { clientMoney } from "@/lib/money";
import { PRICE_WORDS } from "@/lib/words";

// What the home costs her now, with GST first and largest (the net cost before GST second and
// smaller), the contract value as signed (it never changes, Poetry 4 Dec) and what approved
// changes added, each with GST first, and the handover with its extra days.
// The handover and its days come from the plan, so a change approved before construction
// (already in the plan) adds none. While a change is previewed the figure and the handover
// show it. The preview of the architect's recommended changes lives in the older projection,
// which holds the sample's first house only (`withProjection`). The net cost and what changes
// added come from the firm for every house, a change she approved on site included.

export function ContractHero({ projectId, withProjection }: { projectId: ProjectId; withProjection: boolean }) {
  const projection = useProjection();
  const firm = useFirm();
  const timeline = firm.timeline(projectId);
  const { triedCost, triedDays, handoverAgreed, handoverTried } = projection;
  const tried = withProjection ? projection.tried : [];

  // The same net cost her Home, Record and Payments read (clientMoney): the contract value as
  // signed, every approved cost change and every approved change on site.
  const money = clientMoney(firm, projectId);
  const net = money?.netCost ?? 0;
  const addedCost = money?.added.amount ?? 0;
  const signed = net - addedCost;
  const previewing = tried.length > 0;
  const shown = previewing ? net + triedCost : net;
  // With GST: her one total (the rows she pays added up) and what changes added to the signed
  // total; a preview adds the tried changes to it.
  const shownTotal = previewing ? withGst(shown).total : (money?.total ?? withGst(shown).total);
  const addedTotal = money ? money.added.total : withGst(addedCost).total;
  const planned = timeline?.handoverExpected ?? (withProjection ? handoverAgreed : "");
  const handover = timeline ? (previewing ? addDays(planned, triedDays) : planned) : previewing ? handoverTried : planned;
  const extraDays = (timeline?.extraDays ?? 0) + (previewing ? triedDays : 0);

  return (
    <section
      aria-label={PRICE_WORDS.total}
      className="glass-dark grid gap-4 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] lg:gap-3"
    >
      <div className="min-w-0 lg:self-center lg:pr-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="lettering text-lime/75">{PRICE_WORDS.total}</p>
          {previewing && <span className="glass-chip chip-waiting">Preview</span>}
        </div>
        <p className="mt-1 figure display-lg" aria-live="polite">
          {inr(shownTotal)}
        </p>
        <p className="text-15 text-lime/75">
          {PRICE_WORDS.net} <span className="figure">{inr(shown)}</span> {PRICE_WORDS.beforeGst}
        </p>
        {previewing && (
          <p className="figure text-15 text-lime/75">
            {inrDelta(withGst(triedCost).total)} {PRICE_WORDS.withGst} if approved
          </p>
        )}
      </div>

      {/* "before GST" stays one unit: on a narrow tile it goes under the amount whole. */}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:contents">
        <div className="glass-inner px-3 py-2.5 lg:px-4 lg:py-3">
          <dt className="lettering text-lime/75">{PRICE_WORDS.contract}</dt>
          <dd className="grid">
            <span className="figure text-17 lg:text-22">{inr(money ? money.signed.total : withGst(signed).total)}</span>
            <span className="text-13 text-lime/75">
              <span className="figure">{inr(signed)}</span> <span className="whitespace-nowrap">{PRICE_WORDS.beforeGst}</span>
            </span>
          </dd>
        </div>
        <div className="glass-inner px-3 py-2.5 lg:px-4 lg:py-3">
          <dt className="lettering text-lime/75">{PRICE_WORDS.changes}</dt>
          <dd className="grid">
            <span className="figure text-17 lg:text-22">{inrDelta(addedTotal)}</span>
            <span className="text-13 text-lime/75">
              <span className="figure">{inrDelta(addedCost)}</span> <span className="whitespace-nowrap">{PRICE_WORDS.beforeGst}</span>
            </span>
          </dd>
        </div>
        <div className="glass-inner col-span-2 px-3 py-2.5 sm:col-span-1 lg:px-4 lg:py-3">
          <dt className="lettering text-lime/75">Handover</dt>
          <dd className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="figure text-17 lg:text-22">{handover ? formatDate(handover) : "To be set"}</span>
            {extraDays > 0 && <span className="glass-chip chip-late">+{extraDays} days</span>}
          </dd>
        </div>
      </dl>
    </section>
  );
}
