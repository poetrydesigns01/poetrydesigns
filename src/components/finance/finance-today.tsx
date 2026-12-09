/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { Count, GlassTable, Icon, Panel } from "@/components/admin/glass-kit";
import { WaitingPanel } from "@/components/admin/today-desk";
import { useScope } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { AttentionList } from "@/components/shared/attention-list";
import { EmptyCard } from "@/components/shared/empty-card";
import { taskActionFor } from "@/components/shared/task-action";
import { requestTitle } from "@/components/site/site-kit";
import { useFirm, useViewer } from "@/lib/demo-store";
import type { AttentionItem } from "@/lib/desk";
import { emptyProjects } from "@/lib/empty-words";
import type { Firm, RequestView } from "@/lib/firm";
import { financeQueues, type AccountsQueues, type ProcurementQueues } from "@/lib/finance-today";
import type { PersonId } from "@/lib/firm-data";
import { formatShortDate, inr } from "@/lib/format";
import type { PaymentStageView } from "@/lib/portal";
import { instalmentTitle, LIST_WORDS, PRICE_WORDS } from "@/lib/words";
import { WorkOrders } from "./work-orders";

// Procurement and accounts, Today: one screen per side of the work (step 1, D6). The
// procurement lead and procurement staff see the requests waiting on them, crews to book and
// deliveries running late; the accountant sees what clients say they have paid, the bills to
// enter and anything else on her list, then letters to raise. Each list covers only the
// projects the person holds. The headline counts the "Waiting on you" rows and nothing else,
// so it agrees with the rail's Today badge; the panels under it carry no count of their own.

export function FinanceToday() {
  const firm = useFirm();
  const me = useViewer("finance");
  const scope = useScope("finance");
  const queues = financeQueues(firm, me.id, scope);
  const held = firm.assignedProjects("finance", me.id).length > 0;

  if (!queues) return <StaffBoard place="Today" headline={`All clear, ${me.first}`} />;

  const { board } = queues;
  if (!held) {
    return (
      <>
        <StaffBoard place="Today" headline={board.headline} />
        <EmptyCard className="mt-6" {...emptyProjects(firm, "finance", me.id)} />
      </>
    );
  }

  return queues.side === "procurement" ? (
    <ProcurementToday queues={queues} person={me.id} />
  ) : (
    <AccountsToday queues={queues} person={me.id} />
  );
}

// ---- Procurement ----

function ProcurementToday({ queues, person }: { queues: ProcurementQueues; person: PersonId }) {
  const firm = useFirm();
  const { board, requests, crews } = queues;
  // Ordered but not yet on site past the date it was needed: requests still waiting on a PO are
  // already rows in "Waiting on you".
  const waitingIds = new Set(board.items.map((x) => x.id));
  const late = queues.late.filter((r) => !waitingIds.has(`mr:${r.no}`));
  const oldest = requests.find((r) => r.status === "New") ?? requests[0];
  const crewIds = new Set(crews.map((w) => w.id));

  return (
    <>
      <StaffBoard
        place="Today"
        headline={board.headline}
        state={board.state || undefined}
        primary={oldest ? { label: `Open ${oldest.no}`, href: `/staff/finance/requests/${oldest.no}` } : undefined}
      />
      <div className="mt-6 grid gap-5">
        <WaitingPanel items={board.items} action={(item) => taskActionFor(firm, item.id, person)} />
        {crews.length > 0 && (
          <WorkOrders scope="all" person={person} title="Crews to book" only={(w) => crewIds.has(w.id)} quiet />
        )}
        {late.length > 0 && <LateDeliveries rows={late} />}
      </div>
    </>
  );
}

/** Ordered, past the date the site needed it, not yet delivered. */
function LateDeliveries({ rows }: { rows: RequestView[] }) {
  const firm = useFirm();
  return (
    <Panel title="Late deliveries">
      <GlassTable<RequestView>
        caption="Late deliveries"
        rows={rows}
        rowKey={(r) => r.no}
        wide="md"
        chip={() => <StatusChip tone="late">Late</StatusChip>}
        columns={[
          {
            label: "Request",
            cell: (r) => (
              <span className="grid min-w-0">
                <Link href={`/staff/finance/requests/${r.no}`} className="link -my-3 flex min-h-11 min-w-0 items-center">
                  <span className="truncate">{requestTitle(r, firm)}</span>
                </Link>
                <span className="truncate text-13 font-normal text-ink-soft">
                  {r.no} · {r.projectName}
                </span>
              </span>
            ),
          },
          {
            label: "Needed by",
            width: "w-36",
            cell: (r) => <span className="late-text whitespace-nowrap font-normal">{formatShortDate(r.neededBy)}</span>,
          },
          { label: "Status", width: "w-32", phone: false, cell: () => <StatusChip tone="late">Late</StatusChip> },
        ]}
      />
    </Panel>
  );
}

