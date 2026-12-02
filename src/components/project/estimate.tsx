/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Empty, Icon, inrShort, Panel, StatCard } from "@/components/admin/glass-kit";
import { SpecCard } from "@/components/specs/spec-card";
import { withGst } from "@/lib/demo-data";
import { useFirm } from "@/lib/demo-store";
import { estimate, estimateInputFor, GST_PERCENT } from "@/lib/estimate";
import type { ProjectId } from "@/lib/firm-data";
import { inr, inrDelta } from "@/lib/format";
import { PRICING_HREF } from "@/lib/pricing";
import { Stats } from "./record-kit";

// The agreement and the estimate, read only: the signed value and every addendum since
// (each before and with GST, since payments and demand letters are paid with GST), the spec
// the project was signed on beside it, then the estimate in two parts (the house, the work
// around it) and the grand total.

type Line = { name: string; sub?: string; amount: number };

export function ProjectEstimate({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const [signed, ...addenda] = p.valueHistory;
  const changes = addenda.reduce((t, a) => t + a.amount, 0);
  const input = estimateInputFor(projectId, firm);
  const result = input ? estimate(input) : null;
  const spec = firm.projectSpec(projectId);
  // Once revised pricing is with the client, the house below is priced on it, not as signed.
  const revised = firm.revisedPricingFor(projectId);
  const pending = revised && (revised.state === "sent" || revised.state === "returned") ? revised : null;

  const agreement = (
    <Panel
      title="Agreement"
      aside={
        <span className="inline-flex items-center gap-1.5 text-13 text-ink-soft">
          <Icon name="file" className="size-3.5" />
          Signed agreement.pdf
        </span>
      }
    >
      <ul className="grid gap-1">
        {p.valueHistory.map((step, i) => (
          <li key={`${step.label}-${i}`} className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
            <span className="grid min-w-0">
              <span className="text-15 font-semibold">{step.label}</span>
              {step.at && <span className="text-13 text-ink-soft">{dayWords(step.at)}</span>}
            </span>
            <WithGst amount={step.amount} signed={i > 0} />
          </li>
        ))}
        {addenda.length > 0 && (
          <li className="flex items-center justify-between gap-4 border-t border-ink/10 px-3 pt-3 pb-1">
            <span className="text-15 font-semibold">Contract now</span>
            <WithGst amount={p.contract.amount} strong />
          </li>
        )}
      </ul>
    </Panel>
  );

  return (
    <div className="grid gap-5">
      <Stats cols={4} label="Contract value">
        <StatCard label="Signed" value={inrShort(signed?.amount ?? p.originalValue)} sub={p.signedOn ? dayWords(p.signedOn) : "Not signed"} icon="file" />
        <StatCard label="Changes" value={addenda.length === 0 ? "–" : inrShort(changes)} sub={`${addenda.length} ${addenda.length === 1 ? "addendum" : "addenda"}`} icon="plus" />
        <StatCard label="Contract now" value={inrShort(p.contract.amount)} sub="Before GST" icon="rupee" />
        <StatCard label="With GST" value={inrShort(p.contract.total)} sub={`Contract now + ${GST_PERCENT}%`} icon="rupee" />
      </Stats>

      {/* The spec takes the space right of the agreement from 1024 px. */}
      {spec ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
          {agreement}
          <SpecCard projectId={projectId} specId={spec.specId} />
        </div>
      ) : (
        agreement
      )}

      {!input || !result ? (
        <Panel title="Estimate">
          <Empty>No estimate yet.</Empty>
        </Panel>
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <Part
              title="A. The house"
              lines={[
                {
                  name: "Built-up area",
                  sub: `${input.area.toLocaleString("en-IN")} sq ft × ${inr(input.rate)}`,
                  amount: result.partA.base,
                },
                ...input.addOns.map((a) => ({ name: a.name, amount: a.amount })),
              ]}
              amount={result.partA.amount}
              gst={result.partA.gst}
              total={result.partA.total}
              aside={
                pending ? (
                  <Link href={PRICING_HREF.staff(projectId)} className="glass-chip chip-waiting">
                    Revised pricing · {pending.stateWords}
                  </Link>
                ) : undefined
              }
            />
            <Part
              title="B. Around the house"
              lines={result.partB.items.map((item) => ({
                name: item.name,
                sub: item.formula === inr(item.amount) ? undefined : item.formula,
                amount: item.amount,
              }))}
              amount={result.partB.amount}
              gst={result.partB.gst}
              total={result.partB.total}
            />
          </div>

          <section aria-label="Grand total" className="glass-dark flex flex-wrap items-end justify-between gap-3 p-5 sm:p-6">
            <span className="grid gap-1">
              <span className="lettering text-lime/75">Grand total</span>
              <span className="figure text-15 text-lime/75">{inr(result.grand.amount)} before GST</span>
            </span>
            <span className="grid justify-items-end gap-1">
              <span className="figure text-32">{inr(result.grandTotal)}</span>
              <span className="text-13 text-lime/75">With GST</span>
            </span>
          </section>
        </>
      )}
    </div>
  );
}

function Part({
  title,
  lines,
  amount,
  gst,
  total,
  aside,
}: {
  title: string;
  lines: Line[];
  amount: number;
  gst: number;
  total: number;
  aside?: ReactNode;
}) {
  return (
    <Panel title={title} strong aside={aside}>
      {lines.length === 0 ? (
        <Empty>Nothing in this part.</Empty>
      ) : (
        <ul className="grid gap-1">
          {lines.map((line) => (
            <li key={line.name} className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
              <span className="grid min-w-0">
                <span className="text-15 font-semibold">{line.name}</span>
                {line.sub && <span className="text-13 text-ink-soft">{line.sub}</span>}
              </span>
              <span className="figure whitespace-nowrap text-15">{inr(line.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-3 grid gap-2 min-[420px]:grid-cols-3">
        <Sum label="Before GST" value={inr(amount)} />
        <Sum label="GST" value={inr(gst)} />
        <Sum label="Total" value={inr(total)} strong />
      </dl>
    </Panel>
  );
}

/** A figure before GST with its with-GST figure under it; an addendum is signed. */
function WithGst({ amount, signed = false, strong = false }: { amount: number; signed?: boolean; strong?: boolean }) {
  const money = signed ? inrDelta : inr;
  return (
    <span className="grid shrink-0 justify-items-end">
      <span className={`figure whitespace-nowrap text-15 ${strong ? "font-semibold" : ""}`}>{money(amount)}</span>
      <span className="figure whitespace-nowrap text-13 text-ink-soft">{money(withGst(amount).total)} with GST</span>
    </span>
  );
}

function Sum({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="glass-inner min-w-0 px-3 py-2">
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className={`figure truncate text-15 ${strong ? "font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}
