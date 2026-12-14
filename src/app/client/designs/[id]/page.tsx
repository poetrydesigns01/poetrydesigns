/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { DESIGN_STAGES } from "@/lib/portal-data";
import { DesignViewer } from "./design-viewer";

// Every design item of the workflow, the same ids on every house, is drawn ahead. Any other id
// opens too: the viewer says plainly when the house she is looking at has no such design.
const IDS = DESIGN_STAGES.flatMap((stage) => stage.tasks);

export function generateStaticParams() {
  return IDS.map((id) => ({ id }));
}

export default function DesignPage({ params }: PageProps<"/client/designs/[id]">) {
  return (
    <Suspense>
      <DesignFromParams params={params} />
    </Suspense>
  );
}

async function DesignFromParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DesignViewer id={id} />;
}
