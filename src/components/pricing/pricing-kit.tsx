/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/admin/glass-kit";
import { priced, type Priced, type RespreadRow } from "@/lib/estimate";
import type { ProjectId } from "@/lib/firm-data";
import { inr, inrDelta } from "@/lib/format";
import type { RevisedAddOnView, RevisedPricingView } from "@/lib/pricing";
import type { Tone } from "@/lib/portal";

// The parts the staff and client revised pricing screens share: the state chip's tone, the
// add-on list, old against new before and with GST, and the instalments old against new.
// Figures lead; words stay short. Revised pricing is never called an escalation.

/** Meera's houses: each is its own project, but a revised pricing on either waits for her. */
export const CLIENT_PRICING_PROJECTS: ProjectId[] = ["iyer", "iyer-cottage"];

/** The client's revised pricing to show, the one waiting on her first; drafts stay with staff. */
export function clientPricingOf(views: RevisedPricingView[]): RevisedPricingView[] {
  const rank = (v: RevisedPricingView) =>
    v.waitingOn === "client" ? 0 : v.state === "returned" ? 1 : 2;
  return views
    .filter((v) => CLIENT_PRICING_PROJECTS.includes(v.projectId) && v.forClient)
    .sort((a, b) => rank(a) - rank(b) || (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
}

export function stateTone(view: RevisedPricingView): Tone {
  if (view.state === "approved") return view.scheduleState === "waiting" ? "waiting" : "done";
  // A draft the Business Head declined is back for rework.
  if (view.state === "draft") return view.declined ? "late" : "progress";
  return "waiting";
}

/** "S" for the sign-up, else the instalment's number. */
export function rowTag(n: number): string {
  return n === 0 ? "S" : String(n);
}

/** One add-on or the area as a row: name, how it is worked out, the amount before GST. */
export function PriceRow({ name, sub, amount, note }: { name: ReactNode; sub?: ReactNode; amount: number; note?: ReactNode }) {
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

/** Old, new and the change, each before GST and with GST. */
export function CompareTable({ previous, next, label = "Contract value" }: { previous: Priced; next: Priced; label?: string }) {
  const change: Priced = { amount: next.amount - previous.amount, gst: next.gst - previous.gst, total: next.total - previous.total };
  const rows: { label: string; value: Priced; delta?: boolean }[] = [
    { label: "Old", value: previous },
    { label: "New", value: next },
    { label: "Change", value: change, delta: true },
  ];
  return (
    <table className="w-full text-15">
      <caption className="sr-only">{label}, old and new</caption>
      <thead>
        <tr className="text-ink-soft">
          <th scope="col" className="sr-only">
            Value
          </th>
          <th scope="col" className="lettering px-2 pb-1 text-right font-normal">
            Before GST
          </th>
          <th scope="col" className="lettering pb-1 pl-2 text-right font-normal">
            With GST
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className={row.delta ? "border-t border-ink/10" : undefined}>
            <th scope="row" className="py-1.5 pr-2 text-left font-semibold">
              {row.label}
            </th>
            <td className="figure px-2 py-1.5 text-right whitespace-nowrap">
              {row.delta ? inrDelta(row.value.amount) : inr(row.value.amount)}
            </td>
            <td className={`figure py-1.5 pl-2 text-right whitespace-nowrap ${row.label === "New" ? "font-semibold" : ""}`}>
              {row.delta ? inrDelta(row.value.total) : inr(row.value.total)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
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
