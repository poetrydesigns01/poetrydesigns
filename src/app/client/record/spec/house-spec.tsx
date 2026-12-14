/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { NoHouse } from "@/components/client-home/no-house";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { BackIcon } from "@/components/craft/glass-icons";
import { StatusChip } from "@/components/register/status-chip";
import { ClientSpecSheet } from "@/components/specs/spec-sheet";
import { useClientHouse, useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import type { SpecLineStatus } from "@/lib/spec-sheets";

// The spec sheet of the house she is looking at. The shared client sheet (ClientSpecSheet) is
// drawn for the sample's first house; any other house reads its own sheet here, every section
// and line, with what is a chargeable extra or not tendered, and the lines changed for her.

/** The house the shared client sheet is drawn for. */
const SHARED_SHEET_HOUSE = "iyer";

const STATUS: Record<Exclude<SpecLineStatus, "included">, { tone: "waiting" | "locked"; words: string }> = {
  extra: { tone: "waiting", words: "Chargeable extra" },
  nt: { tone: "locked", words: "Not tendered" },
};

export function HouseSpecSheet() {
  const house = useClientHouse();
  if (!house.project) return <NoHouse title="Spec sheet" />;
  if (house.project.id === SHARED_SHEET_HOUSE) return <ClientSpecSheet />;
  return <OwnSheet project={house.project} />;
}

function OwnSheet({ project }: { project: ProjectView }) {
  const firm = useFirm();
  const sheet = firm.projectSpec(project.id);

  return (
    <div className={CLIENT_PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/client/record" className="btn btn-glass min-h-11 gap-1 pl-3 pr-4 text-15">
          <BackIcon size={17} />
          Agreement
        </Link>
      </div>
      <PageHead title="Spec sheet">{sheet && <span className="glass-chip">{sheet.tierLabel}</span>}</PageHead>
      {!sheet ? (
        <p className="glass p-4 text-15">Your spec sheet is not ready yet.</p>
      ) : (
        <>
          <section className="glass-strong grid gap-1 p-4 sm:p-5" aria-labelledby="sheet-title">
            <h2 id="sheet-title" className="text-17 font-semibold text-ink">
              {sheet.title}
            </h2>
            <p className="text-15 text-ink-soft">
              {project.name} · {sheet.name} · {sheet.code}
            </p>
            {sheet.changed.length > 0 && (
              <p className="text-15 text-ink">
                {sheet.changed.length === 1 ? "One line is" : `${sheet.changed.length} lines are`} changed for you.
              </p>
            )}
          </section>
          {sheet.sections.map((section) => (
            <section key={section.id} className="glass p-2 sm:p-3" aria-labelledby={`sec-${section.id}`}>
              <h2 id={`sec-${section.id}`} className="lettering px-3 pb-1 pt-2 text-ink-soft">
                {section.no}. {section.title}
              </h2>
              {section.note && <p className="px-3 pb-2 text-15 text-ink-soft">{section.note}</p>}
              <ul className="grid gap-0.5">
                {section.lines.map((line) => (
                  <li key={line.id} className="glass-row grid gap-x-4 gap-y-1 px-3 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)_auto]">
                    <span className="text-15 font-semibold text-ink">{line.particular}</span>
                    <span className="grid gap-0.5">
                      <span className="text-15 text-ink">{line.spec || "As drawn"}</span>
                      {line.changed && line.standard && (
                        <span className="text-13 text-ink-soft">Standard: {line.standard.spec || line.standard.particular}</span>
                      )}
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {line.changed && <StatusChip tone="progress">Changed for you</StatusChip>}
                      {line.status !== "included" && <StatusChip tone={STATUS[line.status].tone}>{STATUS[line.status].words}</StatusChip>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {sheet.footer && <p className="px-1 text-13 text-ink-soft">{sheet.footer}</p>}
        </>
      )}
    </div>
  );
}
