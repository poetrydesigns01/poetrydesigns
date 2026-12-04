/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Empty, Icon, Panel } from "@/components/admin/glass-kit";
import { stateTone } from "@/components/pricing/pricing-kit";
import { StaffRevisedPricing } from "@/components/pricing/staff-pricing";
import { StatusChip } from "@/components/register/status-chip";
import { SpecCard } from "@/components/specs/spec-card";
import { withGst } from "@/lib/demo-data";
import { useFirm } from "@/lib/demo-store";
import { estimate, estimateInputFor } from "@/lib/estimate";
import type { Firm } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { inr, inrDelta } from "@/lib/format";
import { REVISED_PRICING_ANCHOR } from "@/lib/project-routes";

// The Estimate tab, one place for the money as agreed: the agreement (the contract value as
// signed, every addendum since and the net cost they come to, each before and with GST) with
// the spec beside it, the estimate as signed in two parts and its grand total; then, while the
// project has revised pricing or may have one, the revised pricing section with every action.
// The contract value is only ever the signed figure; revised pricing's final figure is the net
// cost. Each figure shows once: the revised area and add-ons live in their own section, so the
// estimate above stays as signed. Two columns follow the tab's own width (a container), so the
// chat panel beside the tab never squeezes them.

type Line = { name: string; sub?: string; amount: number; chip?: string };

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

/** The estimate as signed: priced without revised pricing, which has its own section below. */
function signedInput(projectId: ProjectId, firm: Firm) {
  return estimateInputFor(projectId, { ...firm, revisedPricingFor: () => null });
}

export function ProjectEstimate({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const pricingRef = useRef<HTMLDivElement>(null);
  const p = firm.project(projectId);
  const shows = !!p && p.phase !== "draft" && firm.showsRevisedPricing(projectId);
  // A link to "#revised-pricing" (a Today row, the old Revised pricing tab) lands on the
  // section: the tab is drawn once the record is read, after the browser's own jump.
  useEffect(() => {
    if (shows && hash === REVISED_PRICING_ANCHOR) pricingRef.current?.scrollIntoView({ block: "start" });
  }, [hash, shows]);
  if (!p || p.phase === "draft") return null;

  const addenda = p.valueHistory.slice(1);
  const input = signedInput(projectId, firm);
  const result = input ? estimate(input) : null;
  const spec = firm.projectSpec(projectId);
  const revised = shows ? firm.revisedPricingFor(projectId) : null;
  // While it is being worked on, a chip at the top leads down to it.
  const live = revised && revised.state !== "approved" ? revised : null;
  // A sump or compound wall that revised pricing prices in the house is said once there: its
  // signed Part B line is marked, so nobody counts it twice.
  const inRevised = new Set(revised?.addOns.map((a) => a.preset) ?? []);
  const movedNames = new Set(
    (input?.partB ?? [])
      .filter((item) => (item.id === "compound" && inRevised.has("compound-wall")) || (item.id === "sump" && inRevised.has("sump")))
      .map((item) => item.name),
  );

  const agreement = (
    <Panel
      title="Agreement"
      aside={
        <span className="flex flex-wrap items-center gap-x-3">
          {live && (
            <a href={`#${REVISED_PRICING_ANCHOR}`} className="inline-flex min-h-11 items-center">
              <StatusChip tone={stateTone(live)}>{`Revised pricing · ${live.stateWords}`}</StatusChip>
            </a>
          )}
          <span className="inline-flex items-center gap-1.5 text-13 text-ink-soft">
            <Icon name="file" className="size-3.5" />
            Signed agreement.pdf
          </span>
        </span>
      }
    >
      <ul className="grid gap-1">
        <ValueRow
          label="Contract value"
          sub={p.signedOn ? `Signed ${dayWords(p.signedOn)}` : "Not signed"}
          amount={p.signedContract.amount}
        />
        {addenda.map((step, i) => (
          <ValueRow key={`${step.label}-${i}`} label={step.label} sub={step.at ? dayWords(step.at) : undefined} amount={step.amount} signed />
        ))}
        {addenda.length > 0 && (
          <li className="flex items-center justify-between gap-4 border-t border-ink/10 px-3 pt-3 pb-1">
            <span className="text-15 font-semibold">Net cost</span>
            <WithGst amount={p.netCost.amount} strong />
          </li>
        )}
      </ul>
    </Panel>
  );

  return (
    <div className="@container grid gap-5">
      {/* The spec takes the space right of the agreement once the tab is 768 px wide. */}
      {spec ? (
        <div className="grid gap-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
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
          <div className="grid gap-5 @4xl:grid-cols-2">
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
              aside={revised ? <span className="glass-chip">As signed</span> : undefined}
            />
            <Part
              title="B. Around the house"
              lines={result.partB.items.map((item) => ({
                name: item.name,
                sub: item.formula === inr(item.amount) ? undefined : item.formula,
                amount: item.amount,
                chip: movedNames.has(item.name) ? "In revised pricing" : undefined,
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

      {shows && (
        <div id={REVISED_PRICING_ANCHOR} ref={pricingRef} className="scroll-mt-4 pt-3">
          <StaffRevisedPricing projectId={projectId} />
        </div>
      )}
    </div>
  );
}

/** A line of the agreement: its name and date, the figure before GST with its with-GST figure under it. */
function ValueRow({ label, sub, amount, signed = false }: { label: string; sub?: string; amount: number; signed?: boolean }) {
  return (
    <li className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
      <span className="grid min-w-0">
        <span className="text-15 font-semibold">{label}</span>
        {sub && <span className="text-13 text-ink-soft">{sub}</span>}
      </span>
      <WithGst amount={amount} signed={signed} />
    </li>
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
              <span className="grid min-w-0 justify-items-start gap-0.5">
                <span className="text-15 font-semibold">{line.name}</span>
                {line.sub && <span className="text-13 text-ink-soft">{line.sub}</span>}
                {line.chip && <span className="glass-chip chip-locked">{line.chip}</span>}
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
