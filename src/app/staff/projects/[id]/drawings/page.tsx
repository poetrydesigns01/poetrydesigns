/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectDrawings } from "@/components/drawings/project-drawings";
import { projectIdOf } from "../project-id";

// The drawings the architects issue to site, stage by stage, with upload, receipt and flags.
export default function Page({ params }: PageProps<"/staff/projects/[id]/drawings">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  if (!projectId) notFound();
  return <ProjectDrawings projectId={projectId} />;
}
