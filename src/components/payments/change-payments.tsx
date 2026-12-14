/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import Link from "next/link";
import { StatusChip } from "@/components/register/status-chip";
import { inr } from "@/lib/format";
import type { ChangePaymentView } from "@/lib/site-changes";
import { PRICE_WORDS, stageName } from "@/lib/words";
import { CheckIcon } from "./icons";

// "Changes" on the client's Payments, under the instalments: each change on site she approved
// with a cost. It is paid apart from the instalments, by its own link, so it has its own line:
// what she asked for, the amount with GST, and where its payment stands (to pay; paid, waiting
// for confirmation; paid with the date). The amount is in her total from the day she approved
// it and in what she has paid once Poetry confirms the money. A change with no cost, or one
// cancelled after approval, is not listed. Each line opens the change, where she marks it paid.

export function ChangePayments({ changes }: { changes: ChangePaymentView[] }) {
  if (changes.length === 0) return null;
  return (
    <section id="changes" className="glass-strong scroll-mt-24 p-2 sm:p-3" aria-labelledby="change-payments-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 pb-1 pt-2">
        <h2 id="change-payments-heading" className="lettering text-ink-soft">
          Changes
        </h2>
        <p className="text-13 text-ink-soft">Paid apart from the instalments</p>
      </div>
      <ol>
        {changes.map((c) => (
          <li
            key={c.id}
            data-row-id={`change-pay:${c.id}`}
            className="glass-row grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 md:grid-cols-[2.25rem_minmax(0,1fr)_8.5rem_minmax(0,15rem)]"
          >
            <span className="pay-disc text-15 font-semibold" data-tone={c.state === "paid" ? "done" : "open"} aria-hidden="true">
              {c.state === "paid" ? <CheckIcon /> : "C"}
            </span>
            <span className="grid min-w-0">
              <Link href={c.clientHref} className="link justify-self-start text-15 font-semibold break-words text-ink">
                {c.what}
              </Link>
              <span className="text-13 text-ink-soft">Change at {stageName(c.n).toLowerCase()}</span>
            </span>
            <span className="grid justify-items-end text-right md:pr-4">
              <span className="figure text-15 text-ink">{inr(c.total)}</span>
              <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
            </span>
            <span className="col-span-3 flex flex-wrap items-center gap-2 min-[480px]:max-md:pl-12 md:col-span-1">
              <StatusChip tone={c.tone}>{c.clientWords}</StatusChip>
              {c.state === "to-pay" && (
                <Link href={c.clientHref} className="link inline-flex min-h-11 items-center text-15">
                  Open the change
                </Link>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
