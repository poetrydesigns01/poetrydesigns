/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { StatusChip } from "@/components/register/status-chip";
import type { ClientNextItem } from "@/lib/client-next";

// The revised pricing (or its new payment schedule) waiting for her, on Payments: the Payments
// badge counts it (client-next.ts), so the page the badge opens shows it, with one way in.

export function PricingCard({ items }: { items: ClientNextItem[] }) {
  const pricing = items.filter((x) => x.kind === "pricing");
  if (pricing.length === 0) return null;
  return (
    <section className="glass grid gap-2 p-2 sm:p-3" aria-label="Revised pricing">
      {pricing.map((x) => (
        <Link
          key={x.key}
          href={x.href}
          className="glass-row grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-3"
        >
          <span className="grid min-w-0 gap-0.5">
            <span className="text-17 font-semibold text-ink">
              {x.key.endsWith(":schedule") ? x.title : "Revised pricing to approve"}
            </span>
            <span className="figure truncate text-13 text-ink-soft">{x.subject}</span>
          </span>
          <span className="flex flex-wrap items-center justify-end gap-2">
            <StatusChip tone={x.chip.tone}>{x.chip.words}</StatusChip>
            <span className="btn btn-primary min-h-11 text-15">{x.cta}</span>
          </span>
        </Link>
      ))}
    </section>
  );
}
