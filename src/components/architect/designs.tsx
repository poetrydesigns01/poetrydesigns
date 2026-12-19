/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { REGISTER_PLAN_TASKS } from "@/lib/drawing-schedule";
import type { DesignItemView, Tone } from "@/lib/portal";
import type { PlanTaskView, PlanView } from "@/lib/workflow-plan";
import { day } from "./glass-ui";
import { inWeek, lateWords } from "./plan-bits";

// The design track's words, for the architect's Today ("This week"). Poetry, 19 Dec: the design
// drawing shelf is gone; a client design sheet is uploaded in the Design group of its project's
// Drawings tab (components/project/design-upload.tsx), so this keeps only what Today reads.

/** The design and approval tasks of the workbook, less the drawing tasks the register stands for. */
export function isDesignTrack(t: Pick<PlanTaskView, "track" | "templateId">): boolean {
  return (t.track === "design" || t.track === "approval") && !REGISTER_PLAN_TASKS.has(t.templateId);
}

/** A client design item's state as one chip, with the plan's timing when nothing is uploaded. */
export function itemChip(item: DesignItemView, plan: PlanView, t: PlanTaskView | undefined): { tone: Tone; words: string } {
  if (item.status === "approved") return { tone: "done", words: item.decidedAt ? `Approved ${day(item.decidedAt)}` : "Approved" };
  if (item.status === "waiting") return { tone: "waiting", words: "With client" };
  if (item.status === "modify") return { tone: "progress", words: "Modify asked" };
  if (t?.late) return { tone: "late", words: lateWords(t.daysLate) };
  if (t && inWeek(plan, t)) return { tone: "waiting", words: "Upload this week" };
  return { tone: "locked", words: "To upload" };
}
