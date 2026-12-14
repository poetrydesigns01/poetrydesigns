/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Empty, Icon, Panel } from "@/components/admin/glass-kit";
import { stateTone } from "@/components/pricing/pricing-kit";
import { StaffRevisedPricing } from "@/components/pricing/staff-pricing";
import { useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { SpecCard } from "@/components/specs/spec-card";
import { useFirm, useSeesNetCost } from "@/lib/demo-store";
import { estimate, estimateInputFor } from "@/lib/estimate";
import type { Firm } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import { clientPays, type ClientPays } from "@/lib/money";
import { REVISED_PRICING_ANCHOR } from "@/lib/project-routes";
import { canSeeNetCost } from "@/lib/visibility";
import { PRICE_WORDS } from "@/lib/words";

// The Estimate tab, one place for the money as agreed. First ONE box of what the client pays
// (step 1, D3): House (the contract value as signed) + Changes (approved addenda) = Net cost
// (what the instalments and the client's "Total with GST" follow) + Around the house (Part B as
// agreed, billed apart from the instalments) = the total, each before GST with its with-GST
// figure, then the total before GST and with GST. The spec sits beside it. Then the estimate as signed, line by line
// in its two parts, without totals of their own (they are the box's lines); then, while the
// project has revised pricing or may have one, the revised pricing section with every action.
// Two columns follow the tab's own width (a container), so the chat panel beside the tab never
// squeezes them. The Net cost line is for business development, finance and the admin only
// (canSeeNetCost): an architect reads the house, the changes, around the house and the total.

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
  const role = useStaffRole();
  const net = useSeesNetCost() && canSeeNetCost(role);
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
  const pays = clientPays(firm, projectId);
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

  // The one box of what the client pays: House + Changes + Around the house = Total.
  const box = pays ? (
    <ClientPaysBox
      pays={pays}
      net={net}
      notes={{
        house: [pays.lines.find((l) => l.key === "house")?.note ?? "", p.signedOn ? `signed ${dayWords(p.signedOn)}` : "not signed"]
          .filter(Boolean)
          .join(", "),
        changes: addenda.map((step) => (step.at ? `${step.label}, ${dayWords(step.at)}` : step.label)).join(" · "),
      }}
      aside={
        <span className="flex flex-wrap items-center gap-x-3">
          {live && (
            <a href={`#${REVISED_PRICING_ANCHOR}`} className="inline-flex min-h-11 items-center">
              <StatusChip tone={stateTone(live)}>{`Revised pricing · ${live.stateWords}`}</StatusChip>
            </a>
          )}
          <span className="inline-flex items-center gap-1.5 text-13 text-lime/75">
            <Icon name="file" className="size-3.5" />
            Signed agreement.pdf
          </span>
        </span>
      }
    />
  ) : null;

  return (
    <div className="@container grid gap-5">
      {/* The spec takes the space right of the box once the tab is 768 px wide. */}
      {spec ? (
        <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
          {box}
          <SpecCard projectId={projectId} specId={spec.specId} />
        </div>
      ) : (
        box
      )}

      {!input || !result ? (
        <Panel title="Estimate">
          <Empty>No estimate yet.</Empty>
        </Panel>
      ) : (
        // The estimate as signed, line by line. Its totals are the box's House and Around the
        // house above, so they are not said again here.
        <div className="grid gap-5 @4xl:grid-cols-2">
          <Part
            title="A. The house"
            lines={[
              // A project brought in without an area or rate has no area line to show.
              ...(input.area > 0 && input.rate > 0
                ? [
                    {
                      name: "Built-up area",
                      sub: `${input.area.toLocaleString("en-IN")} sq ft × ${inr(input.rate)}`,
                      amount: result.partA.base,
                    },
                  ]
                : []),
              ...input.addOns.map((a) => ({ name: a.name, amount: a.amount })),
            ]}
            aside={<span className="glass-chip">{revised ? "As signed" : PRICE_WORDS.beforeGst}</span>}
          />
          <Part
            title="B. Around the house"
            lines={result.partB.items.map((item) => ({
              name: item.name,
              sub: item.formula === inr(item.amount) ? undefined : item.formula,
              amount: item.amount,
              chip: movedNames.has(item.name) ? "In revised pricing" : undefined,
            }))}
            aside={<span className="glass-chip">{PRICE_WORDS.beforeGst}</span>}
          />
        </div>
      )}

      {shows && (
        <div id={REVISED_PRICING_ANCHOR} ref={pricingRef} className="scroll-mt-4 pt-3">
          <StaffRevisedPricing projectId={projectId} />
        </div>
      )}
    </div>
  );
}

/**
 * What the client pays, the one box on the tab (step 1, D3): House (the contract value as
 * signed), Changes (approved addenda; left out when there are none) and Around the house (Part
 * B as agreed), each before GST with its with-GST figure under it; then the total, before GST
 * and with GST.
 */
function ClientPaysBox({
  pays,
  net,
  notes,
  aside,
}: {
  pays: ClientPays;
  /** Whether the viewer may read the Net cost line (canSeeNetCost). */
  net: boolean;
  notes: { house: string; changes: string };
  aside?: ReactNode;
}) {
  const headId = useId();
  const lines = pays.lines.filter((l) => l.key !== "total" && (net || l.key !== "net"));
  return (
    <section aria-labelledby={headId} className="glass-dark grid content-start gap-3 p-5 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={headId} className="text-17 font-semibold">
          {pays.title}
        </h2>
        {aside}
      </header>
      <ul className="grid">
        {lines.map((line) => {
          const note = line.key === "house" ? notes.house : line.key === "changes" ? notes.changes || line.note : line.note;
          const sign = line.key === "house" ? "" : line.key === "net" ? "= " : "+ ";
          return (
            <li key={line.key} className="flex items-start justify-between gap-4 border-b border-lime/15 py-2.5">
              <span className="grid min-w-0">
                <span className="text-15 font-semibold">{`${sign}${line.label}`}</span>
                {note && <span className="text-13 text-lime/75">{note}</span>}
              </span>
              <span className="grid shrink-0 justify-items-end">
                <span className="figure whitespace-nowrap text-15">{inr(line.amount)}</span>
                <span className="figure whitespace-nowrap text-13 text-lime/75">
                  {inr(line.total)} {PRICE_WORDS.withGst}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <span className="grid gap-1">
          <span className="lettering text-lime/75">{pays.totalLabel}</span>
          <span className="figure text-15">{pays.totalWords.before}</span>
        </span>
        <span className="grid justify-items-end gap-1">
          <span className="figure text-32">{inr(pays.total.total)}</span>
          <span className="text-13 text-lime/75">With GST</span>
        </span>
      </div>
    </section>
  );
}

function Part({ title, lines, aside }: { title: string; lines: Line[]; aside?: ReactNode }) {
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
    </Panel>
  );
}
