/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { SiteJump } from "@/components/site/site-jump";

// Site photos are the week's upload on Today now. This address (with ?project=bhat) picks
// that site and goes on to Progress on Today.
export default function SiteUpdatePage() {
  return (
    <Suspense>
      <SiteJump to="progress" />
    </Suspense>
  );
}
