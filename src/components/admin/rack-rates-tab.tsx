/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { field } from "@/components/register/chips";
import { useOnHidden, usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { ICON_ACTION } from "@/components/specs/edit-lines";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { formatStampShort } from "@/lib/format";
import { rackRateWords, type RackRateView } from "@/lib/pricing";
import { rackRateFields, type RackRateField, type RackRateId } from "@/lib/pricing-data";
import { Count, Icon, Panel, ROW_ACTION } from "./glass-kit";

// Poetry's rack rates for the add-ons on revised pricing: front elevation, windows and doors,
// setback landscaping, the main gate, the sump and the compound wall. The admin enters or
// changes each figure through the pause; one not entered is marked "To enter", and a new
// revised pricing line asks for its figure until it is. Lines already saved keep theirs.

const ADMIN: PersonId = "shalini";

const BASIS_WORDS: Record<RackRateView["basis"], string> = {
  sum: "Lump sum",
  "per-unit": "Per sq ft",
  "per-unit-plus": "Per ft of perimeter + a fixed sum",
};

/** The label of one figure in the form. */
function fieldLabel(rate: RackRateView, f: RackRateField): string {
  if (f === "eco") return "Eco sheets (EB6, EB8)";
  if (f === "fixed") return "Fixed sum";
  if (rate.basis === "sum") return rate.id === "main-gate" ? "Other sheets" : "Amount";
  return `Rate per ${rate.unit ?? "unit"}`;
}

/** What one figure is called in the pause line: "Main gate, eco sheets". */
function fieldWhat(rate: RackRateView, f: RackRateField): string {
  return f === "eco" ? `${rate.name}, eco sheets` : f === "fixed" ? `${rate.name}, fixed sum` : rate.name;
}

const digits = (s: string) => s.replace(/\D/g, "").slice(0, 8);
const grouped = (s: string) => (s === "" ? "" : Number(s).toLocaleString("en-IN"));

export function RackRatesTab() {
  const firm = useFirm();
  const [editing, setEditing] = useState<RackRateId | null>(null);
  // A form left open goes when the screen is left, as on the other setup tabs.
  useOnHidden(() => setEditing(null));
  const rates = firm.rackRates;
  const toEnter = rates.filter((r) => r.empty).length;
  return (
    <Panel
      title="Rack rates"
      strong
      aside={
        <span className="flex flex-wrap items-center gap-1.5">
          {toEnter > 0 && <StatusChip tone="waiting">{`${toEnter} to enter`}</StatusChip>}
          <Count n={rates.length} />
        </span>
      }
    >
      <p className="px-1 pb-3 text-15 text-ink-soft">Before GST. New revised pricing lines use these.</p>
      <div
        aria-hidden="true"
        className="hidden grid-cols-[minmax(0,1fr)_minmax(0,15rem)_minmax(0,11rem)_5rem] gap-x-4 px-3 pb-2 md:grid"
      >
        <span className="lettering text-ink-soft">Add-on</span>
        <span className="lettering text-ink-soft">Rate</span>
        <span className="lettering text-ink-soft">Changed</span>
      </div>
      <ul className="grid gap-1">
        {rates.map((r) => (
          <RackRow key={r.id} rate={r} open={editing === r.id} onOpen={(open) => setEditing(open ? r.id : null)} />
        ))}
      </ul>
    </Panel>
  );
}

function RackRow({ rate, open, onOpen }: { rate: RackRateView; open: boolean; onOpen: (open: boolean) => void }) {
  const firm = useFirm();
  const ids = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const changed = rate.changed;
  const close = () => {
    flushSync(() => onOpen(false));
    buttonRef.current?.focus();
  };
  return (
    <li className="glass-row grid gap-3 px-3 py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 md:grid-cols-[minmax(0,1fr)_minmax(0,15rem)_minmax(0,11rem)_5rem]">
        <div className="min-w-0">
          <p id={`${ids}-name`} className="text-15 font-semibold">
            {rate.name}
          </p>
          <p className="text-13 text-ink-soft">{BASIS_WORDS[rate.basis]}</p>
        </div>
        <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 md:col-span-1 md:col-start-2 md:row-start-1">
          {rate.words !== "Not set" && <span className="figure text-15">{rate.words}</span>}
          {rate.empty && <StatusChip tone="waiting">{rate.words === "Not set" ? "To enter" : "Part to enter"}</StatusChip>}
        </div>
        {changed && (
          <p className="col-span-2 row-start-3 min-w-0 text-13 text-ink-soft md:col-span-1 md:col-start-3 md:row-start-1">
            <span className="md:sr-only">Changed </span>
            {`${firm.person(changed.by)?.first ?? changed.by}, ${formatStampShort(changed.at)}`}
            {changed.reason && <span className="block truncate">{changed.reason}</span>}
          </p>
        )}
        <button
          ref={buttonRef}
          type="button"
          className={`col-start-2 row-start-1 justify-self-end md:col-start-4 ${open ? ROW_ACTION : ICON_ACTION}`}
          aria-expanded={open}
          aria-label={open ? `Close ${rate.name}` : `Change ${rate.name}`}
          onClick={() => (open ? close() : onOpen(true))}
        >
          {open ? "Close" : <Icon name="pencil" />}
        </button>
      </div>
      {open && <RackForm rate={rate} labelledBy={`${ids}-name`} onCancel={close} onSaved={() => onOpen(false)} />}
    </li>
  );
}

function RackForm({
  rate,
  labelledBy,
  onCancel,
  onSaved,
}: {
  rate: RackRateView;
  labelledBy: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const fields = rackRateFields(rate.id);
  const startOf = (f: RackRateField) => {
    const v = rate[f];
    return typeof v === "number" && v > 0 ? String(v) : "";
  };
  const [values, setValues] = useState<Record<RackRateField, string>>(() => ({
    rate: startOf("rate"),
    eco: startOf("eco"),
    fixed: startOf("fixed"),
  }));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const firstRef = useRef<HTMLInputElement>(null);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const changes = fields
      .map((f) => ({ f, to: values[f] === "" ? null : Number(values[f]), from: startOf(f) === "" ? null : Number(startOf(f)) }))
      .filter((c) => c.to !== c.from);
    if (changes.length === 0) {
      setError("Nothing changed yet.");
      firstRef.current?.focus();
      return;
    }
    if (changes.some((c) => c.to !== null && !(c.to > 0))) {
      setError("Enter a figure above ₹0, or leave it empty.");
      return;
    }
    setError("");
    const next = { ...rate, ...Object.fromEntries(changes.map((c) => [c.f, c.to])) };
    const words = rackRateWords(next);
    const why = reason.trim() || undefined;
    pause.start({
      what: changes.length === 1 && changes[0].to === null ? `${fieldWhat(rate, changes[0].f)}, cleared` : `${rate.name} rack rate, ${words}`,
      commit: () => {
        for (const c of changes) demo.setRackRate(rate.id, c.f, c.to, why, ADMIN);
        onSaved();
      },
    });
  };

  return (
    <form onSubmit={save} noValidate aria-labelledby={labelledBy} className="glass-inner grid gap-4 p-3 sm:p-4">
      <div className={`grid gap-4 ${fields.length > 1 ? "sm:grid-cols-2" : "sm:max-w-xs"}`}>
        {fields.map((f, i) => (
          <div key={f} className="grid content-start gap-1.5">
            <label htmlFor={`${ids}-${f}`} className="text-15 font-semibold">
              {fieldLabel(rate, f)}
            </label>
            <span className="relative block">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-17 text-ink-soft">
                ₹
              </span>
              <input
                ref={i === 0 ? firstRef : undefined}
                id={`${ids}-${f}`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                // Named by its label, not by the "To enter" it shows while empty.
                aria-label={fieldLabel(rate, f)}
                placeholder="To enter"
                className={`${field} figure pl-7`}
                value={grouped(values[f])}
                onChange={(e) => {
                  setError("");
                  setValues({ ...values, [f]: digits(e.target.value) });
                }}
              />
            </span>
          </div>
        ))}
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${ids}-why`} className="text-15 font-semibold">
          Reason <span className="font-normal text-ink-soft">(optional)</span>
        </label>
        <input
          id={`${ids}-why`}
          className={field}
          autoComplete="off"
          maxLength={120}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <p aria-live="polite" className={error ? "late-text text-15" : "sr-only"}>
        {error}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary min-h-11 w-full px-5 sm:w-auto" aria-disabled={pause.pending !== null || undefined}>
          Save rate
        </button>
        <button type="button" className="btn btn-glass min-h-11 w-full px-5 sm:w-auto" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
