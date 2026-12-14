/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { StaffBoard } from "@/components/register/staff-board";
import { useDemo, useFirm, useStoreReady, useViewer } from "@/lib/demo-store";
import type { Firm } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { PROJECT_HREF, STAGE_SECTION } from "@/lib/project-routes";
import { HOME_HREF, HOME_LABEL } from "@/lib/staff-routes";
import "./site.css";

// The stage and the week's photos each live on a stage's own screen now (Poetry, 12 Dec). Their
// old addresses (a row, a card or a saved link may still name them, with ?project=bhat) go to
// the open stage's screen of that site, at its photos for an upload; with no stage open, to the
// project's screen. The site becomes the one picked in the project switch when it is his.

/**
 * Where an old address goes: the site it names (else the one picked, else his first), at its open
 * stage's screen (its photos for "photos" or the older "progress"), else the project's screen;
 * Projects when he holds no site. `scope` is the site picked in the project switch, if any.
 */
export function siteJumpTarget(
  firm: Firm,
  me: PersonId,
  asked: string | null,
  scope: ProjectId | null,
  to: string,
): { href: string; projectId: ProjectId | null; mine: boolean } {
  const mine = firm.assignedProjects("site", me);
  const id: ProjectId | null = asked && firm.project(asked) ? asked : scope && mine.some((p) => p.id === scope) ? scope : (mine[0]?.id ?? null);
  if (!id) return { href: HOME_HREF.site, projectId: null, mine: false };
  const open = firm.stageBoard(id)?.open ?? null;
  const photos = to === "photos" || to === "progress";
  return {
    href: open ? PROJECT_HREF.stage(id, open.n, photos ? STAGE_SECTION.photos : undefined) : PROJECT_HREF.project(id),
    projectId: id,
    mine: mine.some((p) => p.id === id),
  };
}

/** The old address's section: "stage" opens the stage screen, "photos" (or the older "progress") its photos. */
export function SiteJump({ to }: { to: string }) {
  const demo = useDemo();
  const firm = useFirm();
  const router = useRouter();
  const params = useSearchParams();
  const ready = useStoreReady();
  const me = useViewer("site");
  const asked = params.get("project");
  const gone = useRef(false);

  useEffect(() => {
    // Wait for the tab's own state: who is signed in decides which sites are theirs.
    if (!ready || gone.current) return;
    gone.current = true;
    const picked = demo.scope.site;
    const target = siteJumpTarget(firm, me.id, asked, picked && picked !== "all" ? picked : null, to);
    if (target.projectId && target.mine && demo.scope.site !== target.projectId) demo.setScope("site", target.projectId);
    router.replace(target.href);
  }, [ready, asked, to, demo, firm, me.id, router]);

  return (
    <div className="site-screen">
      <StaffBoard place={HOME_LABEL} headline={HOME_LABEL} chip={false} />
    </div>
  );
}
