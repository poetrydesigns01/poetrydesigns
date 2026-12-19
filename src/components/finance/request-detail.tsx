/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { GlassTable, Icon, Meter, Panel } from "@/components/admin/glass-kit";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { MaterialReport } from "@/components/reports/material-report";
import { NotFoundCard } from "@/components/shared/not-found-card";
import { useTabTitle } from "@/components/shared/tab-title";
import { FactRow, RequestSteps } from "@/components/site/site-kit";
import { today } from "@/lib/clock";
import { useDemo, useFirm, useSessionPerson, useViewer } from "@/lib/demo-store";
import type { PoView, RequestView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";
import { datePart, daysBetween, formatShortDate, formatStampShort, inr } from "@/lib/format";
import { postHolder } from "@/lib/posts";
import { stageRequestHref } from "@/lib/staff-routes";
import { LinkPo } from "./link-po";
import { MarkSeen } from "./mark-seen";
import { WaitingChip, requestChip } from "./request-words";
import { procuresFor } from "./shared";
import { WorkOrders } from "./work-orders";
import { unitWords } from "@/lib/words";

// One material request, for procurement and for accounts (who read it; procurement acts on
// it): an unlisted page since 19 Dec, when requests moved into each stage's Requests tab (the way
// back goes there). At the left what the site asked for, tagged with the project code, the stage
// and the engineer who raised it, and how much is ordered; at the right the Zoho PO.

function MarkDelivered({ request, person }: { request: RequestView; person: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  return (
    <button
      type="button"
      className="btn btn-primary min-h-12 w-full sm:w-auto"
      aria-disabled={pause.pending !== null}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { receiveOrder } = demo;
        pause.start({
          what: `${request.no}, marked delivered`,
          origin: event.currentTarget,
          commit: () => void receiveOrder(request.no, undefined, person),
        });
      }}
    >
      Mark delivered
    </button>
  );
}

