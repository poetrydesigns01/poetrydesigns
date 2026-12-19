/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Count, GlassTable, inrShort, Panel, StatCard, StatRow, WaitChip } from "@/components/admin/glass-kit";
import { requestChip } from "@/components/finance/request-words";
import { useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { HouseFacts, SpecSections } from "@/components/specs/house-sheet";
import { useFirm, useSeesMoney } from "@/lib/demo-store";
import type { PoView, RequestView } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import { stageRequestHref } from "@/lib/staff-routes";
import type { WorkOrderView } from "@/lib/portal";
import { canSeeMoney } from "@/lib/visibility";
import { stageTag } from "./record-kit";

// The Specification sheet tab (the address keeps /materials; Poetry, 12 Dec): the house's facts
// (the PID: floor to floor height, plinth, lintel, walls, concrete) and its specification, then,
// for everyone but the site, the material orders: what the site has asked for and how
// procurement answered (the material requests with their status and how long each has waited,
// the POs sent to vendors, and the work orders for labour and services). The site reads the
// sheet without a rate, a price or an extra charge, and orders material inside the open stage.

export function ProjectMaterials({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const role = useStaffRole();
  const money = useSeesMoney() && canSeeMoney(role);
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  return (
    <div className="grid gap-5 @container">
      <HouseFacts projectId={projectId} />
      <SpecSections projectId={projectId} moneyFree={!money} />
      {role !== "site" && <MaterialOrders projectId={projectId} money={money} />}
    </div>
  );
}

/** The project's material requests, POs and work orders, under one heading. PO values only for the roles that see money. */
function MaterialOrders({ projectId, money }: { projectId: ProjectId; money: boolean }) {
  const firm = useFirm();
  const role = useStaffRole();
  const headId = useId();
  const requests = firm.requests.filter((r) => r.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at));
  const open = requests.filter((r) => !r.queued && (r.status === "New" || r.status === "Seen" || r.status === "PO in part"));
  const pos = firm.pos.filter((po) => po.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at));
  const orders = firm.workOrders.filter((w) => w.projectId === projectId);
  const delivered = requests.filter((r) => r.status === "Delivered").length;
  const linkable = role === "finance";

  const requestName = (r: RequestView) => {
    const more = r.lines.length > 1 ? ` +${r.lines.length - 1}` : "";
    return (
      <span className="grid min-w-0">
        {linkable && !r.queued ? (
          <Link href={stageRequestHref(r)} className="link -my-3 inline-flex min-h-11 items-center whitespace-nowrap">
            {r.no}
          </Link>
        ) : (
          <span className="whitespace-nowrap">{r.no}</span>
        )}
        <span className="max-w-64 truncate text-13 font-normal text-ink-soft">
          {r.lineWords[0]}
          {more}
        </span>
      </span>
    );
  };

  return (
    <section aria-labelledby={headId} className="grid gap-5 pt-3">
      <h2 id={headId} className="display text-22 text-ink">
        Material orders
      </h2>
      <StatRow cols={money ? 4 : 3} label="Material orders at a glance">
        <StatCard label="Requests" value={requests.length} icon="box" />
        <StatCard
          label="Waiting on a PO"
          value={open.length}
          sub={open.some((r) => r.late) ? <span className="late-text">{open.filter((r) => r.late).length} late</span> : undefined}
          icon="clock"
        />
        {money && <StatCard label="Ordered" value={inrShort(pos.reduce((t, po) => t + po.amount, 0))} sub="Before GST" icon="truck" />}
        <StatCard label="Delivered" value={delivered} icon="check" />
      </StatRow>

      <Panel title="Requests" aside={<Count n={requests.length} />} strong>
        <GlassTable<RequestView>
          caption="Material requests"
          rows={requests}
          rowKey={(r) => r.no}
          wide="@3xl"
          empty="No requests yet."
          chip={(r) => (r.queued ? <StatusChip tone="locked">Not sent</StatusChip> : requestChip(r))}
          columns={[
            { label: "Request", cell: requestName },
            { label: "Stage", width: "w-24", cell: (r) => <span className="font-normal">{stageTag(r.n)}</span> },
            { label: "Needed by", width: "w-28", cell: (r) => <span className="font-normal">{dayWords(r.neededBy)}</span> },
            {
              label: "Waiting",
              width: "w-28",
              cell: (r) =>
                r.status === "Delivered" || r.status === "PO uploaded" || r.queued ? (
                  <span className="font-normal text-ink-soft">–</span>
                ) : (
                  <WaitChip days={r.days} />
                ),
            },
            {
              label: "PO",
              cell: (r) =>
                r.pos.length === 0 ? (
                  <span className="font-normal text-ink-soft">–</span>
                ) : (
                  <span className="grid text-13 font-normal">
                    {r.pos.map((po) => (
                      <span key={po.no} className="whitespace-nowrap">
                        {po.no}
                      </span>
                    ))}
                  </span>
                ),
            },
            {
              label: "Status",
              width: "w-40",
              phone: false,
              cell: (r) => (r.queued ? <StatusChip tone="locked">Not sent</StatusChip> : requestChip(r)),
            },
          ]}
        />
      </Panel>

      {/* Side by side once the tab itself is 64rem wide (the chat panel narrows it from 1280 px). */}
      <div className="grid gap-5 @5xl:grid-cols-2">
        <Panel title="Purchase orders" aside={<Count n={pos.length} />}>
          <GlassTable<PoView>
            caption="Purchase orders"
            rows={pos}
            rowKey={(po) => po.no}
            wide="@md"
            empty="No POs yet."
            chip={(po) => (po.billed ? <StatusChip tone="done">Billed</StatusChip> : <StatusChip tone="waiting">Not billed</StatusChip>)}
            columns={[
              {
                label: "PO",
                cell: (po) => (
                  <span className="grid min-w-0">
                    <span className="whitespace-nowrap">{po.no}</span>
                    <span className="truncate text-13 font-normal text-ink-soft">{po.vendor}</span>
                  </span>
                ),
              },
              { label: "Date", width: "w-24", cell: (po) => <span className="font-normal">{dayWords(po.at)}</span> },
              ...(money ? [{ label: "With GST", align: "right" as const, cell: (po: PoView) => <span className="figure">{inr(po.total)}</span> }] : []),
              {
                label: "Bill",
                phone: false,
                width: "w-28",
                cell: (po) =>
                  po.billed ? <StatusChip tone="done">Billed</StatusChip> : <StatusChip tone="waiting">Not billed</StatusChip>,
              },
            ]}
          />
        </Panel>

        <Panel title="Work orders" aside={<Count n={orders.length} />}>
          <GlassTable<WorkOrderView>
            caption="Work orders"
            rows={orders}
            rowKey={(w) => w.id}
            wide="@md"
            empty="No labour asked for."
            chip={(w) => <StatusChip tone={w.tone}>{w.statusWords}</StatusChip>}
            columns={[
              {
                label: "Labour",
                cell: (w) => (
                  <span className="grid min-w-0">
                    <span>{w.trade}</span>
                    <span className="truncate text-13 font-normal text-ink-soft">{w.crew ?? w.taskTitle}</span>
                  </span>
                ),
              },
              { label: "Start", width: "w-24", cell: (w) => <span className="font-normal">{dayWords(w.startOn)}</span> },
              { label: "Days", width: "w-16", align: "right", cell: (w) => <span className="figure font-normal">{w.days}</span> },
              {
                label: "Status",
                phone: false,
                width: "w-32",
                cell: (w) => <StatusChip tone={w.tone}>{w.statusWords}</StatusChip>,
              },
            ]}
          />
        </Panel>
      </div>
    </section>
  );
}
