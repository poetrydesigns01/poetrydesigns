/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectDrawings } from "@/components/drawings/project-drawings";
import { projectIdOf } from "../project-id";

// The old Designs tab's address: the design sheets are now the first group of the Drawings tab,
// so it shows that tab (next.config.ts also sends the address on to /drawings).
export default function Page({ params }: PageProps<"/staff/projects/[id]/designs">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectDrawings projectId={projectId} />;
}
