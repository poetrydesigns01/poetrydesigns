/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm, PoView, RequestView } from "./firm";
import type { PersonId, ProjectId } from "./firm-data";
import type { PaymentStageView, WorkOrderView } from "./portal";
import { financeSide } from "./posts";
import { todayBoard, type TodayBoard, type TodayScope } from "./today-count";

// Finance Today split by person (step 1, D6). The procurement lead and procurement staff see
// requests, crews to book and late deliveries; the accountant sees what clients say they have
// paid, letters to raise, letters overdue and bills to enter. Every list is over the projects the person holds
// (the procurement lead and the accountant hold every opened project; procurement staff only
// those handed to them), within the project scope. The "Waiting on you" rows and their count
// are today-count's: these lists are the panels under them and carry no count of their own.

export type ProcurementQueues = {
  side: "procurement";
  board: TodayBoard;
  /** Open requests (New, Seen, PO in part), the longest waiting first. */
  requests: RequestView[];
  /** Crews asked for and not yet booked. */
  crews: WorkOrderView[];
  /** Requests past their needed-by date and not delivered, the latest first. */
  late: RequestView[];
};

export type AccountsQueues = {
  side: "accounts";
  board: TodayBoard;
  /** The client says she has paid: confirm once it shows in the bank. */
  toConfirm: PaymentStageView[];
  /** The work is done (or part of a sign-up is in) and no letter is out: raise the demand letter. Each is a "Raise the letter" row on the board. */
  toRaise: PaymentStageView[];
  /** POs whose bill is to be entered (the accountant's own Today rows). */
  bills: PoView[];
};

type FinanceQueues = ProcurementQueues | AccountsQueues | null;

/** What a finance person's Today shows under "Waiting on you". Null for anyone outside finance. */
export function financeQueues(firm: Firm, person: PersonId, scope: TodayScope): FinanceQueues {
  const me = firm.person(person);
  const side = financeSide(me);
  if (!side) return null;
  const board = todayBoard(firm, "finance", person, scope);
  const held = new Set<ProjectId>(firm.assignedProjects("finance", person).map((p) => p.id));
  const mine = <T extends { projectId: ProjectId }>(list: T[]) => list.filter((x) => held.has(x.projectId) && (scope === "all" || x.projectId === scope));
  if (side === "accounts") {
    const stages = mine(firm.paymentStages);
    const billIds = new Set(board.items.filter((x) => x.id.startsWith("bill:")).map((x) => x.id.slice("bill:".length)));
    return {
      side,
      board,
      toConfirm: stages.filter((s) => s.state === "client-paid"),
      toRaise: stages.filter((s) => s.canRaiseLetter),
      bills: firm.pos.filter((po) => billIds.has(po.no)),
    };
  }
  const open = mine(firm.requests)
    .filter((r) => !r.queued && (r.status === "New" || r.status === "Seen" || r.status === "PO in part"))
    .sort((a, b) => b.days - a.days);
  const late = mine(firm.requests)
    .filter((r) => !r.queued && r.late && r.status !== "Delivered")
    .sort((a, b) => b.days - a.days);
  return { side, board, requests: open, crews: mine(firm.workOrders).filter((w) => w.status === "requested"), late };
}
