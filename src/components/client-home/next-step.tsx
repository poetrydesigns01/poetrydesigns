/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import Link from "next/link";
import { formatDate, formatShortDate, inr } from "@/lib/format";
import type { DesignStage } from "@/lib/portal-data";
import type { DesignStageView, PaymentStageView, TimelineView } from "@/lib/portal";
import { PRICE_WORDS } from "@/lib/words";
import { ArrowIcon } from "./icons";

// While her house is in design, the one thing Poetry does next for her, in plain words: the
// sign-up advance while it is not in, else the first design not yet approved (being drawn,
// ready for her, or being revised), else construction and when it is planned from. The
// welcome screen and the design-phase home both read it.

export type NextStep = {
  title: string;
  line: string;
  /** "Expected by 21 Dec". */
  when?: string;
  link?: { href: string; label: string };
};

const NOUN: Record<DesignStage, { noun: string; made: string }> = {
  "floor-plan": { noun: "Your floor plan is", made: "being drawn" },
  elevation: { noun: "Your 3D elevation is", made: "being drawn" },
  approvals: { noun: "Your design and cost approval is", made: "being prepared" },
  estimate: { noun: "Your revised pricing is", made: "being prepared" },
  selections: { noun: "Your selections are", made: "being prepared" },
};

export function nextStepOf({
  payments,
  designStages,
  timeline,
  headName,
  scheduled,
}: {
  payments: PaymentStageView[];
  designStages: DesignStageView[];
  timeline: TimelineView | null;
  /** The Project Head's first name, or "" when none is named yet. */
  headName: string;
  /** The house has a payment schedule (hasPaymentSchedule). */
  scheduled: boolean;
}): NextStep {
  const signUp = payments.find((s) => s.n === 0);
  if (scheduled && signUp && signUp.state !== "paid") {
    // The same figures as Home and Payments: what came in at booking and what is left, or the
    // whole sign-up while nothing is in. Then where it truly stands: she has said it is paid, a
    // letter is out, or the office is still to send one.
    const amount = signUp.partWords || `${inr(signUp.total)} ${PRICE_WORDS.withGst}`;
    const stands =
      signUp.state === "client-paid"
        ? "You marked it paid. Poetry's office is checking it."
        : signUp.state === "due" && signUp.hasLetter
          ? "The demand letter is out."
          : "Poetry's office will send the demand letter.";
    // What it holds: the design at first; once every design is approved, the building.
    const designed = designStages.length > 0 && designStages.every((s) => s.status === "approved" || s.stage === "selections");
    const holds = designed ? "Building starts once it is in." : "Design work starts once it is in.";
    return {
      title: "Sign-up advance",
      line: `${amount}. ${stands} ${holds}`,
      link: { href: "/client/payments", label: "Payments" },
    };
  }

  const stage = designStages.find((s) => s.status !== "approved" && s.stage !== "selections");
  if (stage) {
    const words = NOUN[stage.stage];
    const waiting = stage.items.find((i) => i.status === "waiting");
    if (waiting && !stage.locked) {
      return {
        title: `${stage.label}, ${waiting.title.toLowerCase()} is ready`,
        line: "Open it in Designs to approve it or ask for changes.",
        link: { href: "/client/designs", label: "Review" },
      };
    }
    const revising = stage.items.find((i) => i.status === "modify");
    if (revising) {
      return {
        title: `${stage.label}, ${revising.title.toLowerCase()} is being revised`,
        line: "You asked for changes. The new version comes here.",
        link: { href: "/client/designs", label: "Designs" },
      };
    }
    const coming = stage.items.find((i) => i.status === "not-uploaded");
    return {
      title: `${words.noun} ${words.made}`,
      line: `${headName ? `${headName}, your Project Head,` : "Your Project Head"} sends ${
        coming ? coming.title.toLowerCase() : "it"
      } here for you to approve.`,
      when: coming?.neededBy ? `Expected by ${formatShortDate(coming.neededBy)}` : undefined,
      link: { href: "/client/designs", label: "Designs" },
    };
  }

  if (timeline?.constructionStart) {
    return {
      title: "Construction comes next",
      line: `Your designs are approved. Building is planned from ${formatDate(timeline.constructionStart)}.`,
      link: { href: "/client/timeline", label: "Timeline" },
    };
  }
  return { title: "Your team is getting started", line: "Each step shows here as it comes." };
}

/** Once building: the stage in hand, or what it waits for (the welcome screen of a house brought in while being built). */
export function buildingStepOf(progress: { milestone: number | null; label: string; stageName: string; held: boolean; heldBy: number | null }): NextStep {
  if (progress.held && progress.heldBy) {
    return {
      title: `${progress.label} waits for instalment ${progress.heldBy}`,
      line: "It starts once the instalment is received.",
      link: { href: "/client/payments", label: "Payments" },
    };
  }
  if (progress.milestone) {
    return {
      title: `${progress.label}, ${progress.stageName.toLowerCase()}, is under way`,
      line: "Each Saturday the site posts photos and how far it has got.",
      link: { href: "/client/timeline", label: "Timeline" },
    };
  }
  return { title: progress.stageName || progress.label, line: "Each step shows here as it comes." };
}

/** The design-phase home's card: what comes next, when, and one link to it. */
export function NextStepCard({ step }: { step: NextStep }) {
  return (
    <section className="glass grid content-start gap-3 p-5 sm:p-6" aria-labelledby="next-step-title">
      <p className="lettering text-ink-soft">What comes next</p>
      <div className="grid gap-1">
        <h2 id="next-step-title" className="display text-22 text-ink">
          {step.title}
        </h2>
        <p className="text-17 text-ink">{step.line}</p>
        {step.when && <p className="figure text-15 text-ink-soft">{step.when}</p>}
      </div>
      {step.link && (
        <Link href={step.link.href} className="btn btn-glass mt-auto gap-2 self-start">
          {step.link.label}
          <ArrowIcon />
        </Link>
      )}
    </section>
  );
}
