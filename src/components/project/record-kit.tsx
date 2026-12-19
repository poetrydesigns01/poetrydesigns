/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { ReactNode } from "react";
import type { PaymentStageView } from "@/lib/portal";
import { stageName } from "@/lib/words";

// Small parts the project record's tabs share: a labelled fact on a hairline, and the
// instalments as a strip of eleven cells (the sign-up, "S", and instalments 1 to 10), each
// coloured by where it stands with a mark beside the colour (tick, "!", lock), its number under
// it and its due date and status said to a screen reader.

export function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 border-b border-ink/10 py-2.5 ${wide ? "col-span-2" : ""}`}>
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className="min-w-0 break-words text-15">{children}</dd>
    </div>
  );
}

/** By where the stage stands, not its chip: paid is kota, money asked for is brass (brick
 * when overdue), work under way is laterite, a stage open to start is a pale laterite. */
function fillOf(s: PaymentStageView): string {
  if (s.state === "paid") return "bg-kota";
  if (s.overdueDays > 0) return "bg-brick";
  if (s.state === "due" || s.state === "client-paid") return "bg-brass";
  if (s.state === "in-progress" || s.state === "work-done") return "bg-laterite";
  if (s.state === "open") return "bg-laterite/40";
  return "bg-ink/15";
}

/**
 * The mark beside a cell's colour, so colour is never the only signal: a tick once received,
 * "!" when overdue, a small lock while locked; nothing for the rest (their words are spoken).
 */
function CellMark({ s }: { s: PaymentStageView }) {
  if (s.state === "paid")
    return (
      <svg viewBox="0 0 12 12" className="size-3 text-kota" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M2.5 6.2 5 8.5l4.5-5" />
      </svg>
    );
  if (s.overdueDays > 0) return <span className="late-text text-13 font-semibold leading-none" aria-hidden="true">!</span>;
  if (s.locked)
    return (
      <svg viewBox="0 0 12 12" className="size-2.5 text-ink-soft" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M3 5.5h6v4.5H3z M4.5 5.5V4a1.5 1.5 0 0 1 3 0v1.5" />
      </svg>
    );
  return null;
}

/**
 * Eleven cells: the sign-up, then instalments 1 to 10 (instalment n opens stage n). The one
 * instalment track of a project (step 1, D6): on its Money tab and its Overview.
 */
export function StageStrip({ stages }: { stages: PaymentStageView[] }) {
  return (
    <ol className="grid gap-1" aria-label="Instalments" style={{ gridTemplateColumns: `repeat(${Math.max(stages.length, 1)}, minmax(0, 1fr))` }}>
      {stages.map((s) => (
        <li key={s.n} className="grid justify-items-center gap-1" title={`${s.instalmentLabel} · ${s.dueWeekLabel} · ${s.status}`}>
          <span aria-hidden="true" className={`block h-2.5 w-full rounded-full ${fillOf(s)}`} />
          <span className={`figure text-13 ${s.locked ? "text-ink-soft" : "text-ink"}`} aria-hidden="true">
            {s.n === 0 ? "S" : s.n}
          </span>
          <span className="grid h-3 place-items-center">
            <CellMark s={s} />
          </span>
          <span className="sr-only">
            {s.instalmentLabel}, {s.dueWeekLabel.charAt(0).toLowerCase()}
            {s.dueWeekLabel.slice(1)}, {s.status}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The stage a request, an order or a bill is for: "Stage 4", or "Design" for the work before construction. */
export function stageTag(n: number): string {
  return n > 0 ? stageName(n) : "Design";
}

/** The stage that matters now: the first not received and not locked, else the last. */
export function currentStage(stages: PaymentStageView[]): PaymentStageView | undefined {
  return stages.find((s) => !s.locked && s.state !== "paid") ?? stages[stages.length - 1];
}

const ODD_LAST = "[&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1";

const STAT_COLS = {
  // Two side by side at every width (the project facts: the contract and the handover).
  2: "",
  3: `${ODD_LAST} sm:grid-cols-3`,
  4: `${ODD_LAST} lg:grid-cols-4`,
  // Three over two on a six-column grid from 640 px, so the second row has no hole.
  5: "max-sm:[&>*:last-child]:col-span-2 sm:grid-cols-6 sm:max-xl:[&>*]:col-span-2 sm:max-xl:[&>*:nth-child(n+4)]:col-span-3 xl:grid-cols-5",
} as const;

/** A row of stat cards. Two to a row on a phone; an odd last card takes the whole row there. */
export function Stats({ cols, label, children }: { cols: 2 | 3 | 4 | 5; label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={`grid grid-cols-2 gap-3 ${STAT_COLS[cols]}`}>
      {children}
    </section>
  );
}
