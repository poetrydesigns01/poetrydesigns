/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { StaffBoard } from "@/components/register/staff-board";
import { useDemo, useFirm, useStoreReady, useViewer } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { TODAY_HREF, TODAY_LABEL } from "@/lib/staff-routes";
import "./site.css";

// The stage and the weekly photos live on Today now. Their old addresses (a row, a card or a
// saved link may still name them, with ?project=bhat) make that site the one on the board and
// go on to its section of Today.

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
    const mine = firm.assignedProjects("site", me.id);
    if (asked && demo.scope.site !== asked && mine.some((p) => p.id === asked)) demo.setScope("site", asked as ProjectId);
    router.replace(`${TODAY_HREF.site}#${to}`);
  }, [ready, asked, to, demo, firm, me.id, router]);

  return (
    <div className="site-screen">
      <StaffBoard place={TODAY_LABEL} headline={TODAY_LABEL} chip={false} />
    </div>
  );
}
