/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectUpdates } from "@/components/project/updates";
import { projectIdOf } from "../project-id";

// The project's updates as their own screen (the button below 1280 px): the client chat for the
// people in it, the site updates (photos and videos) for the site, a plain card for finance.
export default function Page({ params }: PageProps<"/staff/projects/[id]/updates">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectUpdates projectId={projectId} />;
}
