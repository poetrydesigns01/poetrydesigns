/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectUpdates } from "@/components/project/updates";
import { projectIdOf } from "../project-id";

// The project's chat with the client as its own screen (the Chat button below 1280 px).
export default function Page({ params }: PageProps<"/staff/projects/[id]/updates">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  if (!projectId) notFound();
  return <ProjectUpdates projectId={projectId} />;
}
