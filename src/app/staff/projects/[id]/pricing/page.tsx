/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffRevisedPricing } from "@/components/pricing/staff-pricing";
import { projectIdOf } from "../project-id";

// Revised pricing after design: the signed rate, the final area and the add-ons, sent to the client.
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  if (!projectId) notFound();
  return <StaffRevisedPricing projectId={projectId} />;
}
