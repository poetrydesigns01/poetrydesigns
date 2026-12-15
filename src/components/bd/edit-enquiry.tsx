/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type FormEvent } from "react";
import { rowBtn } from "@/components/architect/glass-ui";
import { field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProspectView } from "@/lib/prospects";
import { useActor, useMe } from "./prospect-bits";

// "Change details" on an enquiry in discussion (F51): the name, phone, email and where the plot
// is, corrected by whoever holds the lead, the Business Head or the admin. Only what changed is
// recorded, after the five seconds; a phone or email another person holds is refused.

type Fields = { owner: string; phone: string; email: string; locality: string; layoutName: string; plotNo: string };

const PROBLEM_WORDS = {
  "not-allowed": "Only whoever holds the lead, the Business Head or the admin can change it.",
  owner: "Add the name.",
  phone: "Add a 10-digit phone.",
  email: "Write the email as name@example.com, or leave it empty.",
  duplicate: "Another lead or client already has this phone or email.",
} as const;

export function EditEnquiry({ p }: { p: ProspectView }) {
  const firm = useFirm();
  const demo = useDemo();
  const me = useMe();
  const actor = useActor();
  const pause = usePause();
  const ids = useId();
  const start: Fields = { owner: p.owner, phone: p.phone, email: p.email, locality: p.locality, layoutName: p.layoutName, plotNo: p.plotNo ?? "" };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Fields>(start);
  const [error, setError] = useState("");
  const may = p.status === "active" && (firm.canContactLead(p.id, me) || firm.person(actor)?.role === "admin");
  if (!may) return null;

  if (!open)
    return (
      <button
        type="button"
        className={`${rowBtn} justify-self-start`}
        onClick={() => {
          setForm(start);
          setError("");
          setOpen(true);
        }}
      >
        Change details
      </button>
    );

  const set = (key: keyof Fields) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError("");
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const changed = (Object.keys(form) as (keyof Fields)[]).filter((key) => form[key].trim() !== start[key]);
    if (changed.length === 0) {
      setError("Nothing has changed yet.");
      return;
    }
    const patch = Object.fromEntries(changed.map((key) => [key, form[key]]));
    pause.start({
      what: `${p.owner}, details changed`,
      origin: event.currentTarget.querySelector<HTMLButtonElement>("button[type=submit]"),
      commit: () => {
        const result = demo.editProspect(p.id, patch, actor);
        if (result.ok) setOpen(false);
        else setError(result.reason === "duplicate" && result.duplicate ? `${result.duplicate.holderName} already holds this ${result.duplicate.on}.` : PROBLEM_WORDS[result.reason]);
      },
    });
  };

  const box = (key: keyof Fields, label: string, type = "text") => (
    <Field label={label} htmlFor={`${ids}-${key}`}>
      <input
        id={`${ids}-${key}`}
        type={type}
        autoComplete="off"
        className={field}
        value={form[key]}
        onChange={(e) => set(key)(e.target.value)}
      />
    </Field>
  );

  return (
    <form onSubmit={submit} className="glass-inner grid gap-4 p-4" aria-label={`Change ${p.owner}'s details`}>
      <div className="grid gap-4 sm:grid-cols-2">
        {box("owner", "Name")}
        {box("phone", "Phone", "tel")}
        {box("email", "Email", "email")}
        {box("locality", "Locality")}
        {box("layoutName", "Layout or community")}
        {box("plotNo", "Plot no.")}
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending !== null ? true : undefined}>
          Save details
        </button>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
