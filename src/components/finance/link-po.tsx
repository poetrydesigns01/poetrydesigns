/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRef, useState } from "react";
import { field } from "@/components/register/chips";
import { DropZone } from "@/components/register/drop-zone";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import { servesPlace, type RequestView } from "@/lib/firm";
import type { PersonId, Vendor } from "@/lib/firm-data";
import { formatShortDate, inr } from "@/lib/format";
import { NewVendorInline } from "./new-vendor";
import { numberFrom, perUnit, rateWords } from "./shared";
import { unitWords } from "@/lib/words";

// Linking the Zoho PO to a checked request (procurement): the PO file and number, the vendor (the
// ones near the site first, Poetry 19 Dec, then those who sold this before, then the rest, then
// "+ New vendor"), and per line the quantity, the rate before GST and the GST. A line can be
// ordered up to what the house's Project Manager approved, less what is already ordered; a PO
// that covers part of a line leaves the rest for another. Recorded through the store's linkPo.

/** A vendor's last rate for a request line: the same size first, then any size of it. */
function rateFor(vendor: Vendor | undefined, material: string, sub: string) {
  if (!vendor) return undefined;
  return vendor.rates.find((r) => r.material === material && r.sub === sub) ?? vendor.rates.find((r) => r.material === material);
}

type LineDraft = { qty?: string; rate?: string; gst?: string };

/** The vendor list's last choice, "+ New vendor": opens the short form under it. */
const NEW_VENDOR = "__new-vendor";

