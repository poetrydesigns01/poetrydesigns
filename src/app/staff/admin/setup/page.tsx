/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { SetupPage } from "@/components/admin/setup-page";

// Project types, specs, rack rates, drawings, stage materials, the catalogue, vendors, fees,
// notifications and the platform. The tab is in the address, so the page waits for it.
export default function AdminSetupPage() {
  return (
    <Suspense>
      <SetupPage />
    </Suspense>
  );
}
