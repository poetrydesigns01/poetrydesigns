/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { StaffBoard } from "@/components/register/staff-board";
import { NotFoundCard } from "@/components/shared/not-found-card";
import { useTabTitle } from "@/components/shared/tab-title";
import { useFirm } from "@/lib/demo-store";
import { HOME_HREF, SITE_PLACE_HREF, stageRequestHref } from "@/lib/staff-routes";
import { requestShortName, stageName } from "@/lib/words";
import "./site.css";

// An older address of one of the site's requests (/staff/site/requests/MR-2026-0141). Since
// Poetry's 19 Dec changes a request lives in its stage's Order material tab, so this page only
// says where it is now, with one button there. It names no vendor and no price.

export function RequestMoved({ no }: { no: string }) {
  const firm = useFirm();
  const request = firm.requests.find((r) => r.no === no);
  useTabTitle(request ? requestShortName(request.no) : undefined, "Tasks");
  const back = { label: "Back to Tasks", href: SITE_PLACE_HREF.tasks };

  if (!request) {
    return (
      <div className="site-screen">
        <NotFoundCard place="Request" words="This request is not in the portal" back={back} />
      </div>
    );
  }

  const where = `${stageName(request.n)} · Order material`;
  return (
    <div className="site-screen">
      <StaffBoard place={requestShortName(request.no)} headline={request.projectName} chip={false} back={{ label: "Projects", href: HOME_HREF.site }} />
      <section className="glass mt-6 grid justify-items-start gap-3 p-5 lg:mt-8" aria-label="Where the request is">
        <h2 className="text-17 font-semibold text-ink">
          {requestShortName(request.no)} is now in {where}
        </h2>
        <p className="text-15 text-ink-soft">Every order of a stage, and its steps, is on the stage&apos;s Order material tab.</p>
        <Link href={stageRequestHref(request)} className="btn btn-primary min-h-11 px-5 text-15">
          Open {where}
        </Link>
      </section>
    </div>
  );
}