// ---- Accounts ----

/** The accountant's "Waiting on you" rows, by the queue each belongs to. */
const GROUPS: { title: string; test: (item: AttentionItem) => boolean }[] = [
  { title: "Client says paid", test: (x) => x.id.startsWith("confirm:") },
  { title: "Bills to enter", test: (x) => x.id.startsWith("bill:") },
];

function AccountsToday({ queues, person }: { queues: AccountsQueues; person: PersonId }) {
  const firm = useFirm();
  const { board, toConfirm, toRaise } = queues;
  return (
    <>
      <StaffBoard
        place="Today"
        headline={board.headline}
        state={board.state || undefined}
        primary={
          toConfirm.length > 0
            ? { label: "Confirm payments", href: "/staff/finance/money" }
            : toRaise.length > 0
              ? { label: "Raise letters", href: "/staff/finance/money" }
              : undefined
        }
      />
      <div className="mt-6 grid gap-5">
        <GroupedWaiting items={board.items} urgent={board.urgent} firm={firm} person={person} />
        {toRaise.length > 0 && <LettersToRaise rows={toRaise} />}
      </div>
    </>
  );
}

/**
 * "Waiting on you" in the accountant's queues: what clients say they have paid, the bills to
 * enter, then anything else. One heading and one count over all of them, the same rows as the
 * headline; each group is a part of that list, never counted twice.
 */
function GroupedWaiting({ items, urgent, firm, person }: { items: AttentionItem[]; urgent: number; firm: Firm; person: PersonId }) {
  const id = useId();
  const groups = GROUPS.map((g) => ({ title: g.title, rows: items.filter(g.test) }));
  const rest = items.filter((x) => !GROUPS.some((g) => g.test(x)));
  const shown = [...groups, { title: "Also waiting", rows: rest }].filter((g) => g.rows.length > 0);
  const action = (item: AttentionItem) => taskActionFor(firm, item.id, person);
  return (
    <section aria-labelledby={id} className="grid content-start gap-2">
      <header className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 id={id} className="flex items-center gap-2 text-17 font-semibold text-ink">
          {LIST_WORDS.staff}
          <Count n={items.length} tone={urgent > 0 ? "late" : items.length > 0 ? "waiting" : "done"} />
        </h2>
        {urgent > 0 && <span className="glass-chip chip-late">{urgent} urgent</span>}
      </header>
      {shown.length === 0 ? (
        <AttentionList items={[]} label={LIST_WORDS.staff} />
      ) : (
        shown.map((g) => (
          <div key={g.title} className="grid gap-1.5">
            <h3 className="px-1 pt-1 text-15 font-semibold text-ink-soft">{g.title}</h3>
            <AttentionList items={g.rows} label={g.title} action={action} />
          </div>
        ))
      )}
    </section>
  );
}

/** Instalments whose work is done: the demand letter goes out from Money in. Not counted as waiting. */
function LettersToRaise({ rows }: { rows: PaymentStageView[] }) {
  const firm = useFirm();
  return (
    <Panel
      title="Letters to raise"
      aside={
        <Link href="/staff/finance/money" className="link inline-flex min-h-11 items-center gap-1 text-15">
          Money in <Icon name="arrow" />
        </Link>
      }
    >
      <GlassTable<PaymentStageView>
        caption="Letters to raise"
        rows={rows}
        rowKey={(s) => `${s.projectId}:${s.n}`}
        wide="md"
        chip={(s) => (
          <span className="grid justify-items-end">
            <span className="figure text-15">{inr(s.outstanding)}</span>
            <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
          </span>
        )}
        columns={[
          {
            label: "Instalment",
            cell: (s) => (
              <span className="grid min-w-0">
                <span>{firm.project(s.projectId)?.name ?? s.projectId}</span>
                <span className="text-13 font-normal text-ink-soft">
                  {instalmentTitle(s.n)} · {s.dueWeekLabel.charAt(0).toLowerCase()}
                  {s.dueWeekLabel.slice(1)}
                </span>
              </span>
            ),
          },
          {
            label: `Amount, ${PRICE_WORDS.withGst}`,
            align: "right",
            width: "w-40",
            phone: false,
            cell: (s) => <span className="figure whitespace-nowrap">{inr(s.outstanding)}</span>,
          },
        ]}
      />
    </Panel>
  );
}
