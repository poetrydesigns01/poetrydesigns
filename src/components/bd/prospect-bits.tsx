/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { rowBtn, rowPrimary } from "@/components/architect/glass-ui";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { DESK_HREF } from "@/lib/desk";
import { useDemo, useFirm, useSessionPerson, useViewer } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { FACING_WORDS, PROSPECT_LEVELS, toCall, type ProspectView } from "@/lib/prospects";
import type { ProspectLevel } from "@/lib/bd-data";
import { budgetWords, idleWords } from "./bd-words";
import { Segmented } from "./bd-ui";
import { SourceChip } from "./lead-source";
import { capToToday, today } from "@/lib/clock";
import { daysText } from "@/lib/words";

// A prospect under discussion: the card on the pipeline and the actions that move it (set
// the level, sign-up paid, drop with a reason). Each action waits in the pause bar first.

/** The BD person the screens are seen as: the signed-in BD person, else the Business Head (the post). */
export function useMe(): PersonId {
  return useViewer("bd").id;
}

/**
 * The person a write is recorded as: whoever signed in (the admin too, on a BD screen), else
 * the BD person the screen is seen as. Never a fixed person.
 */
export function useActor(): PersonId {
  const signedIn = useSessionPerson();
  const me = useMe();
  return signedIn ?? me;
}

/**
 * How long it has sat at its level, as a pill: brick once a follow-up is due (no level move and
 * no contact logged for that many days); brass "To call" for a new lead nobody has contacted.
 */
export function IdleChip({ p }: { p: ProspectView }) {
  const label = `${p.idleDays === 1 ? "1 day" : `${p.idleDays} days`} at ${p.levelLabel}`;
  if (toCall(p))
    return (
      <span className="glass-chip chip-waiting shrink-0" title={label} aria-label={`To call, ${label}`}>
        To call
      </span>
    );
  if (p.followUpDue)
    return (
      <span className="glass-chip chip-late figure shrink-0" title={label} aria-label={`Follow up, quiet ${p.quietDays} days, ${label}`}>
        Quiet {daysText(p.quietDays)}
      </span>
    );
  return (
    <span className="glass-chip figure shrink-0" title={label} aria-label={label}>
      {idleWords(p.idleDays)}
    </span>
  );
}

type Mode = "idle" | "signup" | "drop";

/** What the sign-up form says is missing, beside the field it belongs to. */
type SignUpErrors = { amount?: string; reference?: string };

