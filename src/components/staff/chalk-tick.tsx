/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// A tick as it is chalked on a delivered stack: one stroke, drawn by hand. It is always
// decoration; the words beside it say what happened.

export function ChalkTick({ className = "size-4 shrink-0" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} data-chalk-tick="" aria-hidden="true" focusable="false" fill="none">
      {/* The path counts as one unit long and carries one dash of that length, so the
          offset alone can draw it. */}
      <path
        d="M2.6 8.6c1.3 1 2.5 2.3 3.5 3.9 1.8-3.5 4.2-6.5 7.3-9"
        pathLength={1}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ strokeDasharray: "1 1" }}
      />
    </svg>
  );
}
