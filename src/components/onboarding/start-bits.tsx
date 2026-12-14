/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, type ReactNode } from "react";
import { CheckIcon } from "@/components/client-home/icons";

// The pieces the getting-started screens share: the three-part progress line, and one task as a
// panel whose title row opens and closes it. A task done shows a kota tick in place of its number,
// so the state is never colour alone.

/** Three short bars, one per task, filled in kota for each task done. */
export function StartProgress({ done, total, dark = false }: { done: number; total: number; dark?: boolean }) {
  return (
    <span className="grid grid-flow-col gap-1.5" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full ${i < done ? "bg-kota" : dark ? "bg-lime/20" : "bg-ink/10"}`} />
      ))}
    </span>
  );
}

/** The round mark before a task's title: its number, or a tick once done. */
export function TaskMark({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      className={`figure grid size-10 shrink-0 place-items-center rounded-full text-17 ${
        done ? "bg-kota text-lime" : "bg-white/70 text-laterite"
      }`}
      aria-hidden="true"
    >
      {done ? <CheckIcon className="size-4" /> : n}
    </span>
  );
}

/** One task: a title row that opens it, a one-line state under the title, and its body when open. */
export function TaskPanel({
  n,
  title,
  status,
  done,
  open,
  onToggle,
  taskKey,
  children,
}: {
  n: number;
  title: string;
  /** One short line: "Confirmed", "3 of 5 sent". */
  status: string;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  /** Marks the title button so focus can be moved to it when a task is done. */
  taskKey?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="glass p-2 sm:p-3" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          data-task-title={taskKey}
          onClick={onToggle}
          className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/50 sm:px-3"
        >
          <TaskMark n={n} done={done} />
          <span className="grid min-w-0 flex-1">
            <span className="display text-22 text-ink">{title}</span>
            <span className={`text-15 ${done ? "font-semibold text-kota" : "text-ink-soft"}`}>
              {done && <span className="sr-only">Done. </span>}
              {status}
            </span>
          </span>
          <svg
            viewBox="0 0 20 20"
            className={`size-5 shrink-0 text-ink-soft transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
            focusable="false"
          >
            <path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h2>
      <div id={`${id}-body`} hidden={!open} className="px-2 pt-2 pb-3 sm:px-3">
        {open && children}
      </div>
    </section>
  );
}

/** A pressable choice in the client's warm style: rosewood when chosen, light glass otherwise. */
export function Choice({
  on,
  onClick,
  label,
  children,
  className = "",
}: {
  on: boolean;
  onClick: () => void;
  /** Spoken name when the visible words are short ("11:00" on "Tue 15 Dec"). */
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={`figure grid min-h-12 place-items-center rounded-xl px-3 text-17 transition-transform duration-150 active:scale-95 ${
        on ? "bg-rosewood text-lime" : "glass-inner text-ink hover:bg-white/70"
      } ${className}`}
    >
      {children}
    </button>
  );
}
