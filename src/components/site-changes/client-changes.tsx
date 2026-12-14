/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { flushSync } from "react-dom";
import { useOnHidden, usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { CloseIcon } from "@/components/thread/icons";
import { PhotoArt } from "@/components/thread/photos";
import { CHAT_IMAGE_ERROR_WORDS, prepareChatImage } from "@/lib/chat-images";
import { useClientHouse, useDemo, useFirm } from "@/lib/demo-store";
import type { ChatImage, PersonId, ProjectId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import { changeAnchor } from "@/lib/project-routes";
import { SITE_CHANGE_LIMITS, SITE_CHANGE_PROBLEM_WORDS, type SiteChangeAction, type SiteChangeView } from "@/lib/site-changes";
import { ChangePhoto, dayOf, HoldLine, StepList } from "./change-bits";

// The client's side of a change on site (Poetry, 12 Dec): instead of a WhatsApp message, she
// presses "Request change" on a stage still to be built and says what and where, with a photo
// if she has one. The stage then waits for it. Each of her changes shows where it stands in her
// words, the days the stage has been on hold at her request, and her one next step: withdraw
// it (before she approves), approve or decline the cost (with GST), or say she has paid once
// the payment link has come. Every write goes through the five-second pause. Staff messages
// on a change never reach her (firm.clientSiteChanges leaves them out).

/** The client a write is made as: the one signed in, else the house's first client (the gallery). */
export function useClientMe(projectId: ProjectId): PersonId {
  const house = useClientHouse();
  const firm = useFirm();
  if (house.personId) return house.personId;
  return firm.people.find((p) => p.role === "client" && firm.isClientOf(projectId, p.id))?.id ?? "";
}

/** Her changes on site for one house, newest open first, and whether this tab may ask for one on a stage. */
export function useClientChanges(projectId: ProjectId | null | undefined) {
  const firm = useFirm();
  const demo = useDemo();
  const me = useClientMe(projectId ?? "");
  const changes = projectId ? firm.clientSiteChanges(projectId) : [];
  return {
    me,
    changes,
    forStage: (n: number) => changes.filter((c) => c.n === n),
    /** Her tab may raise a change on stage n (a building house, a stage not complete). */
    mayRaise: (n: number) => !!projectId && !!me && demo.mayRaiseSiteChange(projectId, n, me),
  };
}

/** The line she reads for the hold: "On hold 3 days at your request", or "Holds stage 7 when it opens". */
function clientHold(c: SiteChangeView): string {
  if (c.clientHoldWords) return c.clientHoldWords;
  return c.holdBy === "customer" ? c.holdWords : "";
}

/** Her short status chip on a stage row: what the stage's changes want from her. */
export function ClientChangeChip({ changes }: { changes: SiteChangeView[] }) {
  if (changes.length === 0) return null;
  if (changes.some((c) => c.state === "with-client")) return <span className="glass-chip chip-waiting">Your decision</span>;
  if (changes.some((c) => c.state === "to-pay")) return <span className="glass-chip chip-waiting">To pay</span>;
  if (changes.some((c) => c.holdBy === "customer")) return <span className="glass-chip chip-late">On hold</span>;
  const n = changes.length;
  return <span className="glass-chip">{`${n} ${n === 1 ? "change" : "changes"}`}</span>;
}

type Variant = "full" | "stage" | "rail";

/**
 * One change of hers: what and where, where it stands, the hold, and her next step. `full` (her
 * Changes page) adds the photo and the steps; `rail` (the home's timeline) is the shortest.
 */
export function ClientChangeCard({
  change: c,
  me,
  mayAct,
  variant = "stage",
  focused = false,
}: {
  change: SiteChangeView;
  me: PersonId;
  /** This tab is the client's own (a staff login looking at her pages acts on nothing). */
  mayAct: boolean;
  variant?: Variant;
  /** A link named it: ringed. */
  focused?: boolean;
}) {
  const demo = useDemo();
  const may = (action: SiteChangeAction) => mayAct && !!me && demo.maySiteChange(c.id, action, me);
  const hold = clientHold(c);
  const rail = variant === "rail";
  const caption = `Your photo, ${c.where}`;

  return (
    <li
      id={variant === "full" ? changeAnchor(c.id) : undefined}
      className={`${rail ? "glass-inner p-2.5" : "glass-inner p-3"} grid scroll-mt-24 gap-2 ${focused ? "ring-2 ring-laterite/60" : ""}`}
    >
      <div className="flex items-start gap-3">
        {variant === "full" && c.photo && <ChangePhoto photo={c.photo} caption={caption} className="w-20" />}
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className={`${rail ? "text-15" : "text-17"} font-semibold leading-snug text-ink`}>{c.what}</p>
          <p className="text-13 text-ink-soft">
            {[c.where, variant === "full" ? `${c.stageName} · ${c.work}` : null, `Asked ${dayOf(c.raisedAt)}`].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <p>
        <StatusChip tone={c.tone}>{c.clientWords}</StatusChip>
      </p>
      <HoldLine words={hold} holding={!!hold} className={rail ? "text-13" : ""} />
      {c.closedInfo?.note && (c.state === "no-change" || c.state === "cancelled") && <p className="text-15 text-ink">{c.closedInfo.note}</p>}
      {c.notReceived && c.state === "to-pay" && <p className="text-15 text-ink">{c.notReceived.note}</p>}
      {may("decide") && <Decide change={c} me={me} compact={rail} />}
      {may("pay") && <MarkPaid change={c} me={me} />}
      {may("withdraw") && <Withdraw change={c} me={me} />}
      {variant === "full" && <StepList steps={c.steps} label={`Steps of ${c.what}`} />}
    </li>
  );
}

/** The cost the architect posted, with her two answers. */
function Decide({ change: c, me, compact }: { change: SiteChangeView; me: PersonId; compact: boolean }) {
  const demo = useDemo();
  const pause = usePause();
  const [error, setError] = useState("");
  const busy = pause.pending !== null;
  const free = c.amount === 0;
  const answer = (decision: "approved" | "declined", origin: HTMLElement) => {
    if (busy) return;
    setError("");
    pause.start({
      what: decision === "approved" ? `Your approval of ${c.what}` : `Your answer on ${c.what}`,
      origin,
      commit: () => {
        const r = demo.decideSiteChange(c.id, decision, undefined, me);
        if (!r.ok) setError(SITE_CHANGE_PROBLEM_WORDS[r.reason]);
      },
    });
  };
  return (
    <div className="glass grid gap-3 p-3">
      {c.summary && <p className="text-15 leading-snug text-ink">{c.summary}</p>}
      {free ? (
        <p className="text-17 font-semibold text-ink">No extra cost</p>
      ) : (
        c.amount !== null &&
        c.gst !== null &&
        c.total !== null && (
          <dl className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-3"}`}>
            {!compact && (
              <div className="grid gap-0.5">
                <dt className="lettering text-ink-soft">Cost</dt>
                <dd className="figure text-15">{inr(c.amount)}</dd>
              </div>
            )}
            <div className="grid gap-0.5">
              <dt className="lettering text-ink-soft">GST</dt>
              <dd className="figure text-15">{inr(c.gst)}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="lettering text-ink-soft">Total with GST</dt>
              <dd className="figure text-22">{inr(c.total)}</dd>
            </div>
          </dl>
        )
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary min-h-11" aria-disabled={busy || undefined} onClick={(e) => answer("approved", e.currentTarget)}>
          {free || c.total === null ? "Approve" : `Approve ${inr(c.total)}`}
        </button>
        <button type="button" className="btn btn-glass min-h-11" aria-disabled={busy || undefined} onClick={(e) => answer("declined", e.currentTarget)}>
          Decline
        </button>
      </div>
      {error && (
        <p role="alert" className="late-text text-15">
          {error}
        </p>
      )}
    </div>
  );
}

/** Once the payment link has come: she says she has paid, with the UTR if she has it. */
function MarkPaid({ change: c, me }: { change: SiteChangeView; me: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const [ref, setRef] = useState("");
  const [error, setError] = useState("");
  const busy = pause.pending !== null;
  return (
    <form
      className="glass grid gap-3 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        setError("");
        const given = ref;
        pause.start({
          what: `Your payment for ${c.what}`,
          origin: e.currentTarget.querySelector<HTMLElement>("button[type=submit]"),
          commit: () => {
            const r = demo.markChangePaid(c.id, given, me);
            if (!r.ok) setError(SITE_CHANGE_PROBLEM_WORDS[r.reason]);
            else setRef("");
          },
        });
      }}
    >
      {c.link && (
        <p className="text-15 text-ink">
          Link sent by {c.link.viaWords}, {dayOf(c.link.at)}
          {c.total !== null && c.total > 0 && (
            <>
              {" · "}
              <span className="figure font-semibold">{inr(c.total)}</span> with GST
            </>
          )}
        </p>
      )}
      <label className="grid gap-1.5" htmlFor={`${id}-ref`}>
        <span className="text-13 text-ink-soft">UTR or reference (if you have it)</span>
        <input
          id={`${id}-ref`}
          value={ref}
          maxLength={60}
          autoComplete="off"
          onChange={(e) => setRef(e.target.value)}
          className="glass-field min-h-12 w-full px-3 text-17 text-ink"
        />
      </label>
      <div>
        <button type="submit" className="btn btn-primary min-h-11" aria-disabled={busy || undefined}>
          Mark paid
        </button>
      </div>
      {error && (
        <p role="alert" className="late-text text-15">
          {error}
        </p>
      )}
    </form>
  );
}

/** Before she approves, she may take it back: the stage's hold lifts. */
function Withdraw({ change: c, me }: { change: SiteChangeView; me: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  const [error, setError] = useState("");
  const busy = pause.pending !== null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-quiet min-h-11 px-3 text-15"
        aria-disabled={busy || undefined}
        onClick={(e) => {
          if (busy) return;
          setError("");
          pause.start({
            what: `Withdrawing ${c.what}`,
            origin: e.currentTarget,
            commit: () => {
              const r = demo.withdrawSiteChange(c.id, undefined, me);
              if (!r.ok) setError(SITE_CHANGE_PROBLEM_WORDS[r.reason]);
            },
          });
        }}
      >
        Withdraw
      </button>
      {error && (
        <p role="alert" className="late-text text-15">
          {error}
        </p>
      )}
    </div>
  );
}

/** Her changes in one stage, open first. */
export function ClientChangeList({
  changes,
  me,
  mayAct,
  variant = "stage",
  focusId = null,
  label,
}: {
  changes: SiteChangeView[];
  me: PersonId;
  mayAct: boolean;
  variant?: Variant;
  focusId?: string | null;
  label: string;
}) {
  if (changes.length === 0) return null;
  return (
    <ul className="grid gap-2" aria-label={label}>
      {changes.map((c) => (
        <ClientChangeCard key={c.id} change={c} me={me} mayAct={mayAct} variant={variant} focused={focusId === c.id} />
      ))}
    </ul>
  );
}

/**
 * "Request change" on a construction stage: what, where, and a photo if she has one (made small
 * in the browser first). Sent through the pause; the stage then waits for it.
 */
export function SiteChangeAsk({
  projectId,
  n,
  stageName,
  me,
}: {
  projectId: ProjectId;
  /** The construction stage, 1 to 10. */
  n: number;
  /** "First floor block work": names the stage on the form. */
  stageName: string;
  me: PersonId;
}) {
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const openRef = useRef<HTMLButtonElement>(null);
  const whatRef = useRef<HTMLInputElement>(null);
  const whereRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState("");
  const [where, setWhere] = useState("");
  const [photo, setPhoto] = useState<ChatImage | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<{ field: "what" | "where" | "photo" | "form"; words: string } | null>(null);
  const pauseWhat = `Your change at stage ${n}`;
  const sending = pause.pending?.what === pauseWhat;

  // A half-made change does not wait on a screen she has left.
  useOnHidden(() => {
    if (!sending) setOpen(false);
  });

  const reset = () => {
    setWhat("");
    setWhere("");
    setPhoto(null);
    setError(null);
  };

  const close = () => {
    if (sending) pause.cancel();
    flushSync(() => {
      setOpen(false);
      setError(null);
    });
    openRef.current?.focus();
  };

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReading(true);
    setError(null);
    const result = await prepareChatImage(file);
    setReading(false);
    if (result.ok) setPhoto(result.image);
    else setError({ field: "photo", words: CHAT_IMAGE_ERROR_WORDS[result.reason] });
  };

  if (!open) {
    return (
      <div>
        <button
          ref={openRef}
          type="button"
          className="btn btn-glass min-h-11 px-4 text-15"
          onClick={() => {
            flushSync(() => setOpen(true));
            whatRef.current?.focus();
          }}
        >
          Request change
        </button>
      </div>
    );
  }

  const errorFor = (field: "what" | "where" | "photo" | "form") => (error?.field === field ? error.words : "");

  return (
    <form
      role="group"
      aria-labelledby={`${id}-title`}
      className="glass-inner enter-row grid w-full max-w-xl gap-3 p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (sending || reading) return;
        if (!what.trim()) {
          setError({ field: "what", words: SITE_CHANGE_PROBLEM_WORDS.what });
          whatRef.current?.focus();
          return;
        }
        if (!where.trim()) {
          setError({ field: "where", words: SITE_CHANGE_PROBLEM_WORDS.where });
          whereRef.current?.focus();
          return;
        }
        const input = { what, where, ...(photo ? { photo } : {}) };
        pause.start({
          what: pauseWhat,
          origin: sendRef.current,
          commit: () => {
            const r = demo.raiseSiteChange(projectId, n, input, me);
            if (!r.ok) {
              setError({ field: r.reason === "what" ? "what" : r.reason === "where" ? "where" : r.reason === "photo" ? "photo" : "form", words: SITE_CHANGE_PROBLEM_WORDS[r.reason] });
              return;
            }
            reset();
            setOpen(false);
          },
        });
      }}
    >
      <div className="grid gap-0.5">
        <p id={`${id}-title`} className="text-17 font-semibold">
          Change at stage {n}
        </p>
        <p className="text-13 text-ink-soft">{stageName} · work here waits until it is settled</p>
      </div>
      <label className="grid gap-1.5" htmlFor={`${id}-what`}>
        <span className="text-15 font-semibold">What</span>
        <input
          ref={whatRef}
          id={`${id}-what`}
          value={what}
          maxLength={SITE_CHANGE_LIMITS.what}
          autoComplete="off"
          placeholder="Make this window a door"
          onChange={(e) => {
            setWhat(e.target.value);
            setError(null);
          }}
          aria-invalid={errorFor("what") ? true : undefined}
          aria-describedby={errorFor("what") ? `${id}-error` : undefined}
          className="glass-field min-h-12 w-full px-3 text-17 text-ink placeholder:text-ink-soft"
        />
      </label>
      <label className="grid gap-1.5" htmlFor={`${id}-where`}>
        <span className="text-15 font-semibold">Where</span>
        <input
          ref={whereRef}
          id={`${id}-where`}
          value={where}
          maxLength={SITE_CHANGE_LIMITS.where}
          autoComplete="off"
          placeholder="Kitchen, west wall"
          onChange={(e) => {
            setWhere(e.target.value);
            setError(null);
          }}
          aria-invalid={errorFor("where") ? true : undefined}
          aria-describedby={errorFor("where") ? `${id}-error` : undefined}
          className="glass-field min-h-12 w-full px-3 text-17 text-ink placeholder:text-ink-soft"
        />
      </label>
      <div className="grid gap-1.5">
        <span className="text-15 font-semibold">
          Photo <span className="font-normal text-ink-soft">(if you have one)</span>
        </span>
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={pick} />
        {photo ? (
          <div className="flex items-center gap-3">
            <span className="chat-photo w-24">
              <PhotoArt photo={{ type: "image", image: photo }} from="Your photo" />
            </span>
            <button type="button" className="btn btn-glass min-h-11 gap-1.5 px-3 text-15" onClick={() => setPhoto(null)}>
              <CloseIcon size={16} />
              Remove photo
            </button>
          </div>
        ) : (
          <div>
            <button type="button" className="btn btn-glass min-h-11 px-4 text-15" aria-disabled={reading || undefined} onClick={() => !reading && fileRef.current?.click()}>
              {reading ? "Adding photo" : "Add a photo"}
            </button>
          </div>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="late-text text-15">
          {error.words}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button ref={sendRef} type="submit" className="btn btn-primary min-h-11" aria-disabled={sending || reading || undefined}>
          Send to architect
        </button>
        <button type="button" className="btn btn-glass min-h-11" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Her open changes on one stage of the home's timeline rail: the shortest card, with the hold's
 * day counter and her next step. Nothing once they are settled (her Changes page keeps them).
 */
export function RailStageChanges({ projectId, n }: { projectId: ProjectId; n: number }) {
  const site = useClientChanges(projectId);
  const mayAct = useMayActAsClient();
  const open = site.forStage(n).filter((c) => c.open);
  if (open.length === 0) return null;
  return (
    <div className="col-span-full pt-1 pb-1">
      <ClientChangeList changes={open} me={site.me} mayAct={mayAct} variant="rail" label={`Your changes at stage ${n}`} />
    </div>
  );
}

/** Whether this tab acts for the client: the client herself (or the gallery, with nobody signed in). */
export function useMayActAsClient(): boolean {
  const { session } = useDemo();
  return !session || session.role === "client";
}
