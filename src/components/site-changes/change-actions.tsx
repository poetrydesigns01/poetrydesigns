/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { usePause } from "@/components/register/recording-pause";
import { CloseIcon } from "@/components/thread/icons";
import { capToToday, today } from "@/lib/clock";
import { whatsAppLink } from "@/lib/clean-start";
import { CHANGE_LINK_VIAS, CHANGE_LINK_VIA_WORDS, type ChangeLinkVia } from "@/lib/change-data";
import { withGst } from "@/lib/demo-data";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { datePart, inr } from "@/lib/format";
import { SITE_CHANGE_LIMITS, SITE_CHANGE_PROBLEM_WORDS, type SiteChangeProblem, type SiteChangeView } from "@/lib/site-changes";

// The staff's answers on a client change, each a short form opened from its button on the change
// page: the architect closes it with no change (BD may too), posts the summary and the cost, and
// uploads the revised drawing or spec; procurement or accounts record the payment link sent (and
// may open WhatsApp with the amount: no payment provider is called) and confirm the money; the
// site, the architects, BD and the admin write to each other on it. Every one goes through the
// five-second pause and says plainly when the lib refuses it.

type Result = { ok: true } | { ok: false; reason: SiteChangeProblem };

/** The frame every form shares: a title, its fields, the send button and Cancel, and the refusal words. */
function FormBox({
  title,
  send,
  onSubmit,
  onCancel,
  error,
  busy,
  children,
}: {
  title: string;
  send: string;
  onSubmit: (origin: HTMLElement | null) => void;
  onCancel: () => void;
  error: string;
  busy: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const sendRef = useRef<HTMLButtonElement>(null);
  return (
    <form
      aria-labelledby={`${id}-title`}
      className="glass-inner enter-row grid gap-3 p-3 sm:p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (busy) return;
        onSubmit(sendRef.current);
      }}
      noValidate
    >
      <p id={`${id}-title`} className="text-17 font-semibold">
        {title}
      </p>
      {children}
      {error && (
        <p role="alert" className="late-text text-15">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button ref={sendRef} type="submit" className="btn btn-primary min-h-11" aria-disabled={busy || undefined}>
          {send}
        </button>
        <button type="button" className="btn btn-glass min-h-11" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** A labelled box of words. */
function Words({ label, value, onChange, max, rows = 3, placeholder }: { label: string; value: string; onChange: (v: string) => void; max: number; rows?: number; placeholder?: string }) {
  const id = useId();
  return (
    <label className="grid gap-1.5" htmlFor={id}>
      <span className="text-15 font-semibold">{label}</span>
      <textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={max}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="glass-field w-full px-3 py-2 text-17 leading-snug text-ink placeholder:text-ink-soft"
      />
    </label>
  );
}

/** Runs a writer through the pause; its refusal comes back as words, success closes the form. */
function usePaused(onDone: () => void) {
  const pause = usePause();
  const [error, setError] = useState("");
  return {
    busy: pause.pending !== null,
    error,
    setError,
    run: (what: string, origin: HTMLElement | null, write: () => Result) => {
      if (pause.pending !== null) return;
      setError("");
      pause.start({
        what,
        origin,
        commit: () => {
          const r = write();
          if (r.ok) onDone();
          else setError(SITE_CHANGE_PROBLEM_WORDS[r.reason]);
        },
      });
    },
    cancel: () => {
      if (pause.pending !== null) pause.cancel();
    },
  };
}

type FormProps = { change: SiteChangeView; me: PersonId; onClose: () => void };

/** The architect, BD or the admin closes the change with no change, with a note (the call went that way). */
export function CloseForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const p = usePaused(onClose);
  const [note, setNote] = useState("");
  return (
    <FormBox
      title="Close, no change"
      send="Close it"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        if (!note.trim()) return p.setError(SITE_CHANGE_PROBLEM_WORDS.note);
        p.run(`Closing ${c.what} with no change`, origin, () => demo.closeSiteChange(c.id, note, me));
      }}
    >
      <Words label="Why (the client reads this)" value={note} onChange={setNote} max={SITE_CHANGE_LIMITS.note} placeholder="Talked it over on a call: the window stays" />
    </FormBox>
  );
}