export function ProspectActions({ p, className = "" }: { p: ProspectView; className?: string }) {
  const demo = useDemo();
  const actor = useActor();
  const pause = usePause();
  const router = useRouter();
  const ids = useId();
  const [mode, setMode] = useState<Mode>("idle");
  const [amount, setAmount] = useState("");
  const [on, setOn] = useState(today());
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [dropError, setDropError] = useState("");
  // Why the lead moved (optional): kept with the move in its history.
  const [levelNote, setLevelNote] = useState("");
  const waiting = pause.pending !== null;

  const setLevel = (level: ProspectLevel, origin: HTMLElement) => {
    if (waiting || level === p.level) return;
    const { setProspectLevel } = demo;
    pause.start({
      what: `${p.owner} to ${PROSPECT_LEVELS[level].label}`,
      origin,
      commit: () => {
        if (setProspectLevel(p.id, level, actor, levelNote)) setLevelNote("");
      },
    });
  };

  // Every sign-up starts its own onboarding draft, filled in from this enquiry: no slots, no waiting.
  const signUp = (origin: HTMLElement) => {
    if (waiting) return;
    const rupees = Number(amount.replace(/[^\d.]/g, ""));
    const next: SignUpErrors = {
      amount: rupees > 0 ? undefined : "Add the amount received",
      reference: reference.trim() ? undefined : "Add the UTR or cheque number",
    };
    setErrors(next);
    if (next.amount || next.reference) return;
    const { convertProspect } = demo;
    pause.start({
      what: `Sign-up paid, ${p.owner}`,
      origin,
      commit: () => {
        const result = convertProspect(p.id, { amount: Math.round(rupees), on: capToToday(on), reference: reference.trim() }, actor);
        if (result.ok) router.push(DESK_HREF.onboard(result.draftId));
      },
    });
  };

  const drop = (origin: HTMLElement) => {
    if (waiting) return;
    if (!reason.trim()) return setDropError("Add a reason");
    setDropError("");
    const { dropProspect } = demo;
    pause.start({
      what: `${p.owner}, dropped`,
      origin,
      commit: () => {
        dropProspect(p.id, reason, actor);
        setMode("idle");
      },
    });
  };

  const close = () => {
    setMode("idle");
    setErrors({});
    setDropError("");
  };

  return (
    <div className={`grid gap-3 ${className}`}>
      <Segmented
        label="Level"
        options={PROSPECT_LEVELS.map((l) => ({ id: l.level, label: `L${l.level}`, title: `${l.label}, ${l.name}` }))}
        value={p.level}
        onChange={setLevel}
      />
      <div>
        <label htmlFor={`${ids}-level-note`} className="text-15 font-semibold text-ink">
          Note for the move <span className="font-normal text-ink-soft">(optional)</span>
        </label>
        <input
          id={`${ids}-level-note`}
          type="text"
          autoComplete="off"
          className={`${field} mt-1`}
          value={levelNote}
          onChange={(e) => setLevelNote(e.target.value)}
        />
      </div>

      {mode === "idle" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={rowPrimary} onClick={() => setMode("signup")}>
            Sign-up paid
          </button>
          <button type="button" className={rowBtn} onClick={() => setMode("drop")}>
            Drop
          </button>
        </div>
      )}

      {mode === "signup" && (
        <form
          className="grid gap-3"
          aria-label={`Sign-up paid, ${p.owner}`}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            signUp(event.currentTarget);
          }}
        >
          <div className="grid gap-3 min-[420px]:grid-cols-2">
            <div className="grid content-start gap-1.5">
              <label htmlFor={`${ids}-amount`} className="flex items-baseline justify-between gap-2">
                <span className="text-15 font-semibold">₹ received</span>
                <span className="text-13 text-ink-soft">Required</span>
              </label>
              <input
                id={`${ids}-amount`}
                className={field}
                inputMode="numeric"
                autoComplete="off"
                value={amount}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={errors.amount ? `${ids}-amount-error` : undefined}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (errors.amount) setErrors({ ...errors, amount: undefined });
                }}
              />
              {errors.amount && (
                <p id={`${ids}-amount-error`} className="text-15 font-semibold text-brick" role="alert">
                  {errors.amount}
                </p>
              )}
            </div>
            <label className="grid content-start gap-1.5">
              <span className="text-15 font-semibold">On</span>
              <input type="date" className={field} value={on} max={today()} onChange={(e) => setOn(capToToday(e.target.value || today()))} />
            </label>
          </div>
          <div className="grid content-start gap-1.5">
            <label htmlFor={`${ids}-ref`} className="flex items-baseline justify-between gap-2">
              <span className="text-15 font-semibold">UTR or cheque</span>
              <span className="text-13 text-ink-soft">Required</span>
            </label>
            <input
              id={`${ids}-ref`}
              className={field}
              autoComplete="off"
              value={reference}
              aria-invalid={errors.reference ? true : undefined}
              aria-describedby={errors.reference ? `${ids}-ref-error` : undefined}
              onChange={(e) => {
                setReference(e.target.value);
                if (errors.reference) setErrors({ ...errors, reference: undefined });
              }}
            />
            {errors.reference && (
              <p id={`${ids}-ref-error`} className="text-15 font-semibold text-brick" role="alert">
                {errors.reference}
              </p>
            )}
          </div>
          <p className="text-13 text-ink-soft">Starts a new client in Onboarding, filled in from this enquiry.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={rowPrimary} aria-disabled={waiting || undefined}>
              Start onboarding
            </button>
            <button type="button" className={rowBtn} onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {mode === "drop" && (
        <form
          className="grid gap-3"
          aria-label={`Drop ${p.owner}`}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            drop(event.currentTarget);
          }}
        >
          <div className="grid content-start gap-1.5">
            <label htmlFor={`${ids}-reason`} className="flex items-baseline justify-between gap-2">
              <span className="text-15 font-semibold">Reason</span>
              <span className="text-13 text-ink-soft">Required</span>
            </label>
            <input
              id={`${ids}-reason`}
              className={field}
              autoComplete="off"
              value={reason}
              aria-invalid={dropError ? true : undefined}
              aria-describedby={dropError ? `${ids}-reason-error` : undefined}
              onChange={(e) => {
                setReason(e.target.value);
                if (dropError) setDropError("");
              }}
            />
            {dropError && (
              <p id={`${ids}-reason-error`} className="text-15 font-semibold text-brick" role="alert">
                {dropError}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={rowBtn} aria-disabled={waiting || undefined}>
              Drop lead
            </button>
            <button type="button" className={rowBtn} onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** One prospect on the pipeline: who, where, what they want, how long at this level and where the lead came from. */
export function ProspectCard({
  p,
  open,
  onToggle,
  showAdvisor,
}: {
  p: ProspectView;
  open: boolean;
  onToggle: () => void;
  showAdvisor: boolean;
}) {
  const firm = useFirm();
  const meId = useMe();
  const mine = p.advisor === meId;
  const advisor = firm.person(p.advisor)?.first ?? p.advisor;
  return (
    <li className="glass-row grid grid-cols-[minmax(0,1fr)] gap-2 px-3 py-2.5">
      <Link href={DESK_HREF.prospect(p.id)} className="grid min-h-11 min-w-0 content-center gap-0.5 hover:underline">
        <span className="text-15 font-semibold text-ink">{p.owner}</span>
        <span className="truncate text-13 text-ink-soft">{p.locality || p.layoutName}</span>
      </Link>
      {/* Only what the enquiry gave: a short enquiry leaves the plot and the home for later. */}
      {(p.bedrooms > 0 || p.budget > 0 || p.plotDimensions) && (
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-13 text-ink">
          {p.bedrooms > 0 && <span className="figure">{p.bedrooms} BHK</span>}
          {p.budget > 0 && <span className="figure">{budgetWords(p.budget)}</span>}
          {p.plotDimensions && (
            <span className="figure" title={p.facing ? `${p.plotDimensions}, ${FACING_WORDS[p.facing]} facing` : p.plotDimensions}>
              {p.plotDimensions.replace(/\s*ft$/, "")}
              {p.facing ? ` · ${p.facing}` : ""}
            </span>
          )}
        </p>
      )}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <IdleChip p={p} />
          <SourceChip source={p.source} />
          {(showAdvisor || !mine) && <span className="truncate text-13 text-ink-soft">{advisor}</span>}
        </span>
        {mine ? (
          <button type="button" className="btn btn-glass min-h-11 shrink-0 px-3 text-15" aria-expanded={open} onClick={onToggle}>
            {open ? "Close" : "Move"}
          </button>
        ) : null}
      </div>
      {open && mine && <ProspectActions p={p} className="border-t border-ink/10 pt-3" />}
    </li>
  );
}
