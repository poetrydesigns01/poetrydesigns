/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { PaymentStageView } from "@/lib/portal";
import { mondayOf } from "@/lib/workflow-plan";
import { today } from "@/lib/clock";

// Accounts works to the instalment weeks of each project's plan. These helpers only say
// whether an instalment is still to come and whether it is overdue against this week; the due
// dates themselves come from the plan (PaymentStageView.expectedDueDate). The weeks ahead are
// one line on Money in (lib/money.ts moneyAhead).

/** Monday of the demo's week. */
/** Monday of the tab's week. */
const thisMonday = () => mondayOf(today());

/** Not received in full yet. */
export function unpaid(stages: PaymentStageView[]): PaymentStageView[] {
  return stages.filter((s) => s.state !== "paid");
}

/** Overdue: a letter past its due date, or a due week gone with no letter raised. */
export function isOverdue(s: PaymentStageView): boolean {
  if (s.state === "due") return s.overdueDays > 0;
  if (s.state === "work-done") return s.expectedDueDate < thisMonday();
  return false;
}
