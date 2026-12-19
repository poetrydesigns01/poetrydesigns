/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { Count, GlassTable, Panel } from "@/components/admin/glass-kit";
import { useScope } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { AttentionList } from "@/components/shared/attention-list";
import { EmptyCard } from "@/components/shared/empty-card";
import { taskActionFor } from "@/components/shared/task-action";
import { requestTitle } from "@/components/site/site-kit";
import { sessionPersonOf, useDemo, useFirm, useViewer } from "@/lib/demo-store";
import type { AttentionItem } from "@/lib/desk";
import { emptyProjects } from "@/lib/empty-words";
import type { Firm, RequestView } from "@/lib/firm";
import { financeQueues, type AccountsQueues, type ProcurementQueues } from "@/lib/finance-today";
import type { PersonId } from "@/lib/firm-data";
import { formatShortDate } from "@/lib/format";
import { moneyRowHref, stageRequestHref } from "@/lib/staff-routes";
import { LIST_WORDS } from "@/lib/words";
import { WorkOrders } from "./work-orders";

// Procurement and accounts, Today: one screen per side of the work (step 1, D6). The
// procurement lead and procurement staff see the requests waiting on them, crews to book and
// deliveries running late; the accountant sees what clients say they have paid, the letters to
// raise, the letters overdue, the bills to enter and anything else on her list. Each list covers
// only the projects the person holds. The headline counts the "Waiting on you" rows and nothing
// else, so it agrees with the rail's Today badge; the panels under it carry no count of their
// own. A letter to raise and an overdue letter are rows of that list (14 Dec): money that waits
// on the office is never under "All clear".
//
// Poetry, 19 Dec: requests and money are worked inside each project, by stage, so every row opens
// the stage's Requests or Money tab. Procurement's list reads Escalated first, then Green signal
// to give, To accept (checked by the house's Project Manager, not yet seen), To order, then the
// crews to book and the late deliveries.

/** Whether the person signed in is someone else viewing this person's screen (the admin). */
function useViewingOther(viewer: PersonId): boolean {
  const me = sessionPersonOf(useDemo().session);
  return !!me && me !== viewer;
}

export function FinanceToday() {
  const firm = useFirm();
  const me = useViewer("finance");
  const scope = useScope("finance");
  const found = financeQueues(firm, me.id, scope);
  const held = firm.assignedProjects("finance", me.id).length > 0;
  const viewing = useViewingOther(me.id);

  if (!found) return <StaffBoard place="Today" headline={viewing ? `All clear for ${me.first}` : `All clear, ${me.first}`} />;

  // The admin on this screen reads whose list it is: "2 waiting on Prakash", not "on you".
  const queues =
    viewing
      ? { ...found, board: { ...found.board, headline: found.board.count > 0 ? `${found.board.count} waiting on ${me.first}` : `All clear for ${me.first}` } }
      : found;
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
  const statusOf = (item: AttentionItem) => firm.requests.find((r) => `mr:${r.no}` === item.id)?.status;
  const groups: Group[] = [
    { title: "Escalated", test: (x) => x.id.startsWith("mr-esc:") },
    { title: "Green signal to give", test: (x) => x.id.startsWith("green:") },
    { title: "To accept", test: (x) => x.id.startsWith("mr:") && statusOf(x) === "New" },
    { title: "To order", test: (x) => x.id.startsWith("mr:") && statusOf(x) !== "New" },
  ];

  return (
    <>
      <StaffBoard
        place="Today"
        headline={board.headline}
        state={board.state || undefined}
        primary={oldest ? { label: `Open ${oldest.no}`, href: stageRequestHref(oldest) } : undefined}
      />
      <div className="mt-6 grid gap-5">
        <GroupedWaiting items={board.items} urgent={board.urgent} firm={firm} person={person} groups={groups} />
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
                <Link href={stageRequestHref(r)} className="link -my-3 flex min-h-11 min-w-0 items-center">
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
type Group = { title: string; test: (item: AttentionItem) => boolean };
const GROUPS: Group[] = [
  { title: "Client says paid", test: (x) => x.id.startsWith("confirm:") },
  { title: "Letters to raise", test: (x) => x.id.startsWith("raise:") },
  { title: "Overdue", test: (x) => x.id.startsWith("overdue:") },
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
            ? { label: "Confirm payment", href: moneyRowHref(toConfirm[0].projectId, toConfirm[0].n) }
            : toRaise.length > 0
              ? { label: "Raise letter", href: moneyRowHref(toRaise[0].projectId, toRaise[0].n) }
              : undefined
        }
      />
      <div className="mt-6 grid gap-5">
        <GroupedWaiting items={board.items} urgent={board.urgent} firm={firm} person={person} />
      </div>
    </>
  );
}

/**
 * "Waiting on you" in the accountant's queues: what clients say they have paid, letters to raise,
 * letters overdue, the bills to enter, then anything else. One heading and one count over all of them, the same rows as the
 * headline; each group is a part of that list, never counted twice.
 */
function GroupedWaiting({ items, urgent, firm, person, groups: given = GROUPS }: { items: AttentionItem[]; urgent: number; firm: Firm; person: PersonId; groups?: Group[] }) {
  const id = useId();
  const groups = given.map((g) => ({ title: g.title, rows: items.filter(g.test) }));
  const rest = items.filter((x) => !given.some((g) => g.test(x)));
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
