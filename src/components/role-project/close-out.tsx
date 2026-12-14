/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { Icon, PanelHead } from "@/components/site/site-kit";
import { capToToday, today } from "@/lib/clock";
import { CLOSE_OUT_ANCHOR, CLOSE_OUT_PROBLEM_WORDS, type CloseOutProblem, type CloseOutStepView } from "@/lib/close-out";
import { useDemo, useFirm, useSeesMoney } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import "@/components/site/site.css";
import "./role-project.css";

// Close-out, under the ten stages once all of them are complete: the final inspection, then the
// handover. Everyone on the house reads where it stands; the house's Project Manager (and the
// admin) records each with one button. The handover waits for the office: a site person reads
// "Waiting for the office" and never which payment; people who see money read which one.
// Nothing shows while the house is still being built, nor on a house that was finished before
// the portal.

export function CloseOutCard({ projectId, me, className = "" }: { projectId: ProjectId; me: PersonId; className?: string }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const seesMoney = useSeesMoney();
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const [day, setDay] = useState("");
  const [file, setFile] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [refused, setRefused] = useState<CloseOutProblem | null>(null);

  // The confirm replaces the button that asked for it: keep the keyboard on it.
  useEffect(() => {
    if (confirming) yes.current?.focus();
  }, [confirming]);

  const view = firm.closeOut(projectId);
  if (!view || view.state === "not-yet") return null;
  if (view.state === "handed-over" && !view.handover?.recorded) return null;

  const may = demo.mayCloseOut(projectId, me);
  const busy = pause.pending !== null;
  const on = day || today();
  const waitsOnOffice = view.state === "to-hand-over" && !view.officeClear;
  const problemWords = (problem: CloseOutProblem) => (problem === "office" && seesMoney && view.officeWords ? view.officeWords : CLOSE_OUT_PROBLEM_WORDS[problem]);

  const inspect = (origin: HTMLElement) => {
    if (busy) return;
    setRefused(null);
    const input = { on, certificate: file || undefined };
    const { recordFinalInspection } = demo;
    pause.start({
      what: `The final inspection of ${view.projectName}`,
      origin,
      commit: () => {
        const result = recordFinalInspection(projectId, input, me);
        if (!result.ok) return setRefused(result.reason);
        setDay("");
        setFile("");
      },
    });
  };

  const handOver = (origin: HTMLElement) => {
    if (busy) return;
    const input = { on };
    const { handOver: record } = demo;
    pause.start({
      what: `${view.projectName}, handed over`,
      origin,
      commit: () => {
        const result = record(projectId, input, me);
        setConfirming(false);
        if (!result.ok) return setRefused(result.reason);
        setDay("");
      },
    });
  };

  const line = (step: CloseOutStepView): string => {
    if (step.state !== "current") return step.words;
    if (step.key === "handover" && waitsOnOffice) return seesMoney && view.officeWords ? view.officeWords : "Waiting for the office";
    if (!may) return step.words;
    return step.key === "inspection" ? "All ten stages are complete" : "Ready to hand over";
  };

  const dateField = (label: string, min: string | null) => (
    <label className="grid gap-1">
      <span className="text-15 text-ink-soft">{label}</span>
      <input
        type="date"
        className={field}
        value={on}
        min={min ?? undefined}
        max={today()}
        onChange={(event) => {
          setDay(capToToday(event.target.value));
          setRefused(null);
        }}
      />
    </label>
  );

  const refusedLine = refused && (
    <p className="late-text text-15" role="alert">
      {problemWords(refused)}
    </p>
  );

  return (
    <section id={CLOSE_OUT_ANCHOR} className={`glass grid scroll-mt-28 content-start gap-2 p-2 sm:p-3 ${className}`} aria-labelledby={id}>
      <PanelHead id={id} title="Close-out" icon="flag" />
      <ol className="grid gap-1.5">
        {view.steps.map((step) => {
          const acting = may && step.state === "current";
          return (
            <li key={step.key} className="glass-row grid gap-3 px-3 py-3">
              <div className="flex items-center gap-3">
                <span className="role-dot" data-tone={step.state === "done" ? "done" : step.state === "current" ? "waiting" : "locked"}>
                  <Icon name={step.state === "done" ? "check" : step.state === "current" ? "flag" : "lock"} className="size-4" />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-15 font-semibold text-ink">{step.title}</span>
                  <span className="text-13 text-ink-soft">{line(step)}</span>
                  {step.key === "inspection" && view.inspection?.certificate && <span className="truncate text-13 text-ink-soft">{view.inspection.certificate}</span>}
                </span>
              </div>

              {acting && step.key === "inspection" && (
                <div className="grid gap-3">
                  {dateField("Inspection date", view.inspectionFrom)}
                  <div className="grid gap-1.5">
                    <span className="text-15 text-ink-soft">Completion certificate (NOC), if received</span>
                    <input
                      ref={picker}
                      type="file"
                      accept=".pdf,image/*"
                      className="sr-only"
                      tabIndex={-1}
                      aria-hidden
                      onChange={(event) => {
                        const picked = event.currentTarget.files?.[0];
                        if (picked) setFile(picked.name);
                        setRefused(null);
                        event.currentTarget.value = "";
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => picker.current?.click()}>
                        {file ? "Change file" : "Choose file"}
                      </button>
                      <span className="min-w-0 truncate text-15 text-ink">{file || <span className="text-ink-soft">No file chosen</span>}</span>
                    </div>
                  </div>
                  {refusedLine}
                  <button type="button" className="btn btn-primary w-full gap-2" aria-disabled={busy ? true : undefined} onClick={(event) => inspect(event.currentTarget)}>
                    <Icon name="check" />
                    Final inspection done
                  </button>
                </div>
              )}

              {acting && step.key === "handover" && !waitsOnOffice && (
                <div className="grid gap-3">
                  {dateField("Handover date", view.handoverFrom)}
                  {refusedLine}
                  {confirming ? (
                    <div className="glass-inner grid gap-3 p-3" role="group" aria-label="Confirm">
                      <p className="text-15 font-semibold text-ink">Hand over {view.projectName}?</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          className="btn btn-glass btn-sm"
                          onClick={() => {
                            if (busy) pause.cancel();
                            setConfirming(false);
                          }}
                        >
                          Not yet
                        </button>
                        <button ref={yes} type="button" className="btn btn-primary btn-sm" aria-disabled={busy ? true : undefined} onClick={(event) => handOver(event.currentTarget)}>
                          Yes, hand over
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary w-full gap-2"
                      aria-disabled={busy ? true : undefined}
                      onClick={() => {
                        if (busy) return;
                        setRefused(null);
                        setConfirming(true);
                      }}
                    >
                      <Icon name="flag" />
                      Hand over
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
