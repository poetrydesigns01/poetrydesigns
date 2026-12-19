/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";

// "+ New vendor" inside a PO's vendor list (S10): a vendor met for the first time is added where
// the PO is linked, with only the name required; the area, phone and GSTIN when known. It waits
// five seconds like every write, then the PO form picks the new vendor. The vendor book keeps
// the full form with a first rate. "Serves" lists the areas it delivers to (Poetry, 19 Dec),
// commas between; on a PO it starts with the site's own place, so the vendor is "Near this site".

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

/** "Jayanagar, Peenya" as a list of areas. */
export function areasFrom(text: string): string[] {
  return text
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
}

export function NewVendorInline({ onAdded, onCancel, place = "" }: { onAdded: (vendorId: string) => void; onCancel?: () => void; place?: string }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const submitRef = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [serves, setServes] = useState(place);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; gstin?: string; refused?: string }>({});

  // Enter in any field adds the vendor; it must never submit the purchase order around it.
  const enterAdds = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  };

  const add = () => {
    if (pause.pending !== null) return;
    const next: typeof errors = {};
    const clean = name.trim();
    const code = gstin.trim().toUpperCase();
    if (!clean) next.name = "Write the vendor's name.";
    else if (firm.vendors.some((v) => !v.deleted && v.name.trim().toLowerCase() === clean.toLowerCase()))
      next.name = "This vendor is already in the list. Choose it above.";
    if (phone.trim() && phone.replace(/\D/g, "").length < 10) next.phone = "Write a phone number with at least 10 digits, or leave it empty.";
    if (code && !GSTIN.test(code)) next.gstin = "A GSTIN has 15 characters, like 29ABCDE1234F1Z5. Or leave it empty.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const { addVendor } = demo;
    pause.start({
      what: `${clean}, added to the vendors`,
      origin: submitRef.current,
      commit: () => {
        const id = addVendor({ name: clean, area: area.trim(), areas: areasFrom(`${serves},${area}`), phone: phone.trim(), gstin: code });
        if (!id) return setErrors({ refused: "Only procurement, accounts and the admin can add a vendor." });
        onAdded(id);
      },
    });
  };

  // A fieldset inside the PO form, not a form of its own: Enter adds the vendor, not the PO.
  return (
    <fieldset className="glass-inner grid gap-3 p-3" aria-describedby={errors.refused ? `${ids}-refused` : undefined}>
      <legend className="px-1 text-15 font-semibold">New vendor</legend>
      <div className="grid gap-3 @md:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">
            Vendor name <span className="text-13 font-normal text-ink-soft">(required)</span>
          </span>
          <input
            className={field}
            autoComplete="off"
            value={name}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${ids}-name` : undefined}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={enterAdds}
          />
          {errors.name && (
            <span id={`${ids}-name`} className="text-15 font-semibold text-brick" role="alert">
              {errors.name}
            </span>
          )}
        </label>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">Area</span>
          <input className={field} autoComplete="off" placeholder="Peenya" value={area} onChange={(e) => setArea(e.target.value)} onKeyDown={enterAdds} />
        </label>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">
            Serves <span className="text-13 font-normal text-ink-soft">(areas, commas between)</span>
          </span>
          <input className={field} autoComplete="off" placeholder="Jayanagar, Peenya" value={serves} onChange={(e) => setServes(e.target.value)} onKeyDown={enterAdds} />
        </label>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">Phone</span>
          <input
            className={field}
            type="tel"
            autoComplete="off"
            value={phone}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? `${ids}-phone` : undefined}
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={enterAdds}
          />
          {errors.phone && (
            <span id={`${ids}-phone`} className="text-15 font-semibold text-brick" role="alert">
              {errors.phone}
            </span>
          )}
        </label>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">GSTIN</span>
          <input
            className={field}
            autoComplete="off"
            value={gstin}
            aria-invalid={errors.gstin ? true : undefined}
            aria-describedby={errors.gstin ? `${ids}-gstin` : undefined}
            onChange={(e) => setGstin(e.target.value)}
            onKeyDown={enterAdds}
          />
          {errors.gstin && (
            <span id={`${ids}-gstin`} className="text-15 font-semibold text-brick" role="alert">
              {errors.gstin}
            </span>
          )}
        </label>
      </div>
      {errors.refused && (
        <p id={`${ids}-refused`} className="text-15 font-semibold text-brick" role="alert">
          {errors.refused}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button ref={submitRef} type="button" className="btn btn-glass min-h-11 px-4 text-15" aria-disabled={pause.pending !== null} onClick={add}>
          Add vendor
        </button>
        {onCancel && (
          <button type="button" className="btn btn-quiet min-h-11 px-4 text-15" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </fieldset>
  );
}
