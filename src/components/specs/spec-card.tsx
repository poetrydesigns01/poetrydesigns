/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { SheetIcon } from "@/components/craft/glass-icons";
import type { DraftId, ProjectId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import type { SpecId } from "@/lib/spec-sheets";
import { specHref, useSpecView } from "./spec-sheet";

// The spec a client builds to, beside the agreement: the tier it is named by (its rate per
// sq ft, "₹2,600 spec"), its code and name, the three lines that tell one spec from another,
// and the way to the whole sheet. The whole card opens the sheet.

/** The lines that tell specs apart, as the card names them. */
export const KEY_LINES: { id: string; label: string }[] = [
  { id: "s-outer-blocks", label: "Outer walls" },
  { id: "f-living", label: "Living floor" },
  { id: "b-fittings", label: "Bath fittings" },
];

export function SpecCard({
  specId,
  projectId,
  draftId,
  href,
  className = "",
}: {
  /** The spec chosen. A project or draft that has its own sheet shows that sheet (with its client's changes). */
  specId?: SpecId | null;
  projectId?: ProjectId;
  draftId?: DraftId;
  /** Where the card opens; by default the client's own sheet, the project's or the draft's. */
  href?: string;
  className?: string;
}) {
  const id = useId();
  const pathname = usePathname();
  const sheet = useSpecView({ specId, projectId, draftId });
  if (!sheet) return null;

  const client = pathname.startsWith("/client");
  const to = href ?? specHref(pathname, { projectId, draftId });
  const lines = sheet.sections.flatMap((s) => s.lines);
  const keys = KEY_LINES.flatMap((k) => {
    const line = lines.find((l) => l.id === k.id);
    return line ? [{ ...k, line }] : [];
  });
  const changed = sheet.changed.length;

  return (
    <section
      aria-labelledby={`${id}-tier`}
      className={`glass relative grid content-start gap-4 p-5 ${to ? "transition-transform duration-150 hover:-translate-y-0.5" : ""} ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="lettering text-ink-soft">Spec</p>
        <span className="glass-chip">{sheet.code}</span>
      </div>
      <div className="-mt-2 grid gap-1">
        <h2 id={`${id}-tier`} className="display text-32 text-ink">
          {sheet.tierLabel}
        </h2>
        <p className="text-17 text-ink">{sheet.name}</p>
        {/* Staff see the sheet's own rate when this client's is below it. */}
        {!client && sheet.rate < sheet.sheetRate && (
          <p className="text-13 text-ink-soft">
            Sheet <span className="figure">{inr(sheet.sheetRate)}</span>
          </p>
        )}
      </div>

      {keys.length > 0 && (
        <dl className="grid gap-2.5 border-t border-ink/10 pt-3">
          {keys.map(({ id: lineId, label, line }) => (
            <div key={lineId} className="grid min-w-0 gap-0.5">
              <dt className="lettering flex flex-wrap items-center gap-2 text-ink-soft">
                {label}
                {line.changed && <span className="glass-chip chip-progress">Changed</span>}
              </dt>
              <dd className="line-clamp-2 text-15 text-ink">{line.spec || "–"}</dd>
            </div>
          ))}
        </dl>
      )}

      {changed > 0 && (
        <p className="text-13 text-ink-soft">
          {changed} {changed === 1 ? "line" : "lines"} changed {client ? "for you" : "for this client"}
        </p>
      )}

      {to && (
        <Link
          href={to}
          className="btn btn-primary min-h-11 gap-2 px-4 text-15 after:absolute after:inset-0 after:rounded-[var(--radius-card)] after:content-['']"
        >
          <SheetIcon size={18} />
          Open spec sheet
        </Link>
      )}
    </section>
  );
}
