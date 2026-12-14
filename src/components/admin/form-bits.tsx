/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ReactNode } from "react";

// A required field on the admin's forms, as the enquiry form marks one: the label above the
// control says "Required" in words at its right, an optional hint sits under the label, and an
// error says what to put right, in words, under the control. Give `htmlFor` (the control's id)
// when the field holds more than one control; without it the whole field is one label.

export function RequiredField({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const head = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-15 font-semibold">{label}</span>
        <span className="text-13 text-ink-soft">Required</span>
      </span>
      {hint && <span className="mt-0.5 block text-15 text-ink-soft">{hint}</span>}
    </>
  );
  const foot = error && (
    <span className="mt-1.5 block text-15 font-semibold text-brick" role="alert">
      {error}
    </span>
  );
  if (htmlFor) {
    return (
      <div className="flex h-full flex-col">
        <label htmlFor={htmlFor} className="block">
          {head}
        </label>
        <div className="mt-auto pt-1.5">{children}</div>
        {foot}
      </div>
    );
  }
  return (
    <label className="flex h-full flex-col">
      {head}
      <span className="mt-auto block pt-1.5">{children}</span>
      {foot}
    </label>
  );
}
