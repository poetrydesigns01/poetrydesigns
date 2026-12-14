/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { EstimatePage } from "@/components/bd/estimate-page";
import { ESTIMATES } from "../estimates";

/** A few estimates are built ahead; any other project opens too, and one with no estimate shows a "not found" card. */
export function generateStaticParams() {
  return ESTIMATES.map((id) => ({ id }));
}

// Business development, one estimate on paper: the figures, the schedule, and a print.
export default function BdEstimatePage({ params }: PageProps<"/staff/bd/estimate/[id]">) {
  return (
    <Suspense>
      <EstimateFromParams params={params} />
    </Suspense>
  );
}

async function EstimateFromParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EstimatePage id={id} />;
}