/**
 * After the client approved and before she marks it paid: the admin, the Business Head or the
 * Project Head cancels the change with a note (she never paid, or changed her mind). The hold
 * clears and the cost leaves the Net cost.
 */
export function CancelForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const p = usePaused(onClose);
  const [note, setNote] = useState("");
  return (
    <FormBox
      title="Cancel the change"
      send="Cancel it"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        if (!note.trim()) return p.setError(SITE_CHANGE_PROBLEM_WORDS.note);
        p.run(`Cancelling ${c.what}`, origin, () => demo.cancelSiteChange(c.id, note, me));
      }}
    >
      <Words label="Why (the client reads this)" value={note} onChange={setNote} max={SITE_CHANGE_LIMITS.note} placeholder="Not paid after two reminders: the window stays as drawn" />
    </FormBox>
  );
}

/** The architect's summary and the revised cost, before GST (0 when it costs nothing): it goes to the client. */
export function CostForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const p = usePaused(onClose);
  const id = useId();
  const [summary, setSummary] = useState(c.summary ?? "");
  const [amount, setAmount] = useState(c.amount !== null ? String(c.amount) : "");
  const figure = amount.trim() === "" ? null : Number(amount);
  const valid = figure !== null && Number.isInteger(figure) && figure >= 0;
  const money = valid ? withGst(figure) : null;
  return (
    <FormBox
      title={c.amount === null ? "Summary and cost" : "Post a new cost"}
      send="Send to client"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        if (!summary.trim()) return p.setError(SITE_CHANGE_PROBLEM_WORDS.summary);
        if (!valid) return p.setError(SITE_CHANGE_PROBLEM_WORDS.amount);
        const input = { summary, amount: figure };
        p.run(`The cost of ${c.what}`, origin, () => demo.costSiteChange(c.id, input, me));
      }}
    >
      <Words label="Summary for the client" value={summary} onChange={setSummary} max={SITE_CHANGE_LIMITS.summary} placeholder="Door 900 x 2100 in teak; lintel cut back" />
      <label className="grid gap-1.5" htmlFor={`${id}-amount`}>
        <span className="text-15 font-semibold">Cost before GST (₹)</span>
        <input
          id={`${id}-amount`}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="glass-field min-h-12 w-full max-w-60 px-3 text-17 text-ink"
          aria-describedby={`${id}-total`}
        />
        <span id={`${id}-total`} className="text-15 text-ink-soft">
          {money ? (money.amount === 0 ? "No extra cost" : `With GST ${inr(money.total)}`) : "0 when it costs nothing"}
        </span>
      </label>
    </FormBox>
  );
}

