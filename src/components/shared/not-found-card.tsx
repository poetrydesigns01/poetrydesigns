/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { Icon } from "@/components/admin/glass-kit";
import { StaffBoard } from "@/components/register/staff-board";
import { useStoreReady } from "@/lib/demo-store";

// What a record page shows for an address no record has (S2): a project, a request or a person
// added in another tab, a link typed by hand, or a sample address after the sample was cleared.
// The staff board stays, so the way around the portal is still there, then one plain card with
// one way back. Never the framework's missing page, never a crash.

export function NotFoundCard({
  place,
  words,
  back,
}: {
  /** The board's place: "Project", "Request". */
  place: string;
  /** One sentence: "This project is not in the portal". */
  words: string;
  back: { label: string; href: string };
}) {
  // Until the tab's records are read, a record added in this tab looks missing: show nothing yet.
  const ready = useStoreReady();
  if (!ready) return null;
  return (
    <>
      <StaffBoard place={place} headline="Not found" chip={false} back={back} />
      <section className="glass mt-6 grid justify-items-center gap-3 px-4 py-10 text-center lg:mt-8" role="status">
        <span className="grid size-12 place-items-center rounded-full bg-ink/10 text-ink-soft" aria-hidden="true">
          <Icon name="alert" className="size-6" />
        </span>
        <h2 className="max-w-sm text-17 font-semibold text-ink">{words}</h2>
        <p className="max-w-sm text-15 text-ink-soft">It may have been added in another browser tab, or the link may be mistyped.</p>
        <Link href={back.href} className="btn btn-primary min-h-11 px-5 text-15">
          {back.label}
        </Link>
      </section>
    </>
  );
}
