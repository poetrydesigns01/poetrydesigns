/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { BEFORE_PORTAL_WORDS } from "@/lib/clean-start";
import type { ProjectView } from "@/lib/firm";
import { formatDate, inr } from "@/lib/format";
import type { PaymentStageView } from "@/lib/portal";
import { PRICE_WORDS } from "@/lib/words";
import { ArrowIcon } from "./icons";
import type { NextStep } from "./next-step";

// A new client's first arrival: her house by name, who looks after her, what comes next and
// where the money stands, then one button into her home (into her getting-started list while
// it has a task left). It shows once per person in this
// tab (demo.taught "welcome:<id>"). A house brought in while being built says that the work
// before today shows as "Before the portal".

type TeamLine = { role: string; name: string; phone: string };

export function Welcome({
  first,
  project,
  team,
  step,
  payments,
  scheduled,
  cta = "Open my home",
  onOpen,
}: {
  first: string;
  project: ProjectView;
  team: TeamLine[];
  step: NextStep;
  payments: PaymentStageView[];
  scheduled: boolean;
  /** The button's words: "Get started" while her getting-started list has a task left. */
  cta?: string;
  onOpen: () => void;
}) {
  const next = payments.find((s) => s.state !== "paid");
  const money = !scheduled
    ? "Payment schedule coming. Your team sends it with the demand letter for each payment."
    : next
      ? // Part of it in already (a booking token): the same "received, left" words as Home and Payments.
        `Next: ${next.instalmentLabel}, ${next.partWords || `${inr(next.total)} ${PRICE_WORDS.withGst}`}, ${next.dueWeekLabel.charAt(0).toLowerCase()}${next.dueWeekLabel.slice(1)}. You pay against a demand letter.`
      : "Every payment is in.";

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-4 px-4 py-6 sm:px-6 lg:gap-5 lg:py-10">
      <section className="glass-dark grid gap-3 p-6 sm:p-8" aria-labelledby="welcome-title">
        <p className="lettering text-lime/75">Welcome</p>
        <h1 id="welcome-title" className="display text-32">
          {first ? `Welcome, ${first}` : "Welcome"}
        </h1>
        <p className="max-w-[52ch] text-17 text-lime/85">
          {project.name} is on Poetry Designs&apos; portal. Your drawings to approve, your payments, the photos from site
          and your team are all here.
        </p>
        {project.portalFrom && (
          <p className="max-w-[52ch] text-15 text-lime/75">
            Work and payments before {formatDate(project.portalFrom)} show as &ldquo;{BEFORE_PORTAL_WORDS}&rdquo;.
          </p>
        )}
      </section>

      <ol className="grid gap-3 md:grid-cols-3" aria-label="Your home on the portal">
        <li className="glass grid content-start gap-2 p-5">
          <h2 className="lettering text-ink-soft">Your team</h2>
          {team.length === 0 ? (
            <p className="text-15 text-ink">Poetry&apos;s office names your team soon.</p>
          ) : (
            <ul className="grid gap-2">
              {team.map((t) => (
                <li key={`${t.role}-${t.name}`} className="grid">
                  <span className="text-15 font-semibold text-ink">{t.name}</span>
                  <span className="text-13 text-ink-soft">
                    {t.role}
                    {t.phone ? (
                      <>
                        {" · "}
                        <a href={`tel:${t.phone.replace(/\s/g, "")}`} className="link inline-flex min-h-11 items-center whitespace-nowrap">
                          {t.phone}
                        </a>
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </li>
        <li className="glass grid content-start gap-2 p-5">
          <h2 className="lettering text-ink-soft">What comes next</h2>
          <p className="text-17 font-semibold text-ink">{step.title}</p>
          <p className="text-15 text-ink">{step.line}</p>
          {step.when && <p className="figure text-13 text-ink-soft">{step.when}</p>}
        </li>
        <li className="glass grid content-start gap-2 p-5">
          <h2 className="lettering text-ink-soft">Payments</h2>
          <p className="text-15 text-ink">{money}</p>
        </li>
      </ol>

      <div>
        <button type="button" className="btn btn-primary gap-2" onClick={onOpen}>
          {cta}
          <ArrowIcon />
        </button>
      </div>
    </div>
  );
}
