/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { SiteJump } from "@/components/site/site-jump";

// A stage has its own screen now (/staff/projects/bhat/stage/4). This address (a row, a card or
// a saved link may still name it, with ?project=bhat) goes on to that site's open stage.
export default function SiteStagePage() {
  return (
    <Suspense>
      <SiteJump to="stage" />
    </Suspense>
  );
}
