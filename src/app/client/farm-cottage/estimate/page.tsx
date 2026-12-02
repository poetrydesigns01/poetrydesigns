/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { ClientPricingPage } from "@/components/pricing/client-pricing";

// The cottage's revised pricing, on the general page: what changed, old against new before and
// with GST, her decision (Addendum 1), then the new payment schedule to approve. The address
// redirects to /client while each house keeps its own portal (next.config.ts); the cottage's
// pricing is reached from the home's next action, at /client/pricing.

export default function CottageEstimatePage() {
  return <ClientPricingPage projectId="iyer-cottage" />;
}
