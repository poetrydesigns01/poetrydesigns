/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Empty, Icon } from "@/components/admin/glass-kit";
import { viewerIdOf } from "@/components/register/project-switch";
import { useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm, useSeesMoney } from "@/lib/demo-store";
import type { PersonId, ProjectId, StaffRole } from "@/lib/firm-data";
import { formatTime } from "@/lib/format";
import { changeAnchor, PROJECT_HREF } from "@/lib/project-routes";
import type { SiteChangeAction, SiteChangeView } from "@/lib/site-changes";
import { CancelForm, CloseForm, ConfirmForm, CostForm, LinkForm, MessageForm, NotReceivedForm, ReviseForm } from "./change-actions";
import { ChangePhoto, dayOf, HoldLine, StepList, useHash } from "./change-bits";

// A house's client changes on site (/staff/projects/<id>/changes, Poetry 12 Dec), open first:
// what the client asked for and where (with her photo), the stage it holds, where it stands,
// the days it has held the stage at her request (the customer delay counter), its steps, the
// staff's messages, and the viewer's own next step from the lib (maySiteChange): the architect
// closes it with no change, posts the summary and cost, and uploads the revised drawing; BD may
// close it after a call; procurement or accounts record the payment link and confirm the money;
// once she approved, the admin, the Business Head or the Project Head may cancel it with a note
// until she marks it paid (she never paid, or changed her mind); after that procurement confirms
// the money or sends it back to her as not received;
// the site asks the architect. The site reads only the site's words and steps: no amount, no
// payment step, no summary of the cost. "#change-<id>" (a Today row) opens and rings that one.

/** The forms a viewer may open, in the order the buttons stand. */
const FORM_ACTIONS: { action: Exclude<SiteChangeAction, "withdraw" | "decide" | "pay" | "message">; label: string; primary?: boolean }[] = [
  { action: "cost", label: "Post summary and cost", primary: true },
  { action: "revise", label: "Upload revised drawing", primary: true },
  { action: "link", label: "Payment link sent", primary: true },
  { action: "confirm", label: "Confirm payment", primary: true },
  { action: "not-received", label: "Payment not received" },
  { action: "close", label: "Close, no change" },
  { action: "cancel", label: "Cancel the change" },
];

/** What the message box asks, by who is writing. */
function messageLabel(role: StaffRole): string {
  if (role === "site") return "Ask the architect";
  if (role === "architect") return "Answer the site";
  return "Write to the team";
}

