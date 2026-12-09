/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, type ReactNode } from "react";
import type { LeadSource } from "@/lib/bd-data";
import { LEAD_SOURCE_WORDS, LEAD_SOURCES } from "@/lib/prospects";

// Where a lead came from, as a picture and a word: a small line mark for each source
// (Facebook, Instagram, the website, a referral, a walk-in, a phone call), a chip that pairs it
// with its name, a tile that heads a lead's row, and the choice of one on the enquiry form.
// The word always stands beside the mark.

const MARKS: Record<LeadSource, ReactNode> = {
  facebook: (
    <>
      <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="3" />
      <path d="M10.4 5.3h-.8c-.8 0-1.3.5-1.3 1.3v7M6.6 8.7h3.5" />
    </>
  ),
  instagram: (
    <>
      <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="3.4" />
      <circle cx="8" cy="8" r="2.6" />
      <circle cx="11.2" cy="4.8" r="0.5" fill="currentColor" />
    </>
  ),
  website: (
    <>
      <circle cx="8" cy="8" r="5.9" />
      <path d="M2.1 8h11.8M8 2.1c1.7 1.7 2.5 3.6 2.5 5.9S9.7 12.2 8 13.9C6.3 12.2 5.5 10.3 5.5 8S6.3 3.8 8 2.1Z" />
    </>
  ),
  referral: (
    <>
      <circle cx="5.6" cy="5.4" r="2.1" />
      <path d="M1.9 13.2c0-2.1 1.6-3.7 3.7-3.7s3.7 1.6 3.7 3.7" />
      <circle cx="11.3" cy="6.1" r="1.6" />
      <path d="M11.1 9.8c1.7.1 3 1.5 3 3.2" />
    </>
  ),
  "walk-in": (
    <>
      <path d="M4.2 13.9V2.4h7.6v11.5M2.3 13.9h11.4" />
      <circle cx="9.6" cy="8.4" r="0.5" fill="currentColor" />
    </>
  ),
  phone: (
    <path d="M3.3 2.4h2.3l1.2 3-1.5 1.1a7.7 7.7 0 0 0 4.2 4.2l1.1-1.5 3 1.2v2.3c0 .5-.4.9-.9.9C7 13.4 2.6 9 2.4 3.3c0-.5.4-.9.9-.9Z" />
  ),
};

/** The line mark alone. Decoration by default: its word stands beside it; give `label` when it stands alone. */
export function SourceIcon({ source, size = 16, label, className = "" }: { source: LeadSource; size?: number; label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {MARKS[source]}
    </svg>
  );
}

/** "Facebook" with its mark, as a quiet tag (a fact, not a status). */
export function SourceChip({ source, className = "" }: { source: LeadSource; className?: string }) {
  return (
    <span className={`glass-chip ${className}`}>
      <SourceIcon source={source} size={14} />
      {LEAD_SOURCE_WORDS[source]}
    </span>
  );
}

/** The mark in a 40 px tile: the picture that heads a lead's row. The row says the word. */
export function SourceTile({ source, className = "" }: { source: LeadSource; className?: string }) {
  return (
    <span className={`glass-inner grid size-10 shrink-0 place-items-center text-laterite ${className}`} aria-hidden>
      <SourceIcon source={source} size={20} />
    </span>
  );
}

/** The six sources as tiles, each its mark over its name; the chosen one is filled rosewood. One tap picks. */
export function SourcePicker({
  label,
  value,
  onChange,
  required = false,
  error,
  className = "",
}: {
  label: string;
  /** Null until one is chosen (the enquiry form asks for it). */
  value: LeadSource | null;
  onChange: (source: LeadSource) => void;
  /** Says "Required" beside the label, in words. */
  required?: boolean;
  /** What to put right, in words and in brick. */
  error?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={`grid min-w-0 content-start gap-1.5 ${className}`}>
      <p id={id} className="flex items-baseline justify-between gap-2 text-15 font-semibold text-ink">
        {label}
        {required && <span className="text-13 font-normal text-ink-soft">Required</span>}
      </p>
      <div className={`glass-inner grid grid-cols-3 gap-1 rounded-2xl p-1 sm:grid-cols-6 ${error ? "ring-2 ring-brick/60" : ""}`}>
        {LEAD_SOURCES.map((source) => {
          const on = source === value;
          return (
            <button
              key={source}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(source)}
              className={`grid min-h-16 min-w-0 cursor-pointer content-center justify-items-center gap-1 rounded-xl px-1 text-13 ${
                on ? "bg-rosewood font-semibold text-lime" : "text-ink hover:bg-white/60"
              }`}
            >
              <SourceIcon source={source} size={20} />
              <span className="max-w-full truncate">{LEAD_SOURCE_WORDS[source]}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