export function RequestDetail({ no }: { no: string }) {
  const firm = useFirm();
  const me = useViewer("finance");
  // A write is recorded as whoever signed in (the admin too); with nobody signed in, as the screen is seen.
  const actor = useSessionPerson() ?? me.id;
  const request = firm.requests.find((r) => r.no === no);
  useTabTitle(request?.no, "Requests");
  // An unlisted page (Poetry, 19 Dec): requests are worked on their stage's Requests tab, where the way back goes.
  const back = request ? { label: `Back to stage ${request.n}`, href: stageRequestHref(request) } : { label: "Back to Today", href: "/staff/finance" };

  if (!request) return <NotFoundCard place="Requests" words="This request is not in the portal" back={back} />;
  if (request.queued) {
    return (
      <StaffBoard
        place="Requests"
        headline="Not raised yet"
        state="Saved on the site phone; it goes out with the signal."
        chip={false}
        back={back}
      />
    );
  }

  const project = firm.project(request.projectId);
  const raiser = firm.person(request.by);
  const canBuy = firm.buysFor(request.projectId, actor) || procuresFor(me.id, project);
  // Who buys for this site: the procurement lead when on its team, else the first of the team,
  // else the procurement lead.
  const team = project?.team.procurement ?? [];
  const lead = postHolder(firm, "procurementLead")?.personId;
  const buyer = firm.person((lead && team.includes(lead) ? lead : team[0]) ?? lead ?? "");
  const left = daysBetween(today(), request.neededBy);
  const open = request.status !== "Delivered";

  // Still with the house's Project Manager, or sent back by him (Poetry, 19 Dec): procurement
  // only reads it, as StageBuying shows it greyed.
  const checked = request.approval === "approved";
  const pmWords = request.approval === "pending" ? "With the Project Manager" : "Sent back by the Project Manager";
  const heading = !checked
    ? pmWords
    : request.status === "PO in part"
      ? "Link another PO"
      : request.status === "New" || request.status === "Seen"
        ? "Zoho PO"
        : request.status === "PO uploaded"
          ? "Delivery"
          : "Delivered";

  return (
    <>
      <StaffBoard
        place="Requests"
        headline={request.no}
        state={[request.projectName, request.projectCode, request.stageName].filter(Boolean).join(" · ")}
        chip={false}
        back={back}
      />

      <div className="mt-6 grid gap-5 lg:grid-cols-12">
        <div className="grid content-start gap-5 lg:col-span-5">
          <Panel title="Request" aside={requestChip(request, { late: false })}>
            {checked && (
              <div className="px-1 pb-4">
                <RequestSteps r={request} />
              </div>
            )}
            <dl className="grid gap-0.5">
              <FactRow label="Project">
                <Link href={`/staff/projects/${request.projectId}`} className="link -my-2 inline-flex min-h-11 items-center">
                  {request.projectName}
                </Link>
              </FactRow>
              {request.projectCode && (
                <FactRow label="Code">
                  <span className="figure">{request.projectCode}</span>
                </FactRow>
              )}
              <FactRow label="Stage">
                <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                  <span>
                    {request.n > 0 ? `${request.stageName} · ` : ""}
                    {request.stageWork || "Before construction"}
                  </span>
                  {request.fromStage && <span className="glass-chip">Stage list</span>}
                </span>
              </FactRow>
              <FactRow label="Raised">{formatStampShort(request.sentAt || request.at)}</FactRow>
              <FactRow label="Needed by">
                {formatShortDate(request.neededBy)}
                {open && (
                  <span className={`text-13 ${request.late || left < 0 ? "late-text" : "text-ink-soft"}`}>
                    {" · "}
                    {left < 0 ? `${-left} days late` : left === 0 ? "today" : `in ${left} days`}
                  </span>
                )}
              </FactRow>
              <FactRow label="Waiting">{open ? <WaitingChip r={request} /> : "–"}</FactRow>
              <FactRow label="Raised by">
                <span className="inline-flex flex-wrap items-center justify-end gap-x-3">
                  <span>
                    {request.raisedByName}
                    {raiser?.title && <span className="text-13 text-ink-soft"> · {raiser.title}</span>}
                  </span>
                  {raiser?.phone && (
                    <a
                      href={`tel:${raiser.phone.replace(/\s/g, "")}`}
                      className="link -my-2 inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap"
                    >
                      <Icon name="phone" className="size-3.5" />
                      {raiser.phone}
                    </a>
                  )}
                </span>
              </FactRow>
            </dl>
          </Panel>

          <Panel title="Items">
            <ul className="grid gap-1">
              {request.lines.map((line) => {
                const item = firm.catalogue.find((c) => c.id === line.material);
                const ordered = request.ordered[line.id] ?? 0;
                // Measured against what the Project Manager approved, as Link PO's "left to order" is.
                const approved = request.approvedQty[line.id] ?? line.qty;
                const share = approved > 0 ? ordered / approved : 0;
                return (
                  <li key={line.id} className="glass-row grid gap-2 px-3 py-3">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-15 font-semibold">
                        {item?.name ?? line.material}, {line.sub}
                      </span>
                      <span className="figure text-15">
                        {ordered.toLocaleString("en-IN")} / {approved.toLocaleString("en-IN")} {unitWords(line.unit)}
                        {approved !== line.qty && <span className="text-13 text-ink-soft"> ({line.qty.toLocaleString("en-IN")} asked)</span>}
                      </span>
                    </p>
                    <Meter
                      value={share}
                      tone={request.status === "Delivered" ? "done" : share >= 1 ? "done" : "progress"}
                      label={`${item?.name ?? line.material}, ordered`}
                    />
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="grid content-start gap-5 lg:col-span-7">
          <Panel title={heading} strong>
            {!checked ? (
              <p className="flex flex-wrap items-center gap-2 px-1 text-15 text-ink-soft">
                <StatusChip tone="locked">{request.approval === "pending" ? "With PM" : "Sent back"}</StatusChip>
                <span>{request.approval === "pending" ? "Procurement orders it once he approves it." : (request.returnNote ?? "")}</span>
              </p>
            ) : !canBuy ? (
              <p className="px-1 text-15 text-ink-soft">With {buyer?.name ?? "procurement"}.</p>
            ) : request.status === "New" ? (
              <div className="grid justify-items-start gap-3 px-1">
                <StatusChip tone="waiting">New</StatusChip>
                <MarkSeen no={request.no} person={actor} primary className="min-h-12 w-full sm:w-auto" />
              </div>
            ) : request.status === "Seen" || request.status === "PO in part" ? (
              <LinkPo key={request.no} request={request} person={actor} />
            ) : request.status === "PO uploaded" ? (
              <div className="grid justify-items-start gap-3 px-1">
                <StatusChip tone="done">PO sent</StatusChip>
                <MarkDelivered request={request} person={actor} />
              </div>
            ) : (
              <p className="flex flex-wrap items-center gap-2 px-1 text-15">
                <StatusChip tone="done">Delivered</StatusChip>
                {request.deliveredAt && <span>{formatShortDate(datePart(request.deliveredAt))}</span>}
                {request.deliveredBy && (
                  <span className="text-ink-soft">{firm.person(request.deliveredBy)?.name ?? request.deliveredBy}</span>
                )}
              </p>
            )}
          </Panel>

          {request.pos.length > 0 && (
            <Panel title="Linked POs">
              <GlassTable<PoView>
                caption="Linked POs"
                rows={request.pos}
                rowKey={(po) => po.no}
                columns={[
                  {
                    // The PO, its vendor, then one line per item: the panel is too narrow for
                    // the lines to hold a column of their own.
                    label: "PO",
                    cell: (po) => (
                      <span className="grid gap-0.5">
                        <span>
                          <span className="whitespace-nowrap">{po.no}</span>
                          <span className="font-normal text-ink-soft"> · {po.vendor}</span>
                        </span>
                        <ul className="grid gap-0.5 text-13 font-normal text-ink-soft">
                          {po.lineWords.map((words) => (
                            <li key={words}>{words}</li>
                          ))}
                        </ul>
                      </span>
                    ),
                  },
                  {
                    label: "Before GST",
                    align: "right",
                    cell: (po) => <span className="figure whitespace-nowrap">{inr(po.amount)}</span>,
                  },
                  {
                    label: "With GST",
                    align: "right",
                    cell: (po) => <span className="figure whitespace-nowrap">{inr(po.total)}</span>,
                  },
                  {
                    label: "Bill",
                    phone: false,
                    cell: (po) =>
                      po.billed ? <StatusChip tone="done">Billed</StatusChip> : <StatusChip tone="waiting">Not billed</StatusChip>,
                  },
                ]}
                chip={(po) =>
                  po.billed ? <StatusChip tone="done">Billed</StatusChip> : <StatusChip tone="waiting">Not billed</StatusChip>
                }
                wide="xl"
              />
            </Panel>
          )}

          {request.taskId && canBuy && (
            <WorkOrders scope={request.projectId} person={actor} taskId={request.taskId} title="Labour for this task" />
          )}
        </div>

        <details className="glass p-3 sm:p-5 lg:col-span-12">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-17 font-semibold">
            <Icon name="file" />
            Requirement report
          </summary>
          <div className="mt-3 overflow-x-auto">
            <MaterialReport no={request.no} />
          </div>
        </details>
      </div>
    </>
  );
}