/** The architect uploads the revised drawing or spec (and marks the house's drawings it changes): the site's item turns green. */
export function ReviseForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const firm = useFirm();
  const p = usePaused(onClose);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [drawingIds, setDrawingIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  // The drawings of its stage and the next one: a change at the walls often moves the slab above.
  const drawings = firm
    .drawingsByStage(c.projectId)
    .stages.filter((s) => s.n === c.n || s.n === c.n + 1)
    .flatMap((s) => s.drawings);
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const names = [...(event.target.files ?? [])].map((f) => f.name);
    event.target.value = "";
    setFiles((list) => [...list, ...names.filter((n) => !list.includes(n))].slice(0, 6));
  };
  return (
    <FormBox
      title="Revised drawing or spec"
      send="Upload"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        // The file itself is needed; each drawing ticked gets it as a new revision for the site to accept (audit F20).
        if (files.length === 0) return p.setError(SITE_CHANGE_PROBLEM_WORDS.files);
        if (!note.trim()) return p.setError(SITE_CHANGE_PROBLEM_WORDS.note);
        const input = { files, note, drawingIds };
        p.run(`The revised drawing for ${c.what}`, origin, () => demo.reviseSiteChange(c.id, input, me));
      }}
    >
      <div className="grid gap-1.5">
        <span className="text-15 font-semibold">Files</span>
        <input ref={fileRef} type="file" accept=".pdf,image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={pick} />
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Files chosen">
            {files.map((name) => (
              <li key={name} className="glass-chip gap-1 pr-1">
                <span className="max-w-56 truncate">{name}</span>
                <button
                  type="button"
                  className="grid size-11 place-items-center -my-2.5"
                  aria-label={`Remove ${name}`}
                  onClick={() => setFiles((list) => list.filter((x) => x !== name))}
                >
                  <CloseIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => fileRef.current?.click()}>
            Choose files
          </button>
        </div>
      </div>
      {drawings.length > 0 && (
        <fieldset className="grid gap-1">
          <legend className="pb-1 text-15 font-semibold">Drawings it changes</legend>
          {drawings.map((d) => (
            <label key={d.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-1 hover:bg-white/40">
              <input
                type="checkbox"
                className="size-5 accent-rosewood"
                checked={drawingIds.includes(d.id)}
                onChange={(e) => setDrawingIds((list) => (e.target.checked ? [...list, d.id] : list.filter((x) => x !== d.id)))}
              />
              <span className="min-w-0 text-15">
                <span className="figure font-semibold">{d.sheet}</span> {d.title}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <Words label="Note for the site" value={note} onChange={setNote} max={SITE_CHANGE_LIMITS.note} rows={2} placeholder="Door added; lintel detail on sheet 2" />
    </FormBox>
  );
}

/** The message procurement sends the client on WhatsApp, with the amount. */
function linkMessage(c: SiteChangeView, first: string): string {
  const amount = c.total !== null ? `${inr(c.total)} with GST` : "the amount";
  return `Hello ${first}, the cost of your change "${c.what}" at ${c.projectName} is ${amount}. The payment link follows. Once paid, please mark it paid in your Poetry portal.`;
}

/** Procurement or accounts record that the payment link went to the client: how, and a note. No payment provider is called. */
export function LinkForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const firm = useFirm();
  const p = usePaused(onClose);
  const id = useId();
  const [via, setVia] = useState<ChangeLinkVia>(c.link?.via ?? "whatsapp");
  const [note, setNote] = useState("");
  const client = firm.person(c.raisedBy) ?? firm.people.find((x) => x.role === "client" && firm.isClientOf(c.projectId, x.id));
  const phone = client?.phone ?? "";
  const canWhatsApp = via === "whatsapp" && phone.replace(/\D/g, "").length >= 10;
  return (
    <FormBox
      title={c.link ? "Send the link again" : "Payment link sent"}
      send="Record it"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        const input = { via, note };
        p.run(`The payment link for ${c.what}`, origin, () => demo.markChangeLinkSent(c.id, input, me));
      }}
    >
      {c.total !== null && (
        <p className="text-15 text-ink">
          Amount <span className="figure text-17 font-semibold">{inr(c.total)}</span> with GST
        </p>
      )}
      <fieldset className="grid gap-1.5">
        <legend className="pb-1 text-15 font-semibold">Sent by</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Sent by">
          {CHANGE_LINK_VIAS.map((v) => (
            <label key={v} className={`inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-15 ${via === v ? "bg-rosewood font-semibold text-lime" : "bg-white/50 text-ink hover:bg-white/80"}`}>
              <input type="radio" name={`${id}-via`} value={v} checked={via === v} onChange={() => setVia(v)} className="sr-only" />
              {CHANGE_LINK_VIA_WORDS[v]}
            </label>
          ))}
        </div>
      </fieldset>
      {canWhatsApp && (
        <p>
          <a className="btn btn-glass min-h-11 px-4 text-15" href={whatsAppLink(phone, linkMessage(c, client?.first ?? c.raisedByFirst))} target="_blank" rel="noopener noreferrer">
            Open WhatsApp
          </a>
        </p>
      )}
      <Words label="Note (if any)" value={note} onChange={setNote} max={SITE_CHANGE_LIMITS.note} rows={2} />
    </FormBox>
  );
}

/** Procurement (or accounts) confirm the money came in: the day (no later than today) and the reference. The hold clears. */
export function ConfirmForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const p = usePaused(onClose);
  const id = useId();
  const from = datePart(c.raisedAt);
  const [on, setOn] = useState(today());
  const [ref, setRef] = useState(c.paid?.ref ?? "");
  return (
    <FormBox
      title="Confirm the payment"
      send="Confirm"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        const day = capToToday(on);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < from) return p.setError(SITE_CHANGE_PROBLEM_WORDS.date);
        const input = { on: day, ref };
        p.run(`The payment for ${c.what}`, origin, () => demo.confirmChangePayment(c.id, input, me));
      }}
    >
      {c.total !== null && (
        <p className="text-15 text-ink">
          Amount <span className="figure text-17 font-semibold">{inr(c.total)}</span> with GST
          {c.paid ? " · the client marked it paid" : ""}
        </p>
      )}
      <label className="grid gap-1.5" htmlFor={`${id}-on`}>
        <span className="text-15 font-semibold">Money in on</span>
        <input
          id={`${id}-on`}
          type="date"
          min={from}
          max={today()}
          value={on}
          onChange={(e) => setOn(capToToday(e.target.value))}
          className="glass-field min-h-12 w-full max-w-60 px-3 text-17 text-ink"
        />
      </label>
      <label className="grid gap-1.5" htmlFor={`${id}-ref`}>
        <span className="text-15 font-semibold">UTR or reference</span>
        <input id={`${id}-ref`} value={ref} maxLength={60} autoComplete="off" onChange={(e) => setRef(e.target.value)} className="glass-field min-h-12 w-full px-3 text-17 text-ink" />
      </label>
    </FormBox>
  );
}

