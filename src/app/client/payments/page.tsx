/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { NoHouse } from "@/components/client-home/no-house";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { usePause } from "@/components/register/recording-pause";
import { ChangePayments } from "@/components/payments/change-payments";
import { PaySummary } from "@/components/payments/pay-summary";
import { PricingCard } from "@/components/payments/pricing-card";
import { SplitCard } from "@/components/payments/split-card";
import { StageTable } from "@/components/payments/stage-table";
import "@/components/payments/payments.css";
import { hasPaymentSchedule } from "@/lib/clean-start";
import { useClientHouse, useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import { clientNext } from "@/lib/client-next";
import { inr } from "@/lib/format";
import { clientMoney } from "@/lib/money";

// Payments on the house she is looking at: the sign-up and instalments 1 to 10 on Poetry's
// workflow. Each instalment opens only once the one before it is received, and the stage it
// opens waits for it: demand letter raised, the client says "I have paid", finance confirms
// receipt. Until the house has a schedule the page says "Payment schedule coming". On a house
// brought in while being built, what was received before it joined says "Before the portal".
// Under the instalments, "Changes": each change on site she approved with a cost, paid apart by
// its own link. Its amount is in the total from her approval and in "paid" once confirmed.

export default function PaymentsPage() {
  const house = useClientHouse();
  if (!house.project) return <NoHouse title="Payments" />;
  return <Payments project={house.project} />;
}

function Payments({ project }: { project: ProjectView }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const scheduled = hasPaymentSchedule(project);
  const stages = scheduled ? firm.payments(project.id) : [];
  // Her total and what she has paid, from the one place her Home, Changes and Record read too.
  const money = clientMoney(firm, project.id);
  // What the Payments badge counts: revised pricing waiting for her shows here, at the top.
  const next = clientNext(firm, project.id);
  const [spoken, setSpoken] = useState("");

  return (
    <div className={CLIENT_PAGE}>
      <PageHead title="Payments" />

      <PricingCard items={next.items} />
      <PaySummary stages={stages} summary={money?.paid} changes={money?.changes} />
      <SplitCard projectId={project.id} />
      {stages.length > 0 && (
        <StageTable
          stages={stages}
          portalFrom={project.portalFrom}
          onMarkPaid={(stage, ref) => {
            // The house is taken as she presses: a house switch inside the pause leaves it here.
            const house = project.id;
            pause.start({
              what: `${stage.instalmentLabel} marked paid, ${inr(stage.outstanding)}`,
              commit: () => {
                demo.markPaymentMade(house, stage.n, ref);
                setSpoken(`${stage.instalmentLabel} marked paid, ${inr(stage.outstanding)}.`);
              },
            });
          }}
          onRequestLetter={(stage) => {
            const house = project.id;
            pause.start({
              verb: "Sending",
              what: `Request for a demand letter, ${stage.instalmentLabel}`,
              commit: () => {
                demo.requestDemandLetter(house, stage.n);
                setSpoken(`Demand letter requested for ${stage.instalmentLabel}.`);
              },
            });
          }}
        />
      )}
      <ChangePayments changes={money?.changes ?? []} />
      <p className="sr-only" role="status">
        {spoken}
      </p>
    </div>
  );
}
