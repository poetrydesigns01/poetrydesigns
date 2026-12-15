/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePause } from "@/components/register/recording-pause";
import { isSample } from "@/lib/clean-start";
import { useDemo, useFirm } from "@/lib/demo-store";

// Setup's "Sample data" line (S1). Either way it asks once, in words, what goes. On the sample,
// "Clear sample data" clears every sample client, project and lead in this browser tab; Poetry's
// people, catalogue, project types, spec sheets, rack rates, stage materials and hourly fee stay
// as starting values. On empty data, "Load sample data" clears everything entered in the tab
// (projects, people, invites and client sign-ins) and brings the six sample houses back. A
// built-in sign-in stays signed in; one made in this tab goes with the rest. The page reloads.

export function SampleDataLine() {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const headId = useId();
  const sample = isSample(firm);
  const [asking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  // A sign-in made in this tab (through an invite) is cleared with everything else.
  const tabSignIn = !!demo.session && demo.accounts.some((a) => a.id === demo.session?.id);
  const signedInWords = tabSignIn ? "Your sign-in was made in this tab, so it goes too." : "You stay signed in.";

  const go = () => {
    if (pause.pending) return;
    const to = sample ? "empty" : "sample";
    pause.start({
      what: sample ? "Clear the sample data in this tab" : "Load the sample data in this tab",
      origin: confirm.current,
      commit: () => demo.setDataset(to),
    });
  };

  return (
    <section aria-labelledby={headId} className="glass grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid min-w-0 gap-0.5">
          <h2 id={headId} className="flex flex-wrap items-center gap-2 text-15 font-semibold text-ink">
            Sample data
            <span className={`glass-chip ${sample ? "chip-progress" : ""}`}>{sample ? "On" : "Off"}</span>
          </h2>
          <p className="text-15 text-ink-soft">
            {sample
              ? "This tab shows six sample houses, their clients and leads."
              : "This tab starts from empty: your people and settings, no sample clients."}
          </p>
        </div>
        {!asking && (
          <button
            ref={opener}
            type="button"
            className="btn btn-glass min-h-11 px-4 text-15"
            aria-disabled={pause.pending ? true : undefined}
            onClick={() => {
              if (pause.pending) return;
              // The question takes the button's place, so focus moves to its answer.
              flushSync(() => setAsking(true));
              confirm.current?.focus();
            }}
          >
            {sample ? "Clear sample data" : "Load sample data"}
          </button>
        )}
      </div>
      {asking && (
        <div role="alertdialog" aria-labelledby={`${headId}-ask`} className="glass-inner grid gap-3 p-4">
          <p id={`${headId}-ask`} className="text-15 text-ink">
            {sample
              ? "This clears every sample client, project and lead in this browser tab, and everything recorded here so far, changes to people, posts, rates, vendors and the hourly fee included. Poetry's own people and settings start again as first set up."
              : "This clears everything entered in this tab: projects, people, invites and client sign-ins. The six sample houses come back."}{" "}
            {signedInWords}
          </p>
          <div className="flex flex-wrap gap-2">
            <button ref={confirm} type="button" className="btn btn-primary min-h-11 px-4 text-15" onClick={go}>
              {sample ? "Clear sample data" : "Load sample data"}
            </button>
            <button
              type="button"
              className="btn btn-glass min-h-11 px-4 text-15"
              onClick={() => {
                flushSync(() => setAsking(false));
                opener.current?.focus();
              }}
            >
              {sample ? "Keep it" : "Cancel"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
