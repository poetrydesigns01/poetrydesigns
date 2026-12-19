/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { dayWords } from "@/components/admin/admin-data";
import { Count, Empty, GlassTable, inrShort, Panel, StatCard } from "@/components/admin/glass-kit";
import { StruckNote, TwoStepDelete } from "@/components/admin/two-step-delete";
import { feesToHandle, FeeRows } from "@/components/finance/fee-rows";
import { hasFinance } from "@/components/finance/shared";
import { StageMoney } from "@/components/finance/stage-money";
import { useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { withGst } from "@/lib/demo-data";
import { useFirm, useSessionPerson } from "@/lib/demo-store";
import type { BillView } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { formatShortDate, formatStampShort, inr, inrDelta, inrSigned, percent } from "@/lib/format";
import { moneyRowHref } from "@/lib/staff-routes";
import { beforeGstWords, instalmentsPaid, withGstWords } from "@/lib/money";
import type { PaymentStageView } from "@/lib/portal";
import { PRICE_WORDS } from "@/lib/words";
import { NotForRole, seesMoney } from "./project-frame";
import { useProjectViewer } from "./viewer";
import { StageStrip, stageTag, Stats } from "./record-kit";

const BEFORE = "Before GST";

// A project's money for finance and the admin: five figures, each said to be before GST (a loss
// or a cash shortfall in brick), the instalments (the eleven-dot track, "Sign-up + 4 of 10
// paid", then each with money in and bills against it), the net cost's history from
// the contract value as signed (the contract never changes; addenda move the net cost), orders not yet billed, and the bills. The admin alone deletes a bill, in two
// steps with a reason; it stays as a struck line and leaves the figures. A client change on site
// with a cost has its own line under the instalments ("Change payments"): it is in the Net cost
// from her approval and in Received and Cash once its payment is confirmed.
//
// Poetry, 19 Dec: money in and out are worked inside each stage (its Money tab), so the
// instalments here are read only, each opening its stage's Money tab. What belongs to no stage
// is worked here: the sign-up (confirm its receipt, raise its letter, enter a bill before stage
// 1), the architect fees and the hours bought.

function billWhat(bill: BillView, projectName: string): string {
  return `bill ${bill.billNo} from ${bill.vendor} on ${projectName}, ${inr(bill.amount)} before GST`;
}

export function ProjectMoney({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const role = useStaffRole();
  const viewer = useProjectViewer();
  const actor = useSessionPerson() ?? viewer.id;
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  if (!seesMoney(role)) return <NotForRole>Finance and admin only</NotForRole>;

  const stages = firm.payments(p.id);
  // Client changes on site with a cost: in the Net cost once approved, in Received and Cash once confirmed.
  const changePays = firm.changePayments(p.id);
  const bills = firm.bills.filter((b) => b.projectId === projectId);
  const committed = firm.pos.filter((po) => po.projectId === projectId && !po.billed);
  const projectPos = firm.pos.filter((po) => po.projectId === projectId).length;
  // "Sign-up + 4 of 10 paid", never "5 / 11".
  const paid = instalmentsPaid(stages);
  const billsFor = (n: number) => bills.filter((b) => b.n === n && !b.deleted).reduce((sum, b) => sum + b.amount, 0);
  const admin = role === "admin";
  const earlier = bills.filter((b) => b.earlier);
  const itemised = bills.filter((b) => !b.earlier);
  const losing = p.margin !== null && p.margin < 0;
  const books = hasFinance(firm.person(actor));
  const fees = feesToHandle(firm.clientRequests, projectId);
  const hours = firm.additions.filter((a) => a.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="grid gap-5 @container">
      {/* Every figure here is before GST, and each tile says so. */}
      <Stats cols={5} label="Money, before GST">
        <StatCard label={PRICE_WORDS.net} value={inrShort(p.contractValue)} sub={BEFORE} icon="file" />
        <StatCard label="Received" value={inrShort(p.received)} sub={BEFORE} icon="rupee" />
        <StatCard
          label="Spent"
          value={inrShort(p.spent)}
          sub={committed.length > 0 ? `${BEFORE} · ${inrShort(p.committed)} on order` : BEFORE}
          icon="truck"
        />
        <StatCard
          label="Margin"
          value={p.margin === null ? "In design" : percent(p.marginPercent ?? 0)}
          sub={p.margin === null ? undefined : `${inrSigned(p.margin)} ${PRICE_WORDS.beforeGst}`}
          icon="chart"
          tone={losing ? "late" : undefined}
        />
        <StatCard label="Cash" value={inrShort(p.cash)} sub={`Received less spent, ${PRICE_WORDS.beforeGst}`} icon="rupee" tone={p.cash < 0 ? "late" : undefined} />
      </Stats>

      <Panel title="Instalments" strong aside={stages.length > 0 ? <span className="text-15 text-ink-soft">{paid.words}</span> : undefined}>
        {/* The eleven-dot track: the sign-up, then instalments 1 to 10, each by where it stands. */}
        {stages.length > 0 && (
          <div className="mb-3 px-1">
            <StageStrip stages={stages} />
          </div>
        )}
        <GlassTable<PaymentStageView>
          caption="Instalments, money in and bills"
          empty="Payment schedule coming."
          rows={stages}
          rowKey={(s) => String(s.n)}
          wide="@3xl"
          chip={(s) => <StatusChip tone={s.tone}>{s.status}</StatusChip>}
          columns={[
            {
              label: "Instalment",
              cell: (s) => (
                <span className="grid min-w-0">
                  <Link href={moneyRowHref(projectId, s.n)} className="link justify-self-start">
                    {s.instalmentLabel}
                  </Link>
                  {s.name !== s.instalmentLabel && <span className="truncate text-13 font-normal text-ink-soft">{s.name}</span>}
                </span>
              ),
            },
            { label: "With GST", align: "right", cell: (s) => <span className="figure">{inr(s.total)}</span> },
            {
              label: "Received, with GST",
              align: "right",
              cell: (s) => <span className="figure font-normal">{s.received > 0 ? inr(s.received) : "–"}</span>,
            },
            {
              label: "Bills, before GST",
              align: "right",
              cell: (s) => <span className="figure font-normal">{billsFor(s.n) > 0 ? inr(billsFor(s.n)) : "–"}</span>,
            },
            {
              label: "Status",
              phone: false,
              width: "w-48",
              cell: (s) => <StatusChip tone={s.tone}>{s.status}</StatusChip>,
            },
          ]}
        />
      </Panel>

      {/* The sign-up belongs to no stage: its receipt, letter and bills before stage 1 are worked here. */}
      {stages.some((s) => s.n === 0) && (
        <div id="sign-up" className="scroll-mt-28">
          <StageMoney projectId={projectId} n={0} person={actor} />
        </div>
      )}

      {fees.length > 0 && (
        <Panel title="Architect fees" id="fees" className="scroll-mt-28" aside={<Count n={fees.length} />}>
          <ul className="grid gap-1">
            <FeeRows rows={fees} finance={books} person={actor} />
          </ul>
        </Panel>
      )}

      {hours.length > 0 && (
        <Panel title="Hours bought" aside={<Count n={hours.length} />}>
          <ul className="grid gap-1">
            {hours.map((a) => (
              <li key={a.id} className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
                <span className="grid min-w-0">
                  <span className="text-15 font-semibold">{a.hours} hours</span>
                  <span className="text-13 text-ink-soft">Received {formatShortDate(a.receivedOn)}</span>
                </span>
                <span className="grid text-right">
                  <span className="figure whitespace-nowrap text-15">{inr(a.amount)}</span>
                  <span className="text-13 text-ink-soft">{PRICE_WORDS.beforeGst}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* Changes on site the client approved with a cost: paid apart from the instalments. */}
      {changePays.length > 0 && (
        <Panel title="Change payments" aside={<Count n={changePays.length} />}>
          <ul className="grid gap-1">
            {changePays.map((c) => (
              <li key={c.id} data-row-id={`change-pay:${c.id}`} className="glass-row flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5">
                <span className="grid min-w-0 flex-1 basis-40">
                  <Link href={c.href} className="link justify-self-start truncate text-15 font-semibold">
                    {c.what}
                  </Link>
                  <span className="text-13 text-ink-soft">
                    Change payment · {stageTag(c.n)}
                    {c.reference ? ` · Ref ${c.reference}` : ""}
                  </span>
                </span>
                <StatusChip tone={c.tone}>{c.staffWords}</StatusChip>
                <span className="grid text-right">
                  <span className="figure whitespace-nowrap text-15">{inr(c.total)}</span>
                  <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-5 @2xl:grid-cols-2">
        <Panel
          title={PRICE_WORDS.net}
          aside={
            <span className="grid justify-items-end">
              <span className="figure text-15">{beforeGstWords(p.contractValue)}</span>
              <span className="figure text-13 text-ink-soft">{withGstWords(withGst(p.contractValue).total)}</span>
            </span>
          }
        >
          <ul className="grid gap-1">
            {p.valueHistory.map((step, i) => (
              <li key={`${step.label}-${i}`} className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
                <span className="grid min-w-0">
                  <span className="truncate text-15 font-semibold">{i === 0 ? PRICE_WORDS.contract : step.label}</span>
                  {step.at && <span className="text-13 text-ink-soft">{i === 0 ? `Signed ${dayWords(step.at)}` : dayWords(step.at)}</span>}
                </span>
                <span className="figure whitespace-nowrap text-15">{i === 0 ? inr(step.amount) : inrDelta(step.amount)}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="On order" aside={<Count n={committed.length} />}>
          {committed.length === 0 ? (
            <Empty>{projectPos === 0 ? "No orders yet." : "Every order is billed."}</Empty>
          ) : (
            <ul className="grid gap-1">
              {committed.map((po) => (
                <li key={po.no} className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
                  <span className="grid min-w-0">
                    <span className="truncate text-15 font-semibold">{po.no}</span>
                    <span className="truncate text-13 text-ink-soft">
                      {po.vendor} · {stageTag(po.n)}
                    </span>
                  </span>
                  <span className="figure whitespace-nowrap text-15">{inr(po.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        title="Bills"
        aside={<span className="figure text-15">{beforeGstWords(bills.filter((b) => !b.deleted).reduce((t, b) => t + b.amount, 0))}</span>}
        strong
      >
        {bills.length === 0 ? (
          <Empty>Nothing billed yet.</Empty>
        ) : (
          <ul className="grid gap-1">
            {earlier.length > 0 && (
              <li className="glass-row flex items-center justify-between gap-4 px-3 py-2.5">
                <span className="grid min-w-0">
                  <span className="truncate text-15 font-semibold">{earlier[0].label}</span>
                  <span className="text-13 text-ink-soft">Before the portal</span>
                </span>
                <span className="figure whitespace-nowrap text-15">{inr(earlier.reduce((t, b) => t + b.amount, 0))}</span>
              </li>
            )}
            {itemised.map((b) => {
              const gone = b.deleted;
              return (
                <li key={b.id} className="glass-row grid gap-2 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="grid min-w-0 flex-1 basis-40">
                      <span className={`text-15 font-semibold ${gone ? "text-ink-soft" : ""}`}>
                        {gone ? <s>{b.billNo}</s> : b.billNo} · {b.vendor}
                      </span>
                      <span className="text-13 text-ink-soft">
                        {stageTag(b.n)} · {dayWords(b.on)}
                        {b.poNo ? ` · ${b.poNo}` : ""}
                      </span>
                    </span>
                    {gone && <StatusChip tone="late">Deleted</StatusChip>}
                    <span className="grid text-right">
                      <span className="figure whitespace-nowrap text-15">{gone ? <s>{inr(b.amount)}</s> : inr(b.amount)}</span>
                      <span className="figure text-13 text-ink-soft">GST {inr(b.gst)}</span>
                    </span>
                    {admin && !gone && (
                      <TwoStepDelete
                        question={`Delete bill ${b.billNo}?`}
                        what={billWhat(b, p.name)}
                        target={{ kind: "bill", billId: b.id }}
                      />
                    )}
                  </div>
                  {gone && (
                    <StruckNote by={firm.person(gone.by)?.name ?? gone.by} at={formatStampShort(gone.at)} reason={gone.reason} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
