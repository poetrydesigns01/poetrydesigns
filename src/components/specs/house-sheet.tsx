/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { Count, Empty, Icon, Panel } from "@/components/admin/glass-kit";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import type { SpecLineStatus } from "@/lib/spec-sheets";

// The house's own sheet on its Specification sheet tab (Poetry, 12 Dec): first the facts a site
// person builds by (the PID: where the plot is, the built-up area, floor to floor height, plinth
// and lintel height, the walls, the concrete, the steel), then the specification itself, one
// section per row that opens to its lines. Lines changed for this client say so.
//
// `moneyFree` is the site's mode: the lines the rate includes, with every price, rate and
// "chargeable" word taken out (firm.projectSheet), and no way to the priced sheet. Without it
// (business development, finance, the admin and, for now, the architects) every line shows as
// the signed sheet has it, with its extras and items not tendered marked, and the way to the
// full sheet to print or change a line.

const STATUS_CHIP: Partial<Record<SpecLineStatus, { words: string; tone: "waiting" | "locked" }>> = {
  extra: { words: "Chargeable extra", tone: "waiting" },
  nt: { words: "Not tendered", tone: "locked" },
};

/** The full priced sheet of a house: print it, or change a line for this client. */
function fullSheetHref(projectId: ProjectId): string {
  return `/staff/projects/${projectId}/estimate/spec`;
}

/** "3,350 sq ft". */
function area(sqft: number | null): string {
  return sqft ? `${sqft.toLocaleString("en-IN")} sq ft` : "Not entered";
}

/** The PID: the plot, the areas, the spec and the facts the site builds by. No money for anyone. */
export function HouseFacts({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const sheet = firm.projectSheet(projectId);
  if (!sheet) return null;
  return (
    <Panel title="House facts" aside={sheet.code ? <span className="glass-chip">{sheet.code}</span> : undefined} strong>
      <div className="grid gap-4 px-1">
        {sheet.siteLine && (
          <p className="flex items-start gap-2 text-15">
            <Icon name="pin" className="mt-0.5 size-4 shrink-0 text-ink-soft" />
            <span>{sheet.siteLine}</span>
          </p>
        )}
        <dl className="grid grid-cols-2 gap-3 @xl:grid-cols-3">
          <Fact label="Built-up area" value={area(sheet.builtUpArea)} />
          <Fact label="Plot area" value={area(sheet.plotArea)} />
          <Fact label="Spec" value={sheet.specName || sheet.specCode || "Not chosen yet"} wide />
          {sheet.facts.map((fact) => (
            <Fact key={fact.id} label={fact.label} value={fact.value} changed={fact.changed} />
          ))}
        </dl>
      </div>
    </Panel>
  );
}

function Fact({ label, value, changed = false, wide = false }: { label: string; value: string; changed?: boolean; wide?: boolean }) {
  return (
    <div className={`glass-inner grid min-w-0 content-start gap-1 px-3 py-2.5 ${wide ? "col-span-2 @xl:col-span-1" : ""}`}>
      <dt className="lettering flex flex-wrap items-center gap-1.5 text-ink-soft">
        {label}
        {changed && <span className="glass-chip chip-progress">Changed</span>}
      </dt>
      <dd className="break-words text-17 text-ink">{value}</dd>
    </div>
  );
}

type SheetLine = { id: string; particular: string; spec: string; changed: boolean; status?: SpecLineStatus };
type SheetSection = { id: string; title: string; lines: SheetLine[] };

/**
 * The house's specification, a section to a row: tap one to see its lines. The site reads it
 * without money (`moneyFree`); the office reads it as signed, with the way to the full sheet.
 */
export function SpecSections({ projectId, moneyFree = false }: { projectId: ProjectId; moneyFree?: boolean }) {
  const firm = useFirm();
  const spec = firm.projectSpec(projectId);
  const sheet = firm.projectSheet(projectId);
  if (!sheet || !spec) {
    return (
      <Panel title="Specification sheet">
        <Empty>No spec chosen yet.</Empty>
      </Panel>
    );
  }
  // A line the signed sheet leaves without words (the design work) shows its name alone: the
  // project sheet gives it no spec (lib/project-sheet.ts).
  const sections: SheetSection[] = moneyFree
    ? sheet.sections
    : spec.sections.map((s) => ({
        id: s.id,
        title: s.title,
        lines: s.lines.map((l) => ({ id: l.id, particular: l.particular, spec: l.spec, changed: l.changed, status: l.status })),
      }));
  const changed = sections.reduce((n, s) => n + s.lines.filter((l) => l.changed).length, 0);

  return (
    <Panel
      title="Specification sheet"
      aside={
        moneyFree ? (
          <Count n={sections.length} />
        ) : (
          <Link href={fullSheetHref(projectId)} className="link inline-flex min-h-11 items-center gap-1 text-15">
            Full sheet <Icon name="arrow" />
          </Link>
        )
      }
    >
      <p className="px-1 pb-3 text-15 text-ink-soft">
        {[sheet.specCode, moneyFree ? sheet.specName : spec.tierLabel].filter(Boolean).join(" · ")}
        {changed > 0 && ` · ${changed} ${changed === 1 ? "line" : "lines"} changed for this client`}
      </p>
      <ul className="grid gap-1">
        {sections.map((section) => {
          const sectionChanged = section.lines.some((l) => l.changed);
          return (
            <li key={section.id}>
              <details className="glass-row group px-3">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                  <Icon name="arrow" className="size-4 shrink-0 text-ink-soft transition-transform duration-150 group-open:rotate-90" />
                  <span className="min-w-0 flex-1 text-15 font-semibold">{section.title}</span>
                  {sectionChanged && <span className="glass-chip chip-progress shrink-0">Changed</span>}
                  <Count n={section.lines.length} />
                </summary>
                <dl className="grid divide-y divide-ink/10 pb-2">
                  {section.lines.map((line) => {
                    const chip = line.status ? STATUS_CHIP[line.status] : undefined;
                    return (
                      <div key={line.id} className="grid gap-0.5 py-2.5">
                        <dt className="flex flex-wrap items-center gap-1.5 text-15 font-semibold">
                          {line.particular}
                          {line.changed && <span className="glass-chip chip-progress">Changed</span>}
                          {chip && <StatusChip tone={chip.tone}>{chip.words}</StatusChip>}
                        </dt>
                        {line.spec && <dd className="text-15 text-ink">{line.spec}</dd>}
                      </div>
                    );
                  })}
                </dl>
              </details>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
