/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import { PRIVATE, titled } from "@/app/shared-metadata";
import { ClientNav } from "@/components/client-nav";
import { PauseBar, PauseProvider } from "@/components/register/recording-pause";
import { SessionGate } from "@/components/session-gate";
import { Settle } from "@/components/settle";
import { TrialStrip } from "@/components/trial-strip";

// The client's own screens: "Home" is the first, and each other screen names itself in the
// layout beside its page. None of them belongs in search.
export const metadata: Metadata = {
  title: titled("Home"),
  robots: PRIVATE,
};

// The client's screens open only once someone has signed in on the first screen. They sit
// on the glass backdrop (.glass-world in globals.css).
export default function ClientLayout({ children }: LayoutProps<"/client">) {
  return (
    <SessionGate area="client">
      <Settle>
        <PauseProvider>
          <div className="glass-world flex min-h-svh flex-1 flex-col">
            {/* For a keyboard: straight past the tabs to the page itself (F68). */}
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-rosewood focus:px-4 focus:py-3 focus:text-15 focus:text-lime">
              Skip to the page
            </a>
            <ClientNav />
            <main className="flex-1 pb-24 lg:pb-0">
              {/* Where the skip link lands. */}
              <span id="main" tabIndex={-1} className="sr-only" />
              {children}
            </main>
            <TrialStrip />
            <PauseBar />
          </div>
        </PauseProvider>
      </Settle>
    </SessionGate>
  );
}
