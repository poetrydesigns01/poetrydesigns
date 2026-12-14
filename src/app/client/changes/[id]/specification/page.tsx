/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { Specification } from "./specification";

// The revised specification that came with a change. The sample's changes are drawn ahead; any
// other id opens too, and the page says plainly when her house has no such change.

const OPEN = ["terrace-jacuzzi", "living-glazing", "study-room"];

export function generateStaticParams() {
  return OPEN.map((id) => ({ id }));
}

export default function SpecificationPage({ params }: PageProps<"/client/changes/[id]/specification">) {
  return (
    <Suspense>
      <SpecificationFromParams params={params} />
    </Suspense>
  );
}

async function SpecificationFromParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Specification id={id} />;
}
