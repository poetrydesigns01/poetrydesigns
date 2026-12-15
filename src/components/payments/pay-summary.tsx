/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { StatusChip } from "@/components/register/status-chip";
import { formatShortDate, inr } from "@/lib/format";
import { beforeGstWords, instalmentsPaid, paidSummary, type PaidSummary } from "@/lib/money";
import type { PaymentStageView } from "@/lib/portal";
import type { ChangePaymentView } from "@/lib/site-changes";
import { PRICE_WORDS } from "@/lib/words";

// The one rosewood hero on Payments: what is due next, with GST, and the stage it opens (the
// before-GST figure second and smaller), then how much of the with-GST total is paid, worked
// out with GST on both sides, and how many instalments that is. Each figure shows once. The paid
// line reads against her one total (`summary`, from clientMoney: the instalments and every
// approved change on site). An instalment received in part says what came in and what is left.
// A change on site still to pay is the hero when no instalment is due or marked paid: "All paid"
// only when nothing at all is owed.

/** What paying opens: the stage the site cannot start until this is received. */
function Unlocks({ n, name }: { n: number; name: string }) {
  return (
    <p className="mt-1.5 flex min-w-0 items-center gap-2 text-15">
      <span className="glass-chip">Opens stage {n}</span>
      <span className="min-w-0 truncate text-lime/80">{name}</span>
    </p>
  );
}

/**
 * Under an amount due: the before-GST figure when it is the whole instalment; when part of it is
 * already in, what was received and what is left ("₹2,50,000 received, ₹1,48,840 left").
 */
function BeforeGst({ stage, amount }: { stage: PaymentStageView; amount: number }) {
  if (stage.partWords) return <p className="figure text-15 text-lime/75">{stage.partWords}</p>;
  if (amount !== stage.total) return null;
  return <p className="figure text-15 text-lime/75">{beforeGstWords(stage.amount)}</p>;
}

export function PaySummary({
  stages,
  summary: given,
  changes = [],
}: {
  stages: PaymentStageView[];
  summary?: PaidSummary;
  changes?: ChangePaymentView[];
}) {
  if (stages.length === 0) {
    return (
      <section aria-label="Summary" className="glass-dark grid gap-1.5 p-5 sm:p-6">
        <p className="lettering text-lime/75">Payments</p>
        <p className="display text-32">Payment schedule coming</p>
      </section>
    );
  }

  const summary = given ?? paidSummary(stages);
  const count = instalmentsPaid(stages);
  const share = Math.min(1, summary.percent / 100);

  const due = stages.find((s) => s.state === "due");
  const made = stages.find((s) => s.state === "client-paid");
  const upcoming = stages.find((s) => s.state !== "paid");
  const change = changes.find((c) => c.state === "to-pay") ?? changes.find((c) => c.state === "to-confirm");
  // While an instalment is in part, the paid figure includes that part and the line above already
  // says it ("₹5,00,000 received, ₹5,27,780 left"): the count of instalments paid in full beside it
  // would read as a second paid total, so the percent stands alone then. The fold below says the count.
  const countWords = (due ?? made)?.partWords ? "" : count.words;

  return (
    <section id="due" aria-label="Summary" className="glass-dark grid scroll-mt-24 gap-5 p-5 sm:p-6 lg:gap-6">
      <div className="grid content-start gap-1.5">
        <p className="lettering text-lime/75">
          {due ? "Next payment" : made ? "Awaiting receipt" : change ? (change.state === "to-pay" ? "Next payment" : "Awaiting confirmation") : upcoming ? "Next instalment" : "Payments"}
        </p>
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
            {due.unlocks && !due.unlocksBegun && <Unlocks n={due.unlocks} name={due.name} />}
          </>
        ) : made ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="figure text-32">{inr(made.outstanding)}</span>
              <span className="text-15 text-lime/75">{PRICE_WORDS.withGst}</span>
            </p>
            {made.partWords && <p className="figure text-15 text-lime/75">{made.partWords}</p>}
            <p className="flex flex-wrap items-center gap-2 text-15 text-lime/80">
              <span>{made.instalmentLabel}</span>
              <StatusChip tone="waiting">Payment made</StatusChip>
            </p>
            {made.unlocks && !made.unlocksBegun && <Unlocks n={made.unlocks} name={made.name} />}
          </>
        ) : change ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="figure text-32">{inr(change.outstanding)}</span>
              <span className="text-15 text-lime/75">{PRICE_WORDS.withGst}</span>
            </p>
            <p className="figure text-15 text-lime/75">{beforeGstWords(change.amount)}</p>
            <p className="flex flex-wrap items-center gap-2 text-15 text-lime/80">
              <span className="min-w-0">
                {change.what} · Change at stage {change.n}
              </span>
              {change.state === "to-confirm" && <StatusChip tone="waiting">Payment made</StatusChip>}
            </p>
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
        ) : summary.owed > 0 ? (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="figure text-32">{inr(summary.owed)}</span>
            <span className="text-15 text-lime/75">{PRICE_WORDS.withGst} to pay</span>
          </p>
        ) : (
          <p className="figure text-32">All paid</p>
        )}
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-15">
          <span>
            <span className="figure">{summary.percentWords}</span>
            {countWords && <span className="text-lime/75"> · {countWords}</span>}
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
