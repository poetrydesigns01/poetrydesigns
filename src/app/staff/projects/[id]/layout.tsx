/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { SITE_NAME } from "@/app/shared-metadata";
import { ProjectFrame } from "@/components/project/project-frame";
import { projectIdOf, sampleProjectParams } from "./project-id";

// The project record: one board for the project, then its tabs. Every staff role opens it;
// the tabs follow what each role may see. Any id opens: the frame reads the tab's own records
// and shows a plain "not found" card for an id no project has.

export function generateStaticParams() {
  return sampleProjectParams();
}

// The first tab is named "Project" and each other tab "Project · Drawings" on the server, whatever the
// id, so no title waits on the address. The frame renames the browser tab to the project's name
// (its code for business development) once the tab's records are read.
export const metadata: Metadata = {
  title: {
    default: "Project",
    template: `Project · %s · ${SITE_NAME}`,
  },
};

export default function ProjectLayout({ children, params }: LayoutProps<"/staff/projects/[id]">) {
  return (
    <Suspense>
      <FrameFromParams params={params}>{children}</FrameFromParams>
    </Suspense>
  );
}

async function FrameFromParams({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectFrame projectId={projectId}>{children}</ProjectFrame>;
}
