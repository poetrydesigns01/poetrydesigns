/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { office } from "@/lib/demo-data";
import { useStoreReady } from "@/lib/demo-store";
import { CLIENT_PAGE, PageHead } from "./page-frame";

// A client page while her home is not on the portal yet (signed in, no house opened for her):
// the page's title and one plain card, never another client's house.

export function NoHouse({ title }: { title: string }) {
  // Until the tab's records are read, a house added in this tab looks missing: keep the title only.
  const ready = useStoreReady();
  if (!ready) return <div className={CLIENT_PAGE}><PageHead title={title} /></div>;
  return (
    <div className={CLIENT_PAGE}>
      <PageHead title={title} />
      <section className="glass grid justify-items-start gap-2 p-5 sm:p-6" aria-labelledby="no-house-title">
        <h2 id="no-house-title" className="display text-22 text-ink">
          Your home is not on the portal yet
        </h2>
        <p className="max-w-[52ch] text-17 text-ink">
          Poetry&apos;s office adds it once your agreement is signed. Your drawings, payments and team show here then.
        </p>
        <p className="text-15 text-ink-soft">
          Questions? Call the office on{" "}
          <a href={`tel:${office.phone.replace(/\s/g, "")}`} className="link inline-flex min-h-11 items-center whitespace-nowrap">
            {office.phone}
          </a>
        </p>
      </section>
    </div>
  );
}
