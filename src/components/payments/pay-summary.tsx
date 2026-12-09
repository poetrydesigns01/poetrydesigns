/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { StatusChip } from "@/components/register/status-chip";
import { formatShortDate, inr } from "@/lib/format";
import { beforeGstWords, instalmentsPaid, paidSummary } from "@/lib/money";
import type { PaymentStageView } from "@/lib/portal";
import { PRICE_WORDS } from "@/lib/words";

// The one rosewood hero on Payments: what is due next, with GST, and the stage it opens (the
// before-GST figure second and smaller), then how much of the with-GST total is paid, worked
// out with GST on both sides, and how many instalments that is. Each figure shows once.

/** What paying opens: the stage the site cannot start until this is received. */
function Unlocks({ n, name }: { n: number; name: string }) {
  return (
    <p className="mt-1.5 flex min-w-0 items-center gap-2 text-15">
      <span className="glass-chip">Opens stage {n}</span>
      <span className="min-w-0 truncate text-lime/80">{name}</span>
    </p>
  );
}

/** The before-GST figure of an amount due, when it is the whole instalment. */
function BeforeGst({ stage, amount }: { stage: PaymentStageView; amount: number }) {
  if (amount !== stage.total) return null;
  return <p className="figure text-15 text-lime/75">{beforeGstWords(stage.amount)}</p>;
}

export function PaySummary({ stages }: { stages: PaymentStageView[] }) {
  if (stages.length === 0) {
    return (
      <section aria-label="Summary" className="glass-dark grid gap-1.5 p-5 sm:p-6">
        <p className="lettering text-lime/75">Payments</p>
        <p className="display text-32">Payment schedule coming</p>
      </section>
    );
  }

  const summary = paidSummary(stages);
  const count = instalmentsPaid(stages);
  const share = Math.min(1, summary.percent / 100);

  const due = stages.find((s) => s.state === "due");
  const made = stages.find((s) => s.state === "client-paid");
  const upcoming = stages.find((s) => s.state !== "paid");

  return (
    <section id="due" aria-label="Summary" className="glass-dark grid scroll-mt-24 gap-5 p-5 sm:p-6 lg:gap-6">
      <div className="grid content-start gap-1.5">
        <p className="lettering text-lime/75">{due ? "Next payment" : made ? "Awaiting receipt" : upcoming ? "Next instalment" : "Payments"}</p>
        {due ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="figure text-32">{inr(due.outstanding)}</span>
              <span className="text-15 text-lime/75">{PRICE_WORDS.withGst}</span>
            </p>
            <BeforeGst stage={due} amount={due.outstanding} />
            <p className="flex flex-wrap items-center gap-2 text-15 text-lime/80">
              <span>
                {due.instalmentLabel} · {due.dueDate ? `by ${formatShortDate(due.dueDate)}` : due.dueWeekLabel}
              </span>
              {due.overdueDays > 0 && <StatusChip tone="late">{due.status}</StatusChip>}
            </p>
            {due.unlocks && <Unlocks n={due.unlocks} name={due.name} />}
          </>
        ) : made ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="figure text-32">{inr(made.outstanding)}</span>
              <span className="text-15 text-lime/75">{PRICE_WORDS.withGst}</span>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-15 text-lime/80">
              <span>{made.instalmentLabel}</span>
              <StatusChip tone="waiting">Payment made</StatusChip>
            </p>
            {made.unlocks && <Unlocks n={made.unlocks} name={made.name} />}
          </>
        ) : upcoming ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="figure text-32">{inr(upcoming.total)}</span>
              <span className="text-15 text-lime/75">{PRICE_WORDS.withGst}</span>
            </p>
            <BeforeGst stage={upcoming} amount={upcoming.total} />
            <p className="text-15 text-lime/80">
              {upcoming.instalmentLabel} · {upcoming.dueWeekLabel}
            </p>
          </>
        ) : (
          <p className="figure text-32">All paid</p>
        )}
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-15">
          <span>
            <span className="figure">{summary.percentWords}</span>
            <span className="text-lime/75"> · {count.words}</span>
          </span>
          <span className="text-lime/75">
            <span className="figure text-lime">{inr(summary.paid)}</span> of <span className="figure">{inr(summary.total)}</span>{" "}
            {PRICE_WORDS.withGst}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-lime/15"
          role="progressbar"
          aria-label="Paid, with GST"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={summary.percent}
          aria-valuetext={`${summary.percentWords}, ${summary.words}`}
        >
          <div className="pay-fill h-full origin-left rounded-full bg-lime" style={{ transform: `scaleX(${share})` }} />
        </div>
      </div>
    </section>
  );
}
