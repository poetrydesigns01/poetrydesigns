/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { PricingDecision, ScheduleDecision as RevisedScheduleDecision } from "@/components/pricing/client-decisions";
import { useFirm } from "@/lib/demo-store";

// Her two decisions on the cottage, now the general revised pricing ones: the revised pricing,
// which becomes Addendum 1 to the agreement, then the payment schedule worked out on it. The
// figures, the seeded state and the two steps are the cottage's own (revisedPricingFor).

const COTTAGE = "iyer-cottage" as const;

export function EstimateDecision() {
  return <PricingDecision projectId={COTTAGE} />;
}

export function ScheduleDecision() {
  const firm = useFirm();
  const view = firm.revisedPricingFor(COTTAGE);
  if (view && view.scheduleState === null) {
    return <p className="text-15 text-ink-soft">Approve the pricing first. The schedule is worked out on it.</p>;
  }
  return <RevisedScheduleDecision projectId={COTTAGE} />;
}
