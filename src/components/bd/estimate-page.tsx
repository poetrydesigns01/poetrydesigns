/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { Icon } from "@/components/admin/glass-kit";
import { useOnHidden } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { EstimateFigures, EstimateSheet } from "@/components/reports/estimate-sheet";
import { useFirm, useStoreReady } from "@/lib/demo-store";
import { estimate, estimateInputFor, type EstimateInput } from "@/lib/estimate";
import type { ProjectId } from "@/lib/firm-data";
import { formatDate, inr } from "@/lib/format";
import { postFirst } from "@/lib/posts";
import { useTabTitle } from "@/components/shared/tab-title";
import { MissingRecord } from "./bd-ui";
import { useActor } from "./prospect-bits";
import { draftName } from "./bd-words";

// One estimate on an A4 sheet that prints alone, with a side column from 1024 px: the
// figures (while the project's onboarding draft is not yet opened) and the grand total. The
// figures tried here are not saved; leaving the screen lets them go. A rate below the spec
// sheet is not issued until the Business Head approves that rate (Poetry, 3 Dec): until then
// the sheet does not print. Any project id opens; one with no estimate shows a "not found" card.

export function EstimatePage({ id }: { id: ProjectId }) {
  const firm = useFirm();
  const ready = useStoreReady();
  const given = estimateInputFor(id, firm);
  useTabTitle(given?.name, "Estimate");
  if (!ready) return null;
  if (!given)
    return <MissingRecord place="Estimate" words="No estimate at this address" back={{ label: "Onboarding", href: "/staff/bd/onboard" }} />;
  return <Estimate id={id} given={given} />;
}

function Estimate({ id, given }: { id: ProjectId; given: EstimateInput }) {
  const firm = useFirm();
  // Whoever signed in (an admin on a BD screen is not the Business Head), else the BD viewer.
  const me = useActor();
  // The onboarding draft the project opens from: its figures can be tried until it is opened.
  const draft = firm.draftOfProject(id) ?? firm.drafts.find((d) => d.id === id);
  const editable = !!draft && !draft.opened;
  const [tried, setTried] = useState<EstimateInput | null>(null);
  useOnHidden(() => setTried(null));

  const input = tried ?? given;
  const result = input ? estimate(input) : null;
  const name = input?.name ?? firm.project(id)?.name ?? "this project";

  // The draft's rate (tried or saved) against its sheet as it stands: the last request or
  // decision at this very rate on this spec decides, as on step 2. The Business Head may issue it.
  const specId = editable ? draft?.step2?.specId : undefined;
  // The sheet the draft's rate is held to: as it stood when the rate was set (a later rise does not hold it).
  const sheetRate = specId ? (draft?.rateApproval?.specId === specId ? draft.rateApproval.sheetRate : null) ?? firm.spec(specId).rate : null;
  const rate = input?.rate ?? 0;
  const last = draft?.rateApproval?.steps.findLast((s) => s.specId === specId && s.rate === rate);
  const held = sheetRate !== null && rate > 0 && rate < sheetRate && last?.kind !== "approved" && !firm.isBusinessHead(me);
  const head = postFirst(firm, "businessHead");
  const heldLine =
    last?.kind === "requested"
      ? `Held until ${head} approves the ${inr(rate)} rate.`
      : last?.kind === "declined"
        ? `Held: ${head} declined the ${inr(rate)} rate.`
        : `${inr(rate)} is under the ${inr(sheetRate ?? 0)} sheet. ${head} approves it first.`;

  return (
    <>
      <StaffBoard
        place="Estimate"
        headline={`${name} estimate`}
        state={result ? (held ? "Held for the rate" : `Valid until ${formatDate(result.validUntil)}`) : "No estimate yet"}
        primary={result && !held ? { label: "Download", onClick: () => window.print() } : undefined}
        chip={false}
        back={draft ? { label: draftName(draft), href: `/staff/bd/onboard/${draft.id}` } : undefined}
      />
      {input && result && (
        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
          <aside className="no-print grid gap-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1" aria-label="Figures and total">
            {editable && (
              <section className="glass p-4 sm:p-5" aria-labelledby="estimate-figures">
                <h2 id="estimate-figures" className="mb-3 text-17 font-semibold text-ink">
                  Figures
                </h2>
                <EstimateFigures input={input} onChange={setTried} />
                {held && (
                  <p role="status" className="glass-inner mt-3 flex items-start gap-2 px-3 py-2.5 text-15 text-ink">
                    <Icon name="lock" className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                    <span className="min-w-0">{heldLine}</span>
                  </p>
                )}
              </section>
            )}
            <section className="glass-dark grid gap-1 p-5" aria-labelledby="estimate-total">
              <h2 id="estimate-total" className="lettering text-lime/75">
                Grand total
              </h2>
              <p className="figure text-32">{inr(result.grandTotal)}</p>
              <p className="text-13 text-lime/75">
                With GST · <span className="figure">{inr(result.grand.amount)}</span> before GST
              </p>
            </section>
          </aside>
          {/* Held, the sheet stays on screen to work with but never prints. */}
          <div className={`min-w-0 lg:col-start-1 lg:row-start-1 ${held ? "no-print" : ""}`}>
            <EstimateSheet projectId={id} input={input} printButton={false} />
          </div>
        </div>
      )}
    </>
  );
}
