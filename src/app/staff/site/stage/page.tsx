/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { SiteJump } from "@/components/site/site-jump";

// The stage is on Today now. This address (a row, a card or a saved link may still name it,
// with ?project=bhat) picks that site and goes on to its open stage on Today.
export default function SiteStagePage() {
  return (
    <Suspense>
      <SiteJump to="stage" />
    </Suspense>
  );
}
