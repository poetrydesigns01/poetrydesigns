/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/admin/glass-kit";
import { getDemoSnapshot } from "@/lib/demo-store";
import { priced, type RespreadRow } from "@/lib/estimate";
import type { ProjectId } from "@/lib/firm-data";
import { inr, inrDelta } from "@/lib/format";
import type { RevisedAddOnView, RevisedPricingView } from "@/lib/pricing";
import type { Tone } from "@/lib/portal";

// The parts the staff and client revised pricing screens share: the state chip's tone, the
// add-on list and the instalments old against new. Figures lead; words stay short. Revised
// pricing is never called an escalation, and its final figure is the Net cost: the contract
// value is only ever the signed one.

/**
 * The client's revised pricing to show, the one waiting on her first; drafts stay with staff.
 * Only her own houses: pass them (useClientHouse().houses); left out,
 * it is the house she is looking at (the state's clientProject, which the session gate keeps one
 * of hers), so another client's pricing never shows.
 */
export function clientPricingOf(views: RevisedPricingView[], houses?: readonly ProjectId[]): RevisedPricingView[] {
  const mine = houses ?? [getDemoSnapshot().clientProject];
  const rank = (v: RevisedPricingView) =>
    v.waitingOn === "client" ? 0 : v.state === "returned" ? 1 : 2;
  return views
    .filter((v) => mine.includes(v.projectId) && v.forClient)
    .sort((a, b) => rank(a) - rank(b) || (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
}

export function stateTone(view: RevisedPricingView): Tone {
  if (view.state === "approved") return view.scheduleState === "waiting" ? "waiting" : "done";
  // A draft the Business Head declined is back for rework.
  if (view.state === "draft") return view.declined ? "late" : "progress";
  return "waiting";
}

/** "S" for the sign-up, else the instalment's number. */
function rowTag(n: number): string {
  return n === 0 ? "S" : String(n);
}

/** One add-on or the area as a row: name, how it is worked out, the amount before GST. */
function PriceRow({ name, sub, amount, note }: { name: ReactNode; sub?: ReactNode; amount: number; note?: ReactNode }) {
  return (
    <li className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
      <span className="grid min-w-0">
        <span className="text-15 font-semibold">{name}</span>
        {sub && <span className="text-13 text-ink-soft">{sub}</span>}
        {note}
      </span>
      <span className="figure whitespace-nowrap text-15">{inr(amount)}</span>
    </li>
  );
}

/** The area at the signed rate, then each add-on, before GST. */
export function WhatChanged({ view }: { view: RevisedPricingView }) {
  const { area } = view;
  return (
    <ul className="grid gap-1">
      <PriceRow
        name="Built-up area"
        sub={`${area.after.toLocaleString("en-IN")} sq ft × ${inr(view.rate)}`}
        amount={view.areaValue.amount}
        note={
          area.change !== 0 ? (
            <span className="text-13 text-ink-soft">
              Was {area.before.toLocaleString("en-IN")} sq ft ·{" "}
              <span className="font-semibold text-ink">
                {area.change > 0 ? "+" : "−"}
                {Math.abs(area.change).toLocaleString("en-IN")} sq ft
              </span>
            </span>
          ) : undefined
        }
      />
      {view.addOns.map((a: RevisedAddOnView) => (
        <PriceRow key={a.id} name={a.name} sub={a.formula} amount={a.amount} />
      ))}
    </ul>
  );
}

/**
 * The sign-up and ten instalments, old against new, with GST (as the letters ask for them).
 * A paid or billed row keeps its amount; the row that takes the gap says so. On a phone the
 * old amount sits struck through under the new one, so the names keep their room.
 */
export function ScheduleTable({ rows, showBefore = false }: { rows: RespreadRow[]; showBefore?: boolean }) {
  const changed = rows.filter((r) => r.amount !== r.before).length;
  const grid = "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-2 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto_auto] sm:gap-x-3";
  return (
    <div className="grid gap-2">
      <div className={`${grid} items-end px-3 text-ink-soft`}>
        <span aria-hidden="true" />
        <span className="lettering">{changed === 0 ? "No change" : `${changed} ${changed === 1 ? "change" : "changes"}`}</span>
        <span className="lettering hidden w-24 text-right sm:block">Old</span>
        <span className="lettering w-24 text-right">New</span>
      </div>
      <ol className="grid gap-1" aria-label="Instalments, with GST">
        {rows.map((r) => {
          const old = priced(r.before);
          const moved = r.amount !== r.before;
          return (
            <li key={r.n} className={`glass-row ${grid} items-center px-3 py-2 ${moved ? "" : "opacity-80"}`}>
              <span className="figure text-center text-15 text-ink-soft" aria-hidden="true">
                {rowTag(r.n)}
              </span>
              <span className="grid min-w-0">
                <span className="text-15 leading-snug">
                  {r.n > 0 && <span className="sr-only">{`Instalment ${r.n}, `}</span>}
                  {r.n === 0 ? "Sign-up" : r.name}
                </span>
                {r.fixed ? (
                  <span className="flex items-center gap-1 text-13 text-ink-soft">
                    <Icon name="lock" className="size-3" />
                    {r.paid ? "Paid" : "Billed"}, kept
                  </span>
                ) : r.gapIn !== 0 ? (
                  <span className="text-13 text-ink-soft">
                    {r.gapIn > 0 ? "Gap" : "Over"} {inrDelta(Math.sign(r.gapIn) * priced(Math.abs(r.gapIn)).total)}
                  </span>
                ) : null}
              </span>
              <span className="figure hidden w-24 text-right text-15 whitespace-nowrap text-ink-soft sm:block">
                <span className="sr-only">Old </span>
                {inr(old.total)}
              </span>
              <span className={`grid w-24 text-right ${moved ? "font-semibold" : ""}`}>
                <span className="figure text-15 whitespace-nowrap">
                  <span className="sr-only">New </span>
                  {inr(r.total)}
                </span>
                {moved && (
                  <span className="figure text-13 font-normal whitespace-nowrap text-ink-soft line-through sm:hidden">
                    <span className="sr-only">Old </span>
                    {inr(old.total)}
                  </span>
                )}
                {showBefore && (
                  <span className="figure hidden text-13 font-normal whitespace-nowrap text-ink-soft sm:block">
                    {inr(r.amount)}
                    <span className="sr-only"> before GST</span>
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A signed area change: "+50 sq ft". */
export function areaDelta(change: number): string {
  return `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toLocaleString("en-IN")} sq ft`;
}
