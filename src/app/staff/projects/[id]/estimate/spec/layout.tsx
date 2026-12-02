/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MISSING_TITLE, PRIVATE, SITE_NAME } from "@/app/shared-metadata";
import { projects } from "@/lib/firm-data";

// Named after the project, like its tabs: "Iyer Residence · Spec sheet". The estimate tab's
// plain title ends the project's template, so this one is written out in full.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const project = projects.find((p) => p.id === id);
  if (!project) return { title: MISSING_TITLE, robots: PRIVATE };
  return { title: { absolute: `${project.name} · Spec sheet · ${SITE_NAME}` }, robots: PRIVATE };
}

export default function StaffProjectsIdEstimateSpecLayout({ children }: { children: ReactNode }) {
  return children;
}
