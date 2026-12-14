/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProspectPage } from "@/components/bd/prospect-page";

/** A few lead numbers are built ahead; any other id opens too, and an unknown one shows a "not found" card. */
const PREBUILT = Array.from({ length: 20 }, (_, i) => `pr-${String(i + 1).padStart(2, "0")}`);

export function generateStaticParams() {
  return PREBUILT.map((id) => ({ id }));
}

// Business development, one prospect under discussion: the enquiry and where it stands.
export default function BdProspectPage({ params }: PageProps<"/staff/bd/prospects/[id]">) {
  return (
    <Suspense>
      <ProspectFromParams params={params} />
    </Suspense>
  );
}

async function ProspectFromParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProspectPage id={id} />;
}
