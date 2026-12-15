/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm } from "@/lib/demo-store";
import type { DelayRow } from "@/lib/inboxes";
import { daysText } from "@/lib/words";
import type { PersonId } from "@/lib/firm-data";
import { InboxIcon, InboxRow, type InboxIconName } from "./inbox-kit";

// The Project Manager's "Who is holding things up" (Poetry, 12 Dec, D17), on top of his Today:
// across his houses, the days each side is holding work up. The customer (a change she asked for
// holds a stage until it is settled and paid), the architects (drawings late, flags and
// questions not answered, the revised drawing after a hold cleared, their stop or pause orders)
// and the site (a stage late, the week's photos late). Three counts (a fourth, Office, while an
// order from the Project Manager or the admin stands), then the rows, biggest delay first.
// Nothing about money.

type Who = DelayRow["who"];

const WHO: Record<Who, { words: string; icon: InboxIconName }> = {
  customer: { words: "Client", icon: "user" },
  architect: { words: "Architect", icon: "pencil" },
  office: { words: "Office", icon: "stop" },
  site: { words: "Site", icon: "hammer" },
};

const ORDER: Who[] = ["customer", "architect", "office", "site"];

/** Rows shown before "Show all". */
const ROWS = 5;

export function DelaysPanel({ person }: { person: PersonId }) {
  const firm = useFirm();
  const headId = useId();
  const [pick, setPick] = useState<Who | "all">("all");
  const [all, setAll] = useState(false);
  const delays = firm.delays(person);
  const { totals } = delays;
  const rows = pick === "all" ? delays.rows : delays.rows.filter((r) => r.who === pick);
  const shown = all ? rows : rows.slice(0, ROWS);
  // Office shows only while it holds something, so the usual three tiles keep their width.
  const tiles = ORDER.filter((who) => who !== "office" || totals.office.count > 0);

  return (
    <section aria-labelledby={headId} className="glass-strong grid gap-3 p-2 sm:p-3">
      <header className="grid gap-0.5 px-1 pt-1">
        <h2 id={headId} className="flex items-center gap-2 text-17 font-semibold text-ink">
          <InboxIcon name="clock" className="size-5 text-laterite" />
          Who is holding things up
        </h2>
        {/* With rows, the three tiles say the totals; with none, this line says so. */}
        {delays.rows.length === 0 && <p className="text-15 text-ink-soft">{totals.words}</p>}
      </header>

      {delays.rows.length > 0 && (
        <>
          {/* One tile a side: tap to see only its rows, tap again for all. */}
          <div role="group" aria-label="Show" className={`grid gap-2 ${tiles.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
            {tiles.map((who) => {
              const t = totals[who];
              const on = pick === who;
              return (
                <button
                  key={who}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setPick(on ? "all" : who);
                    setAll(false);
                  }}
                  className={`grid min-h-16 min-w-0 cursor-pointer content-center justify-items-start gap-0.5 rounded-xl px-2 py-2 text-left sm:px-3 ${
                    on ? "bg-rosewood text-lime" : "glass-row text-ink"
                  }`}
                >
                  {/* Icon over the word on a phone, beside it from 640 px: three tiles fit 375 px. */}
                  <span className="flex flex-col items-start gap-0.5 text-15 font-semibold sm:flex-row sm:items-center sm:gap-1.5">
                    <InboxIcon name={WHO[who].icon} className="size-4.5" />
                    {WHO[who].words}
                  </span>
                  <span className={`text-13 ${on ? "text-lime/80" : t.count > 0 ? "text-ink" : "text-ink-soft"}`}>
                    <span className="figure text-17">{t.count}</span>
                    {t.count > 0 && t.longest > 0 ? ` · longest ${daysText(t.longest)}` : ""}
                  </span>
                </button>
              );
            })}
          </div>

          <ul className="grid gap-1">
            {shown.map((r) => (
              <InboxRow
                key={r.id}
                href={r.href}
                icon={WHO[r.who].icon}
                tone={r.tone}
                what={r.what}
                sub={`${WHO[r.who].words}: ${r.whoName} · ${r.projectName}`}
                chip={<StatusChip tone={r.tone}>{r.daysWords}</StatusChip>}
              />
            ))}
          </ul>
          {rows.length > ROWS && (
            <button type="button" className="btn btn-glass min-h-11 justify-self-start" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? "Show fewer" : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
