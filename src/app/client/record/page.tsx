/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { AgreementPages } from "@/components/record/agreement-pages";
import { DecisionLog } from "@/components/record/decision-log";
import { SpecCard } from "@/components/specs/spec-card";
import { withGst } from "@/lib/demo-data";
import { useFirm, useProjection } from "@/lib/demo-store";
import { datePart, formatDate, inr, inrDelta } from "@/lib/format";

// Her agreement and every decision since, as proof. Nothing here can be changed: the
// agreement is view only, the value history only grows, and the log has no edit or delete.
// The net cost now (the signed contract value with every addendum since) is shown before and
// with GST, since every payment and demand letter is paid with GST; the contract value itself
// stays as signed (Poetry, 4 Dec). The spec she is building to sits on the right of the agreement and opens
// its sheet. Each client project stays on its own: this is always Iyer Residence.

export default function RecordPage() {
  const firm = useFirm();
  const projection = useProjection();
  const project = firm.project("iyer");
  if (!project) return null;

  const area = Math.round(project.originalValue / project.ratePerSqFt);
  const now = projection.agreedValue;
  const history = project.valueHistory;

  return (
    <div className={CLIENT_PAGE}>
      <PageHead title="Agreement and record" />

      {/* From 1024 px the agreement sits right of the value, with the spec under it; from
          1280 px the spec takes a third column, in the space right of the agreement. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(15rem,0.75fr)]">
        <section
          aria-labelledby="record-value"
          className="glass-dark grid content-start gap-4 p-5 sm:p-6 lg:row-span-2 lg:self-start xl:row-span-1 xl:self-stretch"
        >
          <div>
            <h2 id="record-value" className="lettering text-lime/75">
              Net cost now
            </h2>
            <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
              <div className="grid">
                <dt className="text-13 text-lime/75">Before GST</dt>
                <dd className="figure display-lg">{inr(now)}</dd>
              </div>
              <div className="grid">
                <dt className="text-13 text-lime/75">With GST</dt>
                <dd className="figure display-lg">{inr(withGst(now).total)}</dd>
              </div>
            </dl>
          </div>
          <ul aria-label="Value history, before GST" className="grid gap-2 border-t border-lime/15 pt-3">
            {history.map((row, i) => (
              <li key={`${row.label}-${row.at}`} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-15">{i === 0 ? `Contract value · ${area.toLocaleString("en-IN")} sq ft` : row.label}</span>
                  <span className="block text-13 text-lime/75">
                    {i === 0 ? `${inr(project.ratePerSqFt)} per sq ft` : row.at ? formatDate(datePart(row.at)) : ""}
                  </span>
                </span>
                <span className="figure whitespace-nowrap text-15">{i === 0 ? inr(row.amount) : inrDelta(row.amount)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="record-agreement" className="glass-strong grid content-start gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 id="record-agreement" className="lettering text-ink-soft">
              Agreement
            </h2>
            <span className="glass-chip chip-locked">View only</span>
          </div>
          <AgreementPages house="iyer" />
        </section>

        <SpecCard projectId="iyer" specId={project.specId} className="lg:col-start-2 xl:col-start-3 xl:row-start-1" />
      </div>

      <section aria-labelledby="record-log" className="glass-strong grid gap-2 p-2 sm:p-3">
        <h2 id="record-log" className="lettering px-3 pt-2 text-ink-soft">
          Decisions
        </h2>
        <DecisionLog entries={projection.log} />
      </section>
    </div>
  );
}
