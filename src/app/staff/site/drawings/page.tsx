/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { SiteDrawings } from "@/components/site/site-drawings";

// A site's drawings. The site may come from the address, so the page waits for it.
export default function SiteDrawingsPage() {
  return (
    <Suspense>
      <SiteDrawings />
    </Suspense>
  );
}
