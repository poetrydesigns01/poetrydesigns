/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/brand";
import { HomeLink } from "@/components/home-link";
import { resetDemo } from "@/lib/demo-core";

// A screen that failed to draw: the same glass card as a missing page, one line, and two
// ways on. Trying again fetches the screen afresh; home is the person's own first screen.
// Everything done in the tab is kept, so nothing is lost by either. When the tab's own record is
// what fails (one saved by an older build, F62), neither helps, so a last way on clears the tab
// and opens the sign-in page, after one plain confirm.

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const [clearing, setClearing] = useState(false);
  const router = useRouter();
  const clearTab = () => {
    resetDemo();
    router.replace("/");
  };
  return (
    <main className="glass-world grid flex-1 place-items-center px-4 py-10">
      <section className="glass grid w-full max-w-md justify-items-start gap-6 p-6 sm:p-8">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Brand />
        </Link>
        <h1 className="display display-lg text-balance text-ink">Something went wrong</h1>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary min-h-12" onClick={() => retry()}>
            Try again
          </button>
          <HomeLink className="btn btn-glass min-h-12">Home</HomeLink>
        </div>
        {clearing ? (
          <div className="grid gap-3">
            <p className="text-15 text-ink">This clears everything done in this tab and signs you out. It cannot be undone.</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary min-h-12" onClick={clearTab}>
                Clear this tab
              </button>
              <button type="button" className="btn btn-glass min-h-12" onClick={() => setClearing(false)}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link inline-flex min-h-11 items-center text-15 text-ink-soft" onClick={() => setClearing(true)}>
            Still going wrong? Start this tab again
          </button>
        )}
      </section>
    </main>
  );
}
