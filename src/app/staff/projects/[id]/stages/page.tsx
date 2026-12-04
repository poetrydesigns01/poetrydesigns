/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectProgramme } from "@/components/architect/programme";
import { ProjectPlanTab } from "@/components/project/plan";
import { projects } from "@/lib/firm-data";
import { projectIdOf } from "../project-id";

// The Stages tab of a project record (was Programme; next.config.ts sends /programme and the
// old Requests tab, /hours, here): the week chart, every stage with the client's requests
// raised inside it and its plan tasks, the advisory hours pools, then the payment stages and
// the cost revisions. Every staff role reads it; the Project Head answers the requests, BD
// settles what was escalated to them, the admin generates the plan and gives tasks to people.

export function generateStaticParams() {
  return projects.map((p) => ({ id: p.id }));
}

export default function StagesPage({ params }: PageProps<"/staff/projects/[id]/stages">) {
  return (
    <Suspense>
      <StagesFromParams params={params} />
    </Suspense>
  );
}

async function StagesFromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  if (!projectId) notFound();
  return (
    <>
      <ProjectPlanTab projectId={projectId} />
      <ProjectProgramme id={projectId} />
    </>
  );
}
