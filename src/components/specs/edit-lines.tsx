/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type ReactNode } from "react";
import { field } from "@/components/register/chips";
import type { SpecLineStatus } from "@/lib/spec-sheets";

// The parts both spec editors share: a line's status in a word, a sheet section as one row
// that opens to its lines, a line as it reads, and the small form that changes one line.
// Onboarding uses them for one client's sheet; Setup uses them for the master sheets.
// Nothing here writes to the record: each editor decides what a save does.

export const STATUS_WORDS: Record<SpecLineStatus, string> = { included: "Included", extra: "Extra", nt: "NT" };

/** A line's quiet pencil: a 44 px round target with no words, named for the screen reader. */
export const ICON_ACTION =
  "inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-white/60 hover:text-ink";

const STATUS_OPTIONS: { id: SpecLineStatus; label: string }[] = [
  { id: "included", label: "Included" },
  { id: "extra", label: "Chargeable extra" },
  { id: "nt", label: "NT, non-tendered" },
];

/** Only a line outside the rate carries a tag, so the sheet stays quiet. */
export function StatusTag({ status }: { status: SpecLineStatus }) {
  if (status === "included") return null;
  return <span className="glass-chip">{STATUS_WORDS[status]}</span>;
}

export function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`size-4 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 8l5 5 5-5" />
    </svg>
  );
}

/** A sheet's section as one row: its number, title, how many lines and how many changed. Opens to its lines. */
export function SectionRow({
  no,
  title,
  count,
  changed,
  open,
  onToggle,
  children,
}: {
  no: string;
  title: string;
  count: number;
  changed: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <li className="border-b border-ink/10 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={onToggle}
        className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/55"
      >
        <span className="figure w-6 shrink-0 text-15 text-ink-soft">{no}</span>
        <span className="min-w-0 flex-1 text-15 font-semibold">{title}</span>
        {changed > 0 && <span className="glass-chip chip-progress">{changed} changed</span>}
        <span className="figure w-6 shrink-0 text-right text-13 text-ink-soft" aria-label={`${count} lines`}>
          {count}
        </span>
        <Chevron open={open} />
      </button>
      {open && (
        <ul id={id} className="grid gap-0.5 pb-3">
          {children}
        </ul>
      )}
    </li>
  );
}

/**
 * A line as it reads: the item, its spec, a tag when it is outside the rate, and, when it was
 * changed, the standard words under it to compare. `actions` sits at the end of the row.
 */
export function LineRow({
  particular,
  spec,
  status,
  changed,
  changedWords = "Changed",
  standard,
  note,
  actions,
  editor,
}: {
  particular: string;
  spec: string;
  status: SpecLineStatus;
  changed: boolean;
  /** The tag on a changed line: "Changed", "Added". */
  changedWords?: string;
  /** The words it replaced: shown under a changed line. */
  standard?: { particular: string; spec: string; status: SpecLineStatus };
  /** Who changed it and when, quietly. */
  note?: string;
  actions?: ReactNode;
  /** The open form, under the row. */
  editor?: ReactNode;
}) {
  const was =
    standard &&
    [standard.particular !== particular ? standard.particular : "", standard.spec !== spec ? standard.spec || "–" : "", standard.status !== status ? STATUS_WORDS[standard.status] : ""]
      .filter(Boolean)
      .join(" · ");
  return (
    <li className={`glass-row grid gap-2 px-2 py-1 ${changed ? "bg-white/45" : ""}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
        {/* The words a little down, so their first line sits level with the round pencil. */}
        <div className="grid min-w-0 gap-x-3 gap-y-0.5 pt-2.5 pb-1.5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <p className={`text-15 ${spec ? "text-ink-soft" : "text-ink"}`}>{particular}</p>
          <div className="grid min-w-0 justify-items-start gap-1">
            {spec && <p className="text-15 text-ink">{spec}</p>}
            {(status !== "included" || changed) && (
              <p className="flex flex-wrap gap-1.5">
                <StatusTag status={status} />
                {changed && <span className="glass-chip chip-progress">{changedWords}</span>}
              </p>
            )}
            {changed && was && (
              <p className="text-13 text-ink-soft">
                <span className="font-semibold">Standard:</span> {was}
              </p>
            )}
            {note && <p className="text-13 text-ink-soft">{note}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>
      {editor}
    </li>
  );
}

export type LineValues = { particular: string; spec: string; status: SpecLineStatus; reason: string };

/**
 * The form that changes one line. Not a <form>: on the onboarding step it sits inside the
 * step's own form. `onSave` returns an error in words, or "" when the change is taken.
 */
export function LineEditor({
  label,
  initial,
  withItem = false,
  reason = "optional",
  saveWords,
  primary = false,
  onSave,
  onCancel,
  children,
}: {
  /** For the screen reader: "Change Bathroom Fittings". */
  label: string;
  initial: LineValues;
  /** The item's name can be changed too (master sheets). */
  withItem?: boolean;
  reason?: "optional" | "required";
  saveWords: string;
  primary?: boolean;
  onSave: (values: LineValues) => string;
  onCancel: () => void;
  /** More actions after Cancel: back to standard, remove. */
  children?: ReactNode;
}) {
  const ids = useId();
  const [values, setValues] = useState<LineValues>(initial);
  const [error, setError] = useState("");
  const set = (patch: Partial<LineValues>) => {
    setValues({ ...values, ...patch });
    if (error) setError("");
  };

  return (
    <div role="group" aria-label={label} className="glass-inner grid gap-4 p-3 sm:p-4">
      {withItem && (
        <div>
          <label htmlFor={`${ids}-item`} className="block text-15 font-semibold">
            Item
          </label>
          <input
            id={`${ids}-item`}
            className={`${field} mt-1.5`}
            value={values.particular}
            onChange={(e) => set({ particular: e.target.value })}
          />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <div>
          <label htmlFor={`${ids}-spec`} className="block text-15 font-semibold">
            Spec
          </label>
          <textarea
            id={`${ids}-spec`}
            rows={2}
            className={`${field} mt-1.5 py-2`}
            value={values.spec}
            onChange={(e) => set({ spec: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${ids}-status`} className="block text-15 font-semibold">
            Status
          </label>
          <select
            id={`${ids}-status`}
            className={`${field} mt-1.5 cursor-pointer`}
            value={values.status}
            onChange={(e) => set({ status: e.target.value as SpecLineStatus })}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={`${ids}-why`} className="block text-15 font-semibold">
          {reason === "required" ? "Reason" : "Reason, optional"}
        </label>
        <input
          id={`${ids}-why`}
          className={`${field} mt-1.5`}
          autoComplete="off"
          value={values.reason}
          onChange={(e) => set({ reason: e.target.value })}
        />
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={`btn ${primary ? "btn-primary" : "btn-glass"} min-h-11 px-4 text-15`}
          onClick={() => setError(onSave(values))}
        >
          {saveWords}
        </button>
        <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={onCancel}>
          Cancel
        </button>
        {children}
      </div>
    </div>
  );
}
