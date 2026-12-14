/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { usePause } from "@/components/register/recording-pause";
import type { ReadinessKey, ReadinessLine } from "@/lib/clean-start";
import { sessionPersonOf, useDemo, useFirm, useReadiness } from "@/lib/demo-store";
import { Icon, Meter } from "./glass-kit";

// "Get Poetry ready" (S8): the admin's checklist on the Projects page while nothing is running
// yet. Each line has a tick, a count and one button; the card hides itself once every line is
// done. The setting lines (project types, specs, rack rates, stage materials, vendors, the fee)
// start from Poetry's own values, so each waits until the admin has looked it over: a change
// there counts, and so does "Looks right" at the top of that part of Setup (`LooksRight`).

/** Where a line's button goes from the admin's side: vendors are kept in Setup, not in finance. */
function hrefOf(line: ReadinessLine): string {
  return line.key === "vendors" ? "/staff/admin/setup?tab=vendors" : line.action.href;
}

/** The checklist card. Renders nothing once every line is done, or when projects were running before setup. */
export function ReadinessCard() {
  const ready = useReadiness();
  const headId = useId();
  if (!ready.show) return null;
  return (
    <section aria-labelledby={headId} className="glass-strong grid gap-4 p-4 sm:p-5">
      <header className="grid gap-2 px-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id={headId} className="text-22 font-semibold text-ink">
            Get Poetry ready
          </h2>
          <p className="text-15 text-ink-soft">
            <span className="figure font-semibold text-ink">{ready.done}</span> of {ready.total} done
          </p>
        </div>
        <Meter value={ready.done / ready.total} tone={ready.done === ready.total ? "done" : "progress"} label={`${ready.done} of ${ready.total} done`} />
      </header>
      <ol className="grid gap-1">
        {ready.lines.map((line, i) => (
          <li
            key={line.key}
            className="glass-row grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
          >
            {line.done ? (
              <span className="grid size-8 place-items-center rounded-full bg-kota/15 text-kota" aria-hidden="true">
                <Icon name="check" className="size-4" />
              </span>
            ) : (
              <span className="figure grid size-8 place-items-center rounded-full border border-ink/25 text-13 text-ink-soft" aria-hidden="true">
                {i + 1}
              </span>
            )}
            <span className="grid min-w-0 gap-0.5">
              <span className="text-15 font-semibold text-ink">
                {line.title}
                <span className="sr-only">{line.done ? ", done" : ", to do"}</span>
              </span>
              <span className="text-13 text-ink-soft">{line.count}</span>
            </span>
            {line.done ? (
              <span className="glass-chip chip-done col-start-2 justify-self-start sm:col-start-auto sm:justify-self-end">Done</span>
            ) : (
              <Link
                href={hrefOf(line)}
                className="btn btn-glass col-start-2 min-h-11 justify-self-start px-4 text-15 sm:col-start-auto sm:justify-self-end"
              >
                {line.action.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Whether the person signed in may change Setup (the admin), as Setup reads it. */
export function useIsAdmin(): boolean {
  const demo = useDemo();
  const firm = useFirm();
  const me = sessionPersonOf(demo.session);
  return !me || firm.person(me)?.role === "admin";
}

/**
 * "Looks right" at the top of a part of Setup, while the checklist shows and that line is not
 * done yet: the admin has looked the starting values over and keeps them.
 */
export function LooksRight({ lineKey, words, onChecked }: { lineKey: ReadinessKey; words: string; onChecked?: () => void }) {
  const ready = useReadiness();
  const demo = useDemo();
  const pause = usePause();
  const admin = useIsAdmin();
  const button = useRef<HTMLButtonElement>(null);
  const line = ready.lines.find((l) => l.key === lineKey);
  if (!ready.show || !line || line.done || !admin) return null;
  return (
    <div className="glass flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="min-w-0 flex-1 basis-64 text-15 text-ink">{words}</p>
      <button
        ref={button}
        type="button"
        className="btn btn-primary min-h-11 px-4 text-15"
        aria-disabled={pause.pending ? true : undefined}
        onClick={() => {
          if (pause.pending) return;
          pause.start({
            what: `${line.title}, checked`,
            origin: button.current,
            commit: () => {
              if (demo.markSetupChecked(lineKey)) onChecked?.();
            },
          });
        }}
      >
        Looks right
      </button>
    </div>
  );
}
