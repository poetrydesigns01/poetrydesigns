/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectEstimate } from "@/components/project/estimate";
import { MoneyOnly } from "@/components/project/project-frame";
import { projectIdOf } from "../project-id";

// The signed agreement and estimate, and the revised pricing section under them.
export default function Page({ params }: PageProps<"/staff/projects/[id]/estimate">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return (
    <MoneyOnly>
      <ProjectEstimate projectId={projectId} />
    </MoneyOnly>
  );
}
