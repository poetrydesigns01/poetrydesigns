/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ReactNode } from "react";
import { formatDate, inr } from "@/lib/format";
import { gstPair, type PaidSummary } from "@/lib/money";
import { PRICE_WORDS } from "@/lib/words";
import { ContractIcon, KeyIcon, PaidIcon } from "./icons";

// Three figures: what the house costs her with GST (the net cost: the signed contract value
// with every addendum since, which the instalments follow), with the before-GST figure second
// and smaller; what she has paid, with GST, against that with-GST total; and the handover
// date, with the days her changes added in bold brick. The next payment is the first row of
// "Next for you", so it is not repeated here.

function Stat({ icon, label, className = "", children }: { icon: ReactNode; label: string; className?: string; children: ReactNode }) {
  return (
    <li className={`glass flex min-w-0 flex-col gap-2 p-3.5 sm:p-4 ${className}`}>
      <p className="flex items-center gap-2 text-ink-soft">
        <span className="grid size-7 flex-none place-items-center rounded-full bg-white/60 text-laterite">{icon}</span>
        <span className="lettering">{label}</span>
      </p>
      {children}
    </li>
  );
}

export function KeyFigures({
  netCost,
  paid,
  handover,
  extraDays,
  scheduled: hasSchedule = true,
}: {
  /** The net cost before GST (signed plus every addendum); 0 before the agreement. */
  netCost: number;
  /** With GST against the with-GST total (paidSummary). */
  paid: PaidSummary;
  handover: string | null;
  extraDays: number;
  /** The house has a payment schedule (hasPaymentSchedule): else "Payment schedule coming". */
  scheduled?: boolean;
}) {
  const price = gstPair(netCost);
  const scheduled = hasSchedule && paid.total > 0;

  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3" aria-label="Key figures">
      {netCost > 0 && (
        <Stat icon={<ContractIcon className="size-4" />} label={PRICE_WORDS.total}>
          <p className="figure text-17 text-ink min-[360px]:text-22">{inr(price.total)}</p>
          <p className="mt-auto text-13 text-ink-soft">
            {PRICE_WORDS.net} <span className="figure">{inr(price.amount)}</span> {PRICE_WORDS.beforeGst}
          </p>
        </Stat>
      )}
      <Stat icon={<PaidIcon className="size-4" />} label="Paid">
        {scheduled && paid.paid === 0 ? (
          <>
            <p className="text-17 text-ink min-[360px]:text-22">Nothing paid yet</p>
            <span className="mt-auto text-13 text-ink-soft">
              Of <span className="figure">{inr(paid.total)}</span> {PRICE_WORDS.withGst}
            </span>
          </>
        ) : scheduled ? (
          <>
            <p className="figure text-17 text-ink min-[360px]:text-22">{inr(paid.paid)}</p>
            <div className="mt-auto grid gap-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                <div className="h-full origin-left rounded-full bg-kota" style={{ transform: `scaleX(${paid.percent / 100})` }} />
              </div>
              <span className="text-13 text-ink-soft">
                {paid.percentWords} of <span className="figure">{inr(paid.total)}</span> {PRICE_WORDS.withGst}
              </span>
            </div>
          </>
        ) : (
          <p className="text-17 text-ink">Payment schedule coming</p>
        )}
      </Stat>
      <Stat
        icon={<KeyIcon className="size-4" />}
        label="Handover"
        className={netCost > 0 ? "col-span-2 md:col-span-1 lg:col-span-2 xl:col-span-1" : ""}
      >
        <p className="figure text-17 text-ink min-[360px]:text-22">{handover ? formatDate(handover) : "To be set"}</p>
        {extraDays > 0 && (
          <p className="late-text mt-auto text-15">
            +{extraDays} days<span className="max-xl:sr-only"> from changes</span>
          </p>
        )}
      </Stat>
    </ul>
  );
}
