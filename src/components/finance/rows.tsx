/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { usePause } from "@/components/register/recording-pause";
import type { ProjectId } from "@/lib/firm-data";
import { focusReturn } from "./focus-return";

// What the procurement and accounts screens share for their rows: one panel open at a time
// inside a row, and a project name that opens its record.

/**
 * One panel open at a time on a page. Closing one backs out of the pause it started. The
 * control that opened it is kept, so when the panel closes on its own record, focus goes
 * back to that control, or to its row or register if the record took the control away.
 */
export function usePanel() {
  const pause = usePause();
  const [open, setOpen] = useState<string | null>(null);
  const opener = useRef<{ id: string; control: HTMLElement | null } | null>(null);
  const cancelFrom = (rowId: string | null) => {
    if (rowId !== null && pause.pending !== null && pause.pending.rowId === rowId) pause.cancel();
  };
  return {
    open,
    isOpen: (id: string) => open === id,
    /** Opens or closes a panel. Pass the button pressed, so focus can come back to it. */
    toggle: (id: string, control?: HTMLElement) => {
      cancelFrom(open);
      opener.current = { id, control: control ?? null };
      setOpen((current) => (current === id ? null : id));
    },
    /** For the panel itself, once it has recorded. */
    close: () => {
      const from = opener.current;
      opener.current = null;
      setOpen(null);
      if (from) focusReturn(from.control, from.id)();
    },
  };
}

export type Panel = ReturnType<typeof usePanel>;

/** A project name that opens its record. */
export function ProjectLink({ id, name, className = "" }: { id: ProjectId; name: string; className?: string }) {
  return (
    <Link href={`/staff/projects/${id}`} className={`link font-normal ${className}`}>
      {name}
    </Link>
  );
}