/** Procurement (or accounts) did not find the money she marked paid: a note she reads, and it is back with her to pay. */
export function NotReceivedForm({ change: c, me, onClose }: FormProps) {
  const demo = useDemo();
  const p = usePaused(onClose);
  const [note, setNote] = useState("");
  return (
    <FormBox
      title="Payment not received"
      send="Send to client"
      busy={p.busy}
      error={p.error}
      onCancel={() => {
        p.cancel();
        onClose();
      }}
      onSubmit={(origin) => {
        if (!note.trim()) return p.setError(SITE_CHANGE_PROBLEM_WORDS.note);
        p.run(`Payment not received for ${c.what}`, origin, () => demo.changePaymentNotReceived(c.id, note, me));
      }}
    >
      {c.paid?.ref && <p className="text-15 text-ink">Client&apos;s reference: {c.paid.ref}</p>}
      <Words label="What to tell the client" value={note} onChange={setNote} max={SITE_CHANGE_LIMITS.note} placeholder="No money with this UTR in our account yet. Please check with your bank." />
    </FormBox>
  );
}

/** A staff message on the change: the site asks the architect, the architect answers. Never shown to the client. */
export function MessageForm({ change: c, me, label }: { change: SiteChangeView; me: PersonId; label: string }) {
  const demo = useDemo();
  const [text, setText] = useState("");
  const p = usePaused(() => setText(""));
  const id = useId();
  const sendRef = useRef<HTMLButtonElement>(null);
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (p.busy) return;
        if (!text.trim()) return p.setError(SITE_CHANGE_PROBLEM_WORDS.text);
        const words = text;
        p.run(`Your message on ${c.what}`, sendRef.current, () => demo.messageSiteChange(c.id, words, me));
      }}
      noValidate
    >
      <label htmlFor={`${id}-text`} className="text-15 font-semibold">
        {label}
      </label>
      <div className="flex items-end gap-2">
        <textarea
          id={`${id}-text`}
          rows={2}
          value={text}
          maxLength={SITE_CHANGE_LIMITS.text}
          onChange={(e) => {
            setText(e.target.value);
            p.setError("");
          }}
          className="glass-field min-w-0 flex-1 px-3 py-2 text-17 leading-snug text-ink"
        />
        <button ref={sendRef} type="submit" className="btn btn-primary min-h-11 px-4" aria-disabled={p.busy || undefined}>
          Send
        </button>
      </div>
      {p.error && (
        <p role="alert" className="late-text text-15">
          {p.error}
        </p>
      )}
    </form>
  );
}