export function ProjectChanges({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const demo = useDemo();
  const role = useStaffRole();
  const money = useSeesMoney();
  const hash = useHash();
  const [form, setForm] = useState<{ id: string; action: SiteChangeAction } | null>(null);
  const me = viewerIdOf(role, demo.session);
  const changes = firm.siteChanges(projectId);
  const focusId = changes.find((c) => changeAnchor(c.id) === hash)?.id ?? null;

  // A link to one change: bring it into view once it is drawn.
  useEffect(() => {
    if (focusId) document.getElementById(changeAnchor(focusId))?.scrollIntoView({ block: "start" });
  }, [focusId]);

  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const open = changes.filter((c) => c.open).length;
  const delay = firm.customerDelay(projectId);

  return (
    <div className="grid gap-4">
      <section className="glass flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 sm:p-5" aria-label="Client changes">
        <div className="grid gap-0.5">
          <h2 className="text-22 font-semibold text-ink">Client changes</h2>
          <p className="text-15 text-ink-soft">{role === "site" ? "Work at a stage waits while its change is open" : "Asked by the client on site"}</p>
        </div>
        <span className="flex flex-wrap items-center gap-1.5">
          {open > 0 ? <StatusChip tone="late">{`${open} open`}</StatusChip> : <StatusChip tone="done">None open</StatusChip>}
          <span className={`glass-chip ${delay.days > 0 ? "chip-late" : ""}`}>{delay.words}</span>
        </span>
      </section>

      {changes.length === 0 ? (
        <section className="glass p-4">
          <Empty>No client changes yet</Empty>
        </section>
      ) : (
        <ol className="grid gap-3" aria-label="Changes, open first">
          {changes.map((c) => (
            <ChangeCard
              key={c.id}
              change={c}
              me={me}
              role={role}
              money={money}
              focused={focusId === c.id}
              form={form?.id === c.id ? form.action : null}
              onForm={(action) => setForm(action ? { id: c.id, action } : null)}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function ChangeCard({
  change: c,
  me,
  role,
  money,
  focused,
  form,
  onForm,
}: {
  change: SiteChangeView;
  me: PersonId;
  role: StaffRole;
  /** The viewer sees amounts (never the site). */
  money: boolean;
  focused: boolean;
  /** The form open on this change, if any. */
  form: SiteChangeAction | null;
  onForm: (action: SiteChangeAction | null) => void;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const site = role === "site" || !money;
  const may = (action: SiteChangeAction) => !!me && demo.maySiteChange(c.id, action, me);
  const actions = FORM_ACTIONS.filter((a) => may(a.action));
  const status = site ? c.siteWords : c.staffWords;
  const tone = site ? (c.engineerTone === "late" ? "late" : "done") : c.tone;
  // While the client holds the stage the hold line says the days; after, the counter stays as a chip.
  const counter = c.holdDays > 0 && c.holdBy !== "customer" ? `Customer delay · ${c.holdDays === 1 ? "1 day" : `${c.holdDays} days`}` : "";
  const sheets = (c.revised?.drawingIds ?? []).map((id) => firm.drawing(id)?.sheet ?? id);
  const close = () => onForm(null);
  const formProps = { change: c, me, onClose: close };

  return (
    <li
      id={changeAnchor(c.id)}
      className={`glass grid scroll-mt-24 gap-3 p-4 sm:p-5 ${focused ? "ring-2 ring-laterite/60" : ""}`}
      aria-label={`${c.what}, ${status}`}
    >
      <div className="flex items-start gap-3">
        {c.photo && <ChangePhoto photo={c.photo} caption={`${c.raisedByName}'s photo, ${c.where}`} className="w-20 sm:w-28" />}
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="text-17 font-semibold leading-snug text-ink">{c.what}</p>
          <p className="text-15 text-ink">{c.where}</p>
          <p className="text-13 text-ink-soft">
            {c.stageName} · {c.work} · asked by {c.raisedByName}, {dayOf(c.raisedAt)}
          </p>
        </div>
      </div>

      <div className="grid gap-1.5">
        <p className="flex flex-wrap items-center gap-1.5">
          <StatusChip tone={tone}>{status}</StatusChip>
          {counter && <span className="glass-chip chip-late">{counter}</span>}
        </p>
        <HoldLine words={c.holdWords} holding={c.open} />
      </div>

      {!site && c.summary && (
        <div className="glass-inner grid gap-1 p-3">
          <p className="lettering text-ink-soft">Summary for the client</p>
          <p className="text-15 leading-snug text-ink">{c.summary}</p>
          {c.amountWords && <p className="figure text-15 font-semibold text-ink">{c.amountWords}</p>}
          {c.decisionNote && <p className="text-13 text-ink-soft">{c.raisedByFirst}: {c.decisionNote}</p>}
        </div>
      )}
      {!site && (c.link || c.paid || c.confirmed) && (
        <ul className="grid gap-0.5 text-15 text-ink">
          {c.link && (
            <li>
              Link sent by {c.link.viaWords}, {dayOf(c.link.at)} · {c.link.byName}
              {c.link.note ? ` · ${c.link.note}` : ""}
            </li>
          )}
          {c.paid && (
            <li>
              Marked paid by {c.raisedByFirst}, {dayOf(c.paid.at)}
              {c.paid.ref ? ` · ${c.paid.ref}` : ""}
            </li>
          )}
          {c.confirmed && (
            <li>
              Confirmed by {c.confirmed.byName}: money in {dayOf(c.confirmed.on)}
              {c.confirmed.ref ? ` · ${c.confirmed.ref}` : ""}
            </li>
          )}
        </ul>
      )}
      {c.revised && (
        <div className="glass-inner grid gap-1.5 p-3">
          <p className="lettering text-ink-soft">
            Revised by {c.revised.byName}, {dayOf(c.revised.at)}
          </p>
          <p className="text-15 leading-snug text-ink">{c.revised.note}</p>
          {(c.revised.files.length > 0 || sheets.length > 0) && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Revised files">
              {[...sheets, ...c.revised.files].map((f) => (
                <li key={f} className="glass-chip gap-1.5">
                  <Icon name="file" className="size-3.5" />
                  {f}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {c.closedInfo && (
        <div className="grid gap-0.5">
          <p className="text-15 text-ink">{c.closedInfo.words}</p>
          {c.closedInfo.note && <p className="text-15 text-ink-soft">{c.closedInfo.note}</p>}
        </div>
      )}

      <details className="group" open={c.open || focused || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-15 font-semibold text-ink [&::-webkit-details-marker]:hidden">
          <svg viewBox="0 0 20 20" className="size-4 text-ink-soft transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
            <path d="M8 5l5 5-5 5" />
          </svg>
          Steps
        </summary>
        <div className="pt-1 pl-6">
          <StepList steps={site ? c.siteSteps : c.steps} label={`Steps of ${c.what}`} />
        </div>
      </details>

      <Messages change={c} me={me} role={role} />

      {actions.length > 0 && !form && (
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => (
            <button key={a.action} type="button" className={`btn ${a.primary ? "btn-primary" : "btn-glass"} min-h-11 px-4 text-15`} onClick={() => onForm(a.action)}>
              {a.action === "link" && c.link ? "Send the link again" : a.action === "cost" && c.amount !== null ? "Post a new cost" : a.label}
            </button>
          ))}
        </div>
      )}
      {form === "close" && <CloseForm {...formProps} />}
      {form === "cancel" && <CancelForm {...formProps} />}
      {form === "cost" && <CostForm {...formProps} />}
      {form === "revise" && <ReviseForm {...formProps} />}
      {form === "link" && <LinkForm {...formProps} />}
      {form === "confirm" && <ConfirmForm {...formProps} />}
      {form === "not-received" && <NotReceivedForm {...formProps} />}

      <p className="flex flex-wrap gap-x-4">
        <Link href={PROJECT_HREF.stage(c.projectId, c.n)} className="link inline-flex min-h-11 items-center gap-1.5 text-15 text-ink">
          Open {c.stageName.toLowerCase()}
          <Icon name="arrow" className="size-4" />
        </Link>
      </p>
    </li>
  );
}

/** The staff's messages on a change, oldest first, and the box to write one. Never shown to the client. */
function Messages({ change: c, me, role }: { change: SiteChangeView; me: PersonId; role: StaffRole }) {
  const demo = useDemo();
  const mayWrite = !!me && demo.maySiteChange(c.id, "message", me);
  // Seeing the messages marks them read, so "Vikram answered on the change" leaves Today; each
  // new message while the page is open does too. Only recorded when someone else wrote since.
  const lastId = c.messages[c.messages.length - 1]?.id;
  const markRead = useEffectEvent(() => {
    if (me) demo.readSiteChange(c.id, me);
  });
  useEffect(() => {
    if (lastId) markRead();
  }, [c.id, me, lastId]);
  if (c.messages.length === 0 && !mayWrite) return null;
  return (
    <section className="grid gap-2" aria-label="Messages">
      {c.messages.length > 0 && (
        <ol className="grid gap-1.5">
          {c.messages.map((m) => (
            <li key={m.id} className={`glass-inner grid gap-0.5 px-3 py-2 ${m.by === me ? "ml-6 bg-white/60" : "mr-6"}`}>
              <p className="text-13 text-ink-soft">
                <span className="font-semibold text-ink">{m.by === me ? "You" : m.byName}</span>
                {" · "}
                {m.side === "site" ? "Site" : m.side === "architect" ? "Architect" : "Office"}
                {" · "}
                {dayOf(m.at)} {formatTime(m.at)}
              </p>
              <p className="text-15 whitespace-pre-wrap text-ink">{m.text}</p>
            </li>
          ))}
        </ol>
      )}
      {mayWrite && <MessageForm change={c} me={me} label={messageLabel(role)} />}
    </section>
  );
}
