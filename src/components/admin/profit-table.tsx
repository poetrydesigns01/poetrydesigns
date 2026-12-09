/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import { inr, inrSigned, percent } from "@/lib/format";
import { healthRank, projectHealth, type ProjectHealth } from "@/lib/health";
import { PRICE_WORDS } from "@/lib/words";
import { GlassTable, inrShort, StatCard, StatRow } from "./glass-kit";
import { portfolio } from "./portfolio";

// The profit view under the admin's project cards: the projects worst first by health (the
// worst reason shows, never "Healthy" for a project with a problem: Escalated, days late,
// Payment overdue, Thin margin, else On track), then the figures, all before GST: net cost,
// work done, costs so far, margin so far, received, spent and cash. A loss or a cash shortfall
// is written in brick. Each project opens its Money tab. Nothing shows before the first
// project opens: the cards above say what to do.

const BEFORE = PRICE_WORDS.beforeGst;

function HealthChip({ h }: { h: ProjectHealth }) {
  return (
    <span title={h.detail || undefined}>
      <StatusChip tone={h.tone}>{h.words}</StatusChip>
    </span>
  );
}

export function ProfitTable() {
  const firm = useFirm();
  const rows = firm.projects
    .filter((p) => p.phase !== "draft")
    .map((p) => ({ p, h: projectHealth(firm, p.id) }))
    .sort((a, b) => healthRank(a.h) - healthRank(b.h) || (a.p.marginPercent ?? Infinity) - (b.p.marginPercent ?? Infinity));
  if (rows.length === 0) return null;
  const health = new Map(rows.map((r) => [r.p.id, r.h]));
  const projects = rows.map((r) => r.p);
  const sum = portfolio(projects, firm);
  const healthOf = (p: ProjectView) => health.get(p.id) ?? projectHealth(firm, p.id);

  return (
    <section aria-labelledby="profit-head" className="grid gap-3">
      <h2 id="profit-head" className="flex min-h-11 items-baseline gap-2 px-1 pt-2.5 text-17 font-semibold text-ink">
        Profit
        <span className="lettering font-normal text-ink-soft">{BEFORE}</span>
      </h2>
      <StatRow cols={5} label={`Profit, ${BEFORE}`}>
        <StatCard
          label={PRICE_WORDS.net}
          value={inrShort(sum.contract)}
          sub={`${projects.length === 1 ? "1 project" : `${projects.length} projects`}, ${BEFORE}`}
          icon="file"
        />
        <StatCard label="Work done" value={inrShort(sum.workDone)} sub={BEFORE} icon="hammer" />
        <StatCard label="Costs so far" value={inrShort(sum.costs)} sub={BEFORE} icon="truck" />
        <StatCard
          label="Margin so far"
          value={sum.marginPercent === null ? "–" : percent(sum.marginPercent)}
          sub={`${inrShort(sum.margin)} ${BEFORE}`}
          icon="chart"
          tone={sum.margin < 0 ? "late" : undefined}
        />
        <StatCard
          label="Cash in hand"
          value={inrShort(sum.cash)}
          sub={`Received less spent, ${BEFORE}`}
          icon="rupee"
          tone={sum.cash < 0 ? "late" : undefined}
        />
      </StatRow>

      <section aria-label="Profit by project" className="glass-strong p-3 sm:p-5">
        <GlassTable<ProjectView>
          caption={`Profit by project, ${BEFORE}`}
          rows={projects}
          rowKey={(p) => p.id}
          wide="xl"
          chip={(p) => <HealthChip h={healthOf(p)} />}
          lead={(p) => (
            <Link href={`/staff/projects/${p.id}/money`} className="link -my-3 inline-flex min-h-11 items-center">
              {p.name}
            </Link>
          )}
          columns={[
            {
              label: "Project",
              cell: (p) => (
                <span className="grid justify-items-start gap-1">
                  <Link href={`/staff/projects/${p.id}/money`} className="link -my-3 inline-flex min-h-11 items-center whitespace-nowrap">
                    {p.name}
                  </Link>
                  <HealthChip h={healthOf(p)} />
                </span>
              ),
            },
            { label: PRICE_WORDS.net, align: "right", cell: (p) => <Fig>{inr(p.contractValue)}</Fig> },
            {
              label: "Work done",
              align: "right",
              cell: (p) =>
                p.margin === null ? (
                  <Dash />
                ) : (
                  <span className="grid">
                    <Fig>{inr(p.workDone)}</Fig>
                    <span className="text-13 font-normal text-ink-soft">{p.workDonePercent}%</span>
                  </span>
                ),
            },
            { label: "Costs", align: "right", cell: (p) => (p.margin === null ? <Dash /> : <Fig>{inr(p.costs)}</Fig>) },
            {
              label: "Margin",
              align: "right",
              cell: (p) =>
                p.margin === null ? (
                  <Dash />
                ) : (
                  <span className="grid">
                    <Fig late={p.margin < 0}>{inrSigned(p.margin)}</Fig>
                    <span className={`text-13 ${p.margin < 0 ? "late-text" : "font-normal text-ink-soft"}`}>
                      {percent(p.marginPercent ?? 0)}
                    </span>
                  </span>
                ),
            },
            { label: "Received", align: "right", cell: (p) => <Fig>{inr(p.received)}</Fig> },
            { label: "Spent", align: "right", cell: (p) => <Fig>{inr(p.spent)}</Fig> },
            { label: "Cash", align: "right", cell: (p) => <Fig late={p.cash < 0}>{inrSigned(p.cash)}</Fig> },
          ]}
        />
      </section>
    </section>
  );
}

function Fig({ late = false, children }: { late?: boolean; children: string }) {
  return <span className={`figure whitespace-nowrap ${late ? "late-text" : "font-normal"}`}>{children}</span>;
}

function Dash() {
  return <span className="font-normal text-ink-soft">–</span>;
}
