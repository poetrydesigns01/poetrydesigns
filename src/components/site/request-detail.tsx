/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { SiteRequestSteps, siteStatusTone } from "@/components/inbox/request-steps";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { MaterialReport } from "@/components/reports/material-report";
import { NotFoundCard } from "@/components/shared/not-found-card";
import { useTabTitle } from "@/components/shared/tab-title";
import { useFirm, useViewer } from "@/lib/demo-store";
import { formatShortDate, formatStampShort } from "@/lib/format";
import { PROJECT_HREF } from "@/lib/project-routes";
import { SITE_PLACE_HREF } from "@/lib/staff-routes";
import { stageTitle, daysText, unitWords } from "@/lib/words";
import { DeliveredButton, orderWords, ordersToReceive } from "./rows";
import { FactRow, Icon, PanelHead, procurementDays, requestTitle } from "./site-kit";
import "./site.css";

// One request as the site follows it (Poetry, 12 Dec): four steps with their dates (Requested,
// Accepted, Dispatched, Received), how long it has waited, each line with its order and the
// vendor's number to call, and "Mark received" for each order on its way (audit F15): a request
// ordered in part stays open, saying what is still to order. No prices.

export function RequestDetail({ no }: { no: string }) {
  const firm = useFirm();
  const me = useViewer("site");
  const request = firm.requests.find((r) => r.no === no);
  useTabTitle(request?.no, "My requests");
  const back = { label: "Back to my requests", href: SITE_PLACE_HREF.requests };

  if (!request) {
    return (
      <div className="site-screen">
        <NotFoundCard place="Request" words="This request is not in the portal" back={back} />
      </div>
    );
  }

  const days = procurementDays(request);
  const ordered = request.pos.length > 0;
  const delivered = Boolean(request.deliveredAt);
  const toReceive = ordersToReceive(request);
  const raiser = firm.person(request.by);

  return (
    <div className="site-screen">
      <StaffBoard place={request.no} headline={requestTitle(request, firm)} chip={false} back={back} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-4">
          <section className="glass-strong grid gap-5 p-4 sm:p-6" aria-label="Status">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone={siteStatusTone(request)}>{request.siteStatusWords}</StatusChip>
                {request.late && !delivered && <StatusChip tone="late">Late for site</StatusChip>}
              </div>
              {!ordered && !request.queued && (
                <p className="text-15 text-ink">
                  Waiting <span className={`font-semibold tabular-nums ${days > 3 ? "late-text" : ""}`}>{daysText(days)}</span>
                </p>
              )}
            </div>
            <SiteRequestSteps r={request} />
            {request.stillToOrder && !delivered && <p className="text-15 font-semibold text-ink">{request.stillToOrder.charAt(0).toUpperCase() + request.stillToOrder.slice(1)}</p>}
            {toReceive.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {toReceive.map((po, i) => (
                  <DeliveredButton key={po.no} request={request} po={po.no} person={me.id} primary={i === 0} />
                ))}
              </div>
            )}
          </section>

          <section className="glass p-2 sm:p-3" aria-labelledby="lines-title">
            <PanelHead id="lines-title" title="Items" icon="box" count={request.lines.length} />
            <ul className="grid gap-1">
              {request.lines.map((line) => {
                const item = firm.catalogueAll.find((c) => c.id === line.material);
                const pos = request.pos.filter((po) => po.lines.some((l) => l.lineId === line.id));
                return (
                  <li key={line.id} className="glass-row grid gap-1.5 px-3 py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 text-15 text-ink">
                        {(item?.name ?? line.material).replace(/\s*\(.*\)$/, "")}, {line.sub}
                      </span>
                      <span className="shrink-0 text-15 tabular-nums text-ink">
                        {line.qty.toLocaleString("en-IN")} {unitWords(line.unit)}
                      </span>
                    </div>
                    {pos.length === 0 ? (
                      <p className="text-13 text-ink-soft">Not dispatched yet</p>
                    ) : (
                      pos.map((po) => {
                        const vendor = firm.vendors.find((v) => v.id === po.vendorId);
                        const qty = po.lines.find((l) => l.lineId === line.id)?.qty ?? 0;
                        return (
                          <p key={po.no} className="flex flex-wrap items-center gap-x-2 text-13 text-ink-soft">
                            <span className="font-semibold tabular-nums text-ink">{orderWords(po.no)}</span>
                            <span>
                              {vendor?.name ?? po.vendor} · {qty.toLocaleString("en-IN")} {unitWords(line.unit)} · {formatShortDate(po.at)}
                              {po.receivedAt ? ` · Received ${formatShortDate(po.receivedAt)}` : " · On its way"}
                            </span>
                            {vendor && (
                              <a href={`tel:${vendor.phone.replace(/\s/g, "")}`} className="link inline-flex min-h-11 items-center text-ink">
                                {vendor.phone}
                              </a>
                            )}
                          </p>
                        );
                      })
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <section className="glass grid gap-1 p-2 sm:p-3" aria-label="Details">
          <dl className="grid gap-0.5">
            <FactRow label="Project">
              {request.projectName}
              {request.projectCode && <span className="text-13 text-ink-soft"> · {request.projectCode}</span>}
            </FactRow>
            <FactRow label="Stage">
              <Link href={PROJECT_HREF.stage(request.projectId, request.n)} className="link -my-2 inline-flex min-h-11 items-center">
                {stageTitle(request.n, request.stageWork || undefined)}
              </Link>
            </FactRow>
            <FactRow label="Needed by">{formatShortDate(request.neededBy)}</FactRow>
            <FactRow label="Sent by">{raiser?.name ?? request.by}</FactRow>
            <FactRow label="Sent">{formatStampShort(request.at)}</FactRow>
          </dl>
          <details className="group px-1 pb-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-2 text-15 font-semibold text-ink hover:bg-white/50">
              <span className="flex items-center gap-2">
                <Icon name="sheet" className="size-5 text-laterite" />
                Requirement report
              </span>
              <Icon name="chevron" className="size-5 text-ink-soft transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-2 overflow-x-auto">
              <MaterialReport no={request.no} />
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}
