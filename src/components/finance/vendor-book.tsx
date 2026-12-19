/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRef, useState } from "react";
import { field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { Count, GlassTable, Icon, Panel } from "@/components/admin/glass-kit";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { emptyPlace } from "@/lib/empty-words";
import { StatusChip } from "@/components/register/status-chip";
import { Segmented } from "@/components/site/site-kit";
import { useDemo, useFirm, useSessionPerson, useViewer } from "@/lib/demo-store";
import type { CatalogueItem, PersonId, Vendor } from "@/lib/firm-data";
import { addDays, formatShortDate } from "@/lib/format";
import { focusReturn } from "./focus-return";
import { areasFrom } from "./new-vendor";
import { numberFrom, perUnit, rateWords } from "./shared";
import { today } from "@/lib/clock";

// The vendor book: one table of who sells what, where they are, how to reach them and the
// last rate paid, before GST. Narrowed to one material, the cheapest per size is marked.
// Anyone in procurement can add a vendor; only the admin can delete one. Each vendor says the
// areas it serves (Poetry, 19 Dec): on a PO the vendors serving the site's place come first. The
// procurement lead and the accountant change a vendor's areas here ("Serves", Edit).

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** The unit a vendor's rate is in, from the catalogue's unit. */
function rateUnit(item: CatalogueItem): string {
  if (item.unit === "bags") return "bag";
  if (item.unit === "nos") return "each";
  if (item.unit === "lengths") return "length";
  return item.unit;
}

type Draft = { name: string; area: string; serves: string; phone: string; gstin: string; material: string; sub: string; rate: string; on: string };
const emptyDraft = (): Draft => ({ name: "", area: "", serves: "", phone: "", gstin: "", material: "", sub: "", rate: "", on: today() });

function AddVendor({ person, onDone }: { person: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const submitRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const item = firm.catalogue.find((c) => c.id === draft.material);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = () => {
    if (pause.pending !== null) return;
    const next: typeof errors = {};
    const gstin = draft.gstin.trim().toUpperCase();
    const rate = numberFrom(draft.rate);
    if (!draft.name.trim()) next.name = "Write the vendor's name.";
    else if (firm.vendors.some((v) => v.name.toLowerCase() === draft.name.trim().toLowerCase()))
      next.name = "This vendor is already in the book.";
    if (!draft.area.trim()) next.area = "Write where they are, like Peenya.";
    if (draft.phone.replace(/\D/g, "").length < 10) next.phone = "Write a phone number with at least 10 digits.";
    if (!GSTIN.test(gstin)) next.gstin = "A GSTIN has 15 characters, like 29ABCDE1234F1Z5.";
    if (!item) next.material = "Choose a material they sell.";
    if (item && !draft.sub) next.sub = "Choose the size or grade.";
    if (!Number.isFinite(rate) || rate <= 0) next.rate = "Write the last rate before GST, in rupees.";
    setErrors(next);
    if (Object.keys(next).length > 0 || !item) return;

    const { addVendor } = demo;
    const base = { name: draft.name.trim(), gstin, phone: draft.phone.trim(), area: draft.area.trim(), areas: areasFrom(`${draft.serves},${draft.area}`) };
    const rates = [{ material: item.id, sub: draft.sub, rate, unit: rateUnit(item), on: draft.on }];
    pause.start({
      what: `${base.name}, added to the vendor book`,
      origin: submitRef.current,
      commit: () => {
        if (!addVendor({ ...base, rates }, person)) return;
        setDraft(emptyDraft());
        setErrors({});
        onDone();
      },
    });
  };

  return (
    <form
      className="glass-strong grid gap-4 p-4 sm:p-5"
      aria-label="Add vendor"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <h2 className="text-17 font-semibold">New vendor</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Vendor name" error={errors.name}>
          <input className={field} autoComplete="off" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Area" error={errors.area}>
          <input className={field} autoComplete="off" value={draft.area} onChange={(e) => set({ area: e.target.value })} />
        </Field>
        <Field label="Serves" hint="Areas it delivers to, commas between.">
          <input className={field} autoComplete="off" placeholder="Jayanagar, Peenya" value={draft.serves} onChange={(e) => set({ serves: e.target.value })} />
        </Field>
        <Field label="Phone" error={errors.phone}>
          <input className={field} type="tel" autoComplete="off" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="GSTIN" error={errors.gstin}>
          <input className={field} autoComplete="off" value={draft.gstin} onChange={(e) => set({ gstin: e.target.value })} />
        </Field>
        <Field label="Material" error={errors.material}>
          <select className={field} value={draft.material} onChange={(e) => set({ material: e.target.value, sub: "" })}>
            <option value="">Choose</option>
            {firm.catalogue.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Size or grade" error={errors.sub}>
          <select className={field} value={draft.sub} disabled={!item} onChange={(e) => set({ sub: e.target.value })}>
            <option value="">Choose</option>
            {item?.subs.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </Field>
        <Field label={item ? `Last rate before GST, ${perUnit(rateUnit(item))}` : "Last rate before GST"} error={errors.rate}>
          <input className={field} inputMode="decimal" autoComplete="off" value={draft.rate} onChange={(e) => set({ rate: e.target.value })} />
        </Field>
        <Field label="Rate date">
          <input
            className={field}
            type="date"
            value={draft.on}
            min={addDays(today(), -365)}
            max={today()}
            onChange={(e) => set({ on: e.target.value })}
          />
        </Field>
      </div>
      <div>
        <button ref={submitRef} type="submit" className="btn btn-primary w-full sm:w-auto" aria-disabled={pause.pending !== null}>
          Add vendor
        </button>
      </div>
    </form>
  );
}

export function VendorBook() {
  const firm = useFirm();
  const me = useViewer("finance");
  const [adding, setAdding] = useState(false);
  const [material, setMaterial] = useState<string>("all");
  const anchorRef = useRef<HTMLDivElement>(null);
  const live = firm.vendors.filter((v) => !v.deleted);
  const materials = firm.catalogue.filter((c) => live.some((v) => v.rates.some((r) => r.material === c.id)));
  const item = materials.find((m) => m.id === material);
  const rows = item ? live.filter((v) => v.rates.some((r) => r.material === item.id)) : live;
  // The cheapest last rate per size of the chosen material.
  const cheapest = new Map<string, number>();
  if (item)
    for (const v of rows)
      for (const r of v.rates)
        if (r.material === item.id) cheapest.set(r.sub, Math.min(cheapest.get(r.sub) ?? Infinity, r.rate));
  const ratesOf = (v: Vendor) => v.rates.filter((r) => !item || r.material === item.id);
  const nameOf = (id: string) => firm.catalogue.find((c) => c.id === id)?.name ?? id;
  const latest = (v: Vendor) => {
    const rates = ratesOf(v);
    return rates.length > 0 ? rates.reduce((a, b) => (b.on > a.on ? b : a)) : undefined;
  };
  const best = (v: Vendor) => !!item && ratesOf(v).some((r) => cheapest.get(r.sub) === r.rate);

  return (
    <>
      <StaffBoard
        place="Vendors"
        headline={live.length === 0 ? "No vendors yet" : `${live.length} ${live.length === 1 ? "vendor" : "vendors"}`}
        chip={false}
      />

      <div ref={anchorRef} tabIndex={-1} className="mt-6 grid gap-5 outline-none">
        <div className="grid items-start gap-3 sm:flex sm:justify-between">
          <Segmented<string>
            label="Material"
            value={material}
            onChange={setMaterial}
            options={[{ id: "all", label: "All" }, ...materials.map((m) => ({ id: m.id, label: m.name }))]}
          />
          <button
            type="button"
            className="btn btn-glass min-h-12 shrink-0 gap-2 justify-self-start"
            aria-expanded={adding}
            onClick={() => setAdding((a) => !a)}
          >
            {!adding && <Icon name="plus" />}
            {adding ? "Close" : "Add vendor"}
          </button>
        </div>

        {adding && (
          <AddVendor
            person={me.id}
            onDone={() => {
              setAdding(false);
              focusReturn(anchorRef.current)();
            }}
          />
        )}

        {live.length === 0 ? (
          <EmptyCard {...emptyPlace(firm, "/staff/finance/vendors")} />
        ) : (
        <Panel title={item ? item.name : "Every vendor"} aside={<Count n={rows.length} />} strong>
          <GlassTable<Vendor>
            caption="Vendors"
            rows={rows}
            rowKey={(v) => v.id}
            wide="lg"
            chip={(v) => (best(v) ? <StatusChip tone="done">Cheapest</StatusChip> : null)}
            columns={[
              {
                label: "Vendor",
                cell: (v) => (
                  <span className="grid min-w-0">
                    <span>{v.name}</span>
                    <span className="inline-flex items-center gap-1 text-13 font-normal text-ink-soft">
                      <Icon name="pin" className="size-3" />
                      {v.area}
                    </span>
                    <ServesLine vendor={v} />
                  </span>
                ),
              },
              {
                label: item ? "Last rate" : "Sells",
                bare: true,
                cell: (v) => (
                  <ul className="grid gap-0.5 text-15 font-normal">
                    {ratesOf(v).map((r) => (
                      <li
                        key={`${r.material}-${r.sub}`}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4"
                      >
                        <span className="min-w-0 text-ink-soft">{item ? r.sub : `${nameOf(r.material)}, ${r.sub}`}</span>
                        <span className="whitespace-nowrap text-right">
                          <span className={`figure ${cheapest.get(r.sub) === r.rate ? "font-semibold text-kota" : ""}`}>
                            {rateWords(r.rate)}
                          </span>
                          <span className="text-13 text-ink-soft"> {perUnit(r.unit)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ),
              },
              {
                label: "Updated",
                width: "w-24",
                cell: (v) => {
                  const r = latest(v);
                  return <span className="text-13 font-normal">{r ? formatShortDate(r.on) : "–"}</span>;
                },
              },
              {
                label: "Phone",
                width: "w-40",
                cell: (v) => (
                  <a
                    href={`tel:${v.phone.replace(/\s/g, "")}`}
                    className="link inline-flex min-h-11 items-center whitespace-nowrap font-normal"
                  >
                    {v.phone}
                  </a>
                ),
              },
              { label: "GSTIN", width: "w-44", phone: false, cell: (v) => <span className="text-13 font-normal">{v.gstin}</span> },
              // "Cheapest" only means something once the book is narrowed to one material.
              ...(item
                ? [
                    {
                      label: "Best",
                      width: "w-28",
                      phone: false as const,
                      cell: (v: Vendor) => (best(v) ? <StatusChip tone="done">Cheapest</StatusChip> : null),
                    },
                  ]
                : []),
            ]}
          />
        </Panel>
        )}
      </div>
    </>
  );
}

/** "Serves Jayanagar, Peenya", and for the procurement lead and the accountant an Edit that changes the list. */
function ServesLine({ vendor }: { vendor: Vendor }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const me = useViewer("finance");
  const actor = useSessionPerson() ?? me.id;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(vendor.areas.join(", "));
  const [error, setError] = useState("");
  const person = firm.person(actor);
  const may = !!person && person.role === "finance" && (firm.postHolders.procurementLead?.includes(actor) || person.access.includes("finance"));
  if (!editing)
    return (
      <span className="flex flex-wrap items-center gap-x-2 text-13 font-normal text-ink-soft">
        <span>Serves {vendor.areas.join(", ") || "–"}</span>
        {may && (
          <button type="button" className="link inline-flex min-h-11 items-center" aria-label={`Edit the areas ${vendor.name} serves`} onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </span>
    );
  return (
    <form
      className="grid gap-2 py-1 font-normal"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (pause.pending !== null) return;
        const areas = areasFrom(text);
        if (areas.length === 0) {
          setError("Write at least one area.");
          return;
        }
        setError("");
        const { setVendorAreas } = demo;
        pause.start({
          what: `${vendor.name} serves ${areas.join(", ")}`,
          origin: event.currentTarget,
          commit: () => {
            if (setVendorAreas(vendor.id, areas, actor)) setEditing(false);
          },
        });
      }}
    >
      <Field label="Serves" hint="Areas, commas between." error={error}>
        <input className={field} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <span className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-glass min-h-11 px-4 text-15" aria-disabled={pause.pending !== null}>
          Save
        </button>
        <button type="button" className="btn btn-quiet min-h-11 px-4 text-15" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </span>
    </form>
  );
}
