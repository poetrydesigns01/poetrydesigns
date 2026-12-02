/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectSpecSheet } from "@/components/specs/spec-sheet";
import { projectIdOf } from "../../project-id";

// The spec the project was signed on, with its client's changed lines.
export default function Page({ params }: PageProps<"/staff/projects/[id]/estimate/spec">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  if (!projectId) notFound();
  return <ProjectSpecSheet projectId={projectId} />;
}
