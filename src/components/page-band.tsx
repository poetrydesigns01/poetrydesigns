/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ReactNode } from "react";

// The frame of a client page. The table is rosewood and holds the house, its instrument
// and the sentence under it. Paper holds sheets of words, stacked like a drawing set.
// On a phone the order is head, table, paper. From 1024 px the table stands still at the
// left and the head and the sheets scroll beside it. The layout is in globals.css.

const sheetTones = {
  lime: "bg-lime",
  paper: "bg-paper",
  sand: "bg-sand-2",
} as const;

function SheetFrame({
  id,
  title,
  intro,
  tone = "lime",
  rule,
  ruled = false,
  children,
}: {
  id?: string;
  title: string;
  intro?: string;
  tone?: keyof typeof sheetTones;
  rule: boolean;
  ruled?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`sheet ${sheetTones[tone]}`}>
      <div className="sheet-inner px-4 py-9 sm:px-8 sm:py-12">
        <h2 className="display display-md">{title}</h2>
        {intro && <p className="mt-2 max-w-[68ch] text-ink-soft">{intro}</p>}
        <div className={`${rule ? "sheet-body mt-5 border-t border-ink pt-5" : "mt-6"}${ruled ? " ruled" : ""}`}>
          {children}
        </div>
      </div>
    </section>
  );
}

/**
 * A full-width sheet of words: square, no shadow, an ink rule under its title. Rows in a
 * list with the class "sheet-rows" are set apart by 20 px of space. A table of figures
 * (a schedule, an estimate, a ledger) is `ruled`: its rows get sand rules between them.
 */
export function Sheet({
  id,
  title,
  intro,
  tone,
  ruled,
  children,
}: {
  id?: string;
  title: string;
  intro?: string;
  /** "sand" is the quiet ground for decided things. */
  tone?: keyof typeof sheetTones;
  /** Sand rules between the rows: for tables of figures only. */
  ruled?: boolean;
  children: ReactNode;
}) {
  return (
    <SheetFrame id={id} title={title} intro={intro} tone={tone} rule ruled={ruled}>
      {children}
    </SheetFrame>
  );
}

const statusStyles = {
  due: "text-brass",
  done: "text-kota",
  alert: "text-brick",
  quiet: "text-ink-soft",
} as const;

/** Status is always written out in words; colour only reinforces it. */
export function Status({ tone, children }: { tone: keyof typeof statusStyles; children: ReactNode }) {
  return <span className={`font-semibold ${statusStyles[tone]}`}>{children}</span>;
}
