/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { SiteJump } from "@/components/site/site-jump";

// Site photos are posted on a stage's own screen now. This address (with ?project=bhat) goes on
// to the photos of that site's open stage.
export default function SiteUpdatePage() {
  return (
    <Suspense>
      <SiteJump to="photos" />
    </Suspense>
  );
}
