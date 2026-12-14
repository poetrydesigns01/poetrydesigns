/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import type { Tone } from "@/lib/portal";

// What recording an instalment does on site. Instalment n opens stage n: the stage unlocks by
// itself the moment the money is recorded in full (and the stage before it is complete), so
// finance never has to tell the site. These are the words Money in shows beside an instalment
// and in the form that records it.

type StageUnlock = {
  n: number;
  /** The stage's work: "First floor roof slab". */
  work: string;
  /** On the instalment's row: "Opens stage 5", "Opens stage 5 after stage 4", "Stage 5 open". */
  chip: string;
  tone: Tone;
  /** Recording the rest in full opens the stage at once. */
  opens: boolean;
  /** In the form, for the full amount: "Opens stage 5 for the site: First floor roof slab." */
  full: string;
  /** In the form, for less than the full amount. */
  part: string;
};

/** The stage before stage n, in words: "stage 4", or "the design" before stage 1. */
function before(n: number): string {
  return n > 1 ? `stage ${n - 1}` : "the design";
}

/** What instalment n of a project opens, or null when it opens nothing (sign-up, a stage already complete, no plan). */
export function stageUnlock(firm: Firm, projectId: ProjectId, n: number): StageUnlock | null {
  if (n < 1) return null;
  const stage = firm.stageOf(projectId, n);
  if (!stage || stage.state === "complete") return null;
  const base = { n, work: stage.work };
  if (stage.state === "open") {
    return { ...base, chip: `Stage ${n} open`, tone: "done", opens: false, full: `Stage ${n} is open for the site.`, part: "" };
  }
  const part = `Stage ${n} stays locked until the rest is in.`;
  // The sign-up advance holds stage 1 as well: this instalment alone does not open it.
  if (stage.lockedBy.signUp) {
    return { ...base, chip: `Opens stage ${n} after the sign-up`, tone: "locked", opens: false, full: `Stage ${n} then opens by itself once the sign-up is received.`, part };
  }
  if (stage.lockedBy.payment && !stage.lockedBy.stageBefore) {
    return { ...base, chip: `Opens stage ${n}`, tone: "progress", opens: true, full: `Opens stage ${n} for the site: ${stage.work}.`, part };
  }
  if (stage.lockedBy.payment) {
    return {
      ...base,
      chip: `Opens stage ${n} after ${before(n)}`,
      tone: "locked",
      opens: false,
      full: `Stage ${n} then opens by itself once ${before(n)} is complete.`,
      part,
    };
  }
  return {
    ...base,
    chip: `Stage ${n} waits on ${before(n)}`,
    tone: "locked",
    opens: false,
    full: `Paid. Stage ${n} opens by itself once ${before(n)} is complete.`,
    part: "",
  };
}