export function LinkPo({ request, person }: { request: RequestView; person: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const submitRef = useRef<HTMLButtonElement>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [poNo, setPoNo] = useState<string | null>(null);
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [lines, setLines] = useState<Record<string, LineDraft>>({});
  const [errors, setErrors] = useState<{ files?: string; poNo?: string; vendor?: string; lines?: string }>({});

  // What is left to order on a line: what the Project Manager approved, less what is ordered.
  const approved = (lineId: string) => request.approvedQty[lineId] ?? request.lines.find((l) => l.id === lineId)?.qty ?? 0;
  const open = request.lines.filter((l) => (request.ordered[l.id] ?? 0) < approved(l.id));
  const first = open[0] ?? request.lines[0];
  // Vendors near the site first (any area they serve is the house's place), then those who have
  // sold this material, the most recent rate first; then the rest.
  const place = firm.project(request.projectId)?.place ?? "";
  const live = firm.vendors.filter((v) => !v.deleted);
  const newest = (a: Vendor, b: Vendor) => (rateFor(b, first.material, first.sub)?.on ?? "").localeCompare(rateFor(a, first.material, first.sub)?.on ?? "");
  const near = live.filter((v) => servesPlace(v, place)).sort(newest);
  const selling = live.filter((v) => !near.includes(v) && request.lines.some((l) => rateFor(v, l.material, l.sub))).sort(newest);
  const others = live.filter((v) => !near.includes(v) && !selling.includes(v));
  // "+ New vendor" in the list opens a short form under it; with no vendor yet it is open from the start.
  const [adding, setAdding] = useState(false);
  const newVendor = adding || live.length === 0;
  const chosenId = vendorId ?? near[0]?.id ?? selling[0]?.id ?? "";
  // While "+ New vendor" is open no vendor is chosen: no rates from the one above, and no PO for it.
  const vendor = newVendor ? undefined : live.find((v) => v.id === chosenId);
  const number = poNo ?? firm.nextPoNo;

  const valueOf = (lineId: string) => {
    const line = request.lines.find((l) => l.id === lineId);
    const d = lines[lineId] ?? {};
    const left = line ? approved(lineId) - (request.ordered[lineId] ?? 0) : 0;
    const rate = line ? rateFor(vendor, line.material, line.sub)?.rate : undefined;
    return {
      qtyText: d.qty ?? String(left),
      rateText: d.rate ?? (rate !== undefined ? String(rate) : ""),
      gstText: d.gst ?? "18",
      left,
    };
  };
  const setLine = (lineId: string, patch: LineDraft) => setLines((all) => ({ ...all, [lineId]: { ...all[lineId], ...patch } }));

  const priced = open.map((line) => {
    const v = valueOf(line.id);
    return { line, v, qty: numberFrom(v.qtyText), rate: numberFrom(v.rateText), gst: numberFrom(v.gstText) };
  });
  const counted = priced.filter((p) => Number.isFinite(p.qty) && p.qty > 0 && Number.isFinite(p.rate) && Number.isFinite(p.gst));
  const before = Math.round(counted.reduce((t, p) => t + p.qty * p.rate, 0));
  const gstTotal = Math.round(counted.reduce((t, p) => t + (p.qty * p.rate * p.gst) / 100, 0));

  const chooseVendor = (id: string) => {
    if (id === NEW_VENDOR) {
      setAdding(true);
      return;
    }
    setAdding(false);
    setVendorId(id);
    // A new vendor brings its own last rates.
    setLines((all) => Object.fromEntries(Object.entries(all).map(([k, d]) => [k, { ...d, rate: undefined }])));
  };

  const submit = () => {
    if (pause.pending !== null) return;
    const next: typeof errors = {};
    if (files.length === 0) next.files = "Choose the PO file.";
    // Any number series Zoho Books is set to: only that it is written, short and not used before.
    if (!number.trim()) next.poNo = "Write the PO number from Zoho Books.";
    else if (number.trim().length > 30) next.poNo = "Up to 30 characters.";
    else if (firm.pos.some((po) => po.no === number.trim())) next.poNo = `${number.trim()} is already linked.`;
    if (!vendor) next.vendor = live.length === 0 ? "Add the vendor below first." : newVendor ? "Add the new vendor first, or choose one." : "Choose the vendor.";
    const ordering = priced.filter((p) => p.v.qtyText.trim() !== "" && p.v.qtyText.trim() !== "0");
    if (ordering.length === 0) next.lines = "Write a quantity on at least one line.";
    for (const p of ordering) {
      const unit = p.line.unit;
      if (!Number.isFinite(p.qty) || p.qty <= 0) next.lines = `Quantity of ${p.line.sub}, in ${unitWords(unit)}.`;
      else if (p.qty > p.v.left) next.lines = `Only ${p.v.left.toLocaleString("en-IN")} ${unitWords(unit)} of ${p.line.sub} is left to order.`;
      else if (!Number.isFinite(p.rate) || p.rate <= 0) next.lines = `Rate before GST for ${p.line.sub}.`;
      else if (!Number.isFinite(p.gst) || p.gst < 0 || p.gst > 28) next.lines = `GST for ${p.line.sub}, as a percentage.`;
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || !vendor) return;

    const { linkPo } = demo;
    const po = {
      no: number.trim(),
      requestNo: request.no,
      projectId: request.projectId,
      n: request.n,
      vendorId: vendor.id,
      lines: ordering.map((p) => ({ lineId: p.line.id, qty: p.qty, rate: p.rate, gstPercent: p.gst })),
      file: `${files[0]} (sample)`,
    };
    pause.start({
      what: `${number.trim()} linked to ${request.no}`,
      origin: submitRef.current,
      commit: () => {
        if (!linkPo(po, person)) return;
        setFiles([]);
        setPoNo(null);
        setVendorId(null);
        setLines({});
        setErrors({});
      },
    });
  };

  const last = vendor ? rateFor(vendor, first.material, first.sub) : undefined;

  return (
    <form
      className="@container grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div>
        <DropZone
          label="PO from Zoho Books"
          samples={[`${number}.pdf`]}
          accept="pdf"
          chosen={files}
          onChoose={(chosen) => {
            setFiles(chosen);
            setErrors((e) => ({ ...e, files: undefined }));
          }}
        />
        {errors.files && (
          <p className="mt-1.5 text-15 font-semibold text-brick" role="alert">
            {errors.files}
          </p>
        )}
      </div>
      <div className="grid gap-4 @md:grid-cols-2">
        <Field label="PO number" error={errors.poNo}>
          <input
            className={field}
            autoComplete="off"
            value={number}
            aria-invalid={errors.poNo ? true : undefined}
            onChange={(event) => setPoNo(event.target.value)}
          />
        </Field>
        <Field
          label="Vendor"
          hint={last ? `Last ${rateWords(last.rate)} ${perUnit(last.unit)}, ${formatShortDate(last.on)}` : undefined}
          error={errors.vendor}
        >
          <select className={field} value={newVendor ? NEW_VENDOR : chosenId} onChange={(event) => chooseVendor(event.target.value)}>
            <option value="">Choose</option>
            {near.length > 0 && (
              <optgroup label="Near this site">
                {near.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )}
            {selling.length > 0 && (
              <optgroup label="Sold this before">
                {selling.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )}
            {others.length > 0 && (
              <optgroup label={selling.length > 0 || near.length > 0 ? "Other vendors" : "Vendors"}>
                {others.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )}
            <option value={NEW_VENDOR}>+ New vendor</option>
          </select>
        </Field>
      </div>
      {newVendor && (
        // Enter in any of its fields stays in the new vendor form: it never links the PO.
        <div
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement && !event.defaultPrevented) event.preventDefault();
          }}
        >
          <NewVendorInline
            place={place}
            onAdded={(id) => {
              setAdding(false);
              chooseVendor(id);
              setErrors((e) => ({ ...e, vendor: undefined }));
            }}
            onCancel={live.length > 0 ? () => setAdding(false) : undefined}
          />
        </div>
      )}

      <div className="grid gap-3">
        {priced.map(({ line, v }) => {
          const item = firm.catalogue.find((c) => c.id === line.material);
          return (
            <fieldset key={line.id} className="glass-inner grid gap-3 p-3">
              <legend className="sr-only">
                {item?.name ?? line.material}, {line.sub}
              </legend>
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-15">
                <span className="font-semibold">
                  {item?.name ?? line.material}, {line.sub}
                </span>
                <span className="text-13 text-ink-soft">
                  {v.left.toLocaleString("en-IN")} {unitWords(line.unit)} left
                </span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Field label={`Qty, ${unitWords(line.unit)}`}>
                  <input
                    className={field}
                    inputMode="decimal"
                    autoComplete="off"
                    value={v.qtyText}
                    onChange={(event) => setLine(line.id, { qty: event.target.value })}
                  />
                </Field>
                <Field label="Rate">
                  <input
                    className={field}
                    inputMode="decimal"
                    autoComplete="off"
                    value={v.rateText}
                    onChange={(event) => setLine(line.id, { rate: event.target.value })}
                  />
                </Field>
                <Field label="GST %">
                  <input
                    className={field}
                    inputMode="numeric"
                    autoComplete="off"
                    value={v.gstText}
                    onChange={(event) => setLine(line.id, { gst: event.target.value })}
                  />
                </Field>
              </div>
            </fieldset>
          );
        })}
        {errors.lines && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {errors.lines}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2">
        <Total label="Before GST" value={inr(before)} />
        <Total label="GST" value={inr(gstTotal)} />
        <Total label="Total" value={inr(before + gstTotal)} strong />
      </dl>

      <div>
        <button ref={submitRef} type="submit" className="btn btn-primary min-h-12 w-full sm:w-auto" aria-disabled={pause.pending !== null}>
          Link PO
        </button>
      </div>
    </form>
  );
}

function Total({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="glass-inner min-w-0 px-3 py-2">
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className={`figure truncate text-17 ${strong ? "font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}

