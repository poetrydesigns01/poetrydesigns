/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { field } from "@/components/register/chips";
import { dated, Panel, rowBtn } from "@/components/architect/glass-ui";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { arrivedWords, DESK_HREF } from "@/lib/desk";
import { useDemo, useFirm, useStoreReady } from "@/lib/demo-store";
import { formatDate, inr } from "@/lib/format";
import {
  ASSET_WORDS,
  CAPTURE_WORDS,
  FACING_WORDS,
  LEAD_CONTACT_WORDS,
  ONBOARDING,
  PRODUCT_WORDS,
  PROSPECT_LEVELS,
  SERVICE_WORDS,
  UNDER_DISCUSSION,
  type ProspectStep,
  type ProspectView,
} from "@/lib/prospects";
import { useTabTitle } from "@/components/shared/tab-title";
import { MissingRecord } from "./bd-ui";
import { budgetWords } from "./bd-words";
import { EditEnquiry } from "./edit-enquiry";
import { AssignLead, LogContact } from "./lead-actions";
import { SourceChip, SourceIcon } from "./lead-source";
import { IdleChip, ProspectActions, useActor, useMe } from "./prospect-bits";

// One prospect: the enquiry as taken (and where the lead came from), and where the discussion
// stands, with contact, the level, the sign-up and dropping at the side. Whoever holds it, or
// the Business Head, logs a call, a message or a meeting: the first one ends "new lead". The
// Business Head gives a new lead to an executive here too. A dropped lead of one's own can be
// reopened.

function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`glass-inner grid min-w-0 content-start gap-0.5 px-3 py-2.5 ${wide ? "col-span-2" : ""}`}>
      <dt className="lettering truncate text-ink-soft">{label}</dt>
      <dd className="min-w-0 text-15 text-ink wrap-anywhere">{children}</dd>
    </div>
  );
}

/** What a step of a lead's history says, in a few words. */
function stepWords(step: ProspectStep, first: (id: string | undefined) => string): string {
  switch (step.kind) {
    case "registered":
      return "Enquiry taken";
    case "reassigned":
      return `Given to ${first(step.to)}`;
    case "contacted":
      return LEAD_CONTACT_WORDS[step.how ?? "call"];
    case "level":
      return `Moved to ${PROSPECT_LEVELS[step.level ?? 0].label}`;
    case "dropped":
      return "Dropped";
    case "reopened":
      return "Reopened";
    case "converted":
      return "Signed up";
    default:
      return "Details changed";
  }
}

/**
 * Reaching the lead: the number to call, and the contact logged afterwards (called, messaged or
 * met), by its holder or the Business Head. On a new lead the Business Head can give it away.
 */
function ContactPanel({ p }: { p: ProspectView }) {
  const firm = useFirm();
  const meId = useMe();
  const may = firm.canContactLead(p.id, meId);
  const last = [...p.history].reverse().find((step) => step.kind === "contacted");
  // What was said, kept with the contact logged next (optional).
  const [note, setNote] = useState("");
  const noteId = useId();
  return (
    <Panel title="Contact" aside={p.isNew ? <span className="glass-chip chip-waiting">New lead</span> : undefined}>
      <div className="grid gap-3 px-1">
        <a href={`tel:${p.phone.replace(/\s/g, "")}`} className={`${rowBtn} justify-self-start`}>
          <SourceIcon source="phone" />
          <span className="figure">{p.phone}</span>
        </a>
        {may && (
          <>
            <div>
              <label htmlFor={noteId} className="text-15 font-semibold text-ink">
                Note <span className="font-normal text-ink-soft">(optional)</span>
              </label>
              <input id={noteId} type="text" autoComplete="off" className={`${field} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div role="group" aria-label="Log a contact" className="flex flex-wrap gap-2">
              <LogContact prospectId={p.id} owner={p.owner} how="call" note={note} onLogged={() => setNote("")} />
              <LogContact prospectId={p.id} owner={p.owner} how="message" note={note} onLogged={() => setNote("")} />
              <LogContact prospectId={p.id} owner={p.owner} how="visit" note={note} onLogged={() => setNote("")} />
            </div>
          </>
        )}
        <p className="text-13 text-ink-soft">
          {last
            ? `${LEAD_CONTACT_WORDS[last.how ?? "call"]} · ${arrivedWords(last.at)} · ${firm.person(last.by)?.first ?? last.by}`
            : `Came in ${arrivedWords(p.registeredAt)} · no contact yet`}
        </p>
        {p.isNew && (
          <div className="grid grid-cols-[auto] justify-start gap-2 empty:hidden">
            <AssignLead prospectId={p.id} owner={p.owner} />
          </div>
        )}
      </div>
    </Panel>
  );
}

/** A lead by its address: any enquiry this tab holds, else a plain "not found" card. */
export function ProspectPage({ id }: { id: string }) {
  const firm = useFirm();
  const ready = useStoreReady();
  const p = firm.prospect(id);
  useTabTitle(p?.owner, UNDER_DISCUSSION);
  // Before the tab's own records are read, an enquiry taken in this tab is not known yet: wait.
  if (!ready) return null;
  if (!p)
    return (
      <MissingRecord
        place={UNDER_DISCUSSION}
        words="No enquiry at this address"
        back={{ label: `Back to ${UNDER_DISCUSSION}`, href: DESK_HREF.prospects }}
      />
    );
  return <Prospect p={p} />;
}

function Prospect({ p }: { p: ProspectView }) {
  const firm = useFirm();
  const demo = useDemo();
  const meId = useMe();
  const actor = useActor();
  const pause = usePause();

  const advisor = firm.person(p.advisor);
  const mine = p.advisor === meId;
  const first = (personId: string | undefined) => (personId ? (firm.people.find((x) => x.id === personId)?.first ?? personId) : "someone");
  const history = [...p.history].reverse();

  return (
    <>
      <StaffBoard
        place={UNDER_DISCUSSION}
        headline={p.owner}
        state={p.status === "active" ? `${p.levelLabel}, ${p.levelName}` : p.statusWords}
        back={{ label: `Back to ${UNDER_DISCUSSION}`, href: DESK_HREF.prospects }}
        chip={false}
      />

      <div className="mt-6 grid items-start gap-4 lg:mt-8 min-[1200px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-4">
          <Panel title="Enquiry" aside={<SourceChip source={p.source} />}>
            {/* Only what was given: an enquiry taken short leaves the plot and the home for later (step 1). */}
            <dl className="grid grid-cols-2 gap-2 md:grid-cols-3">
              <Fact label="Phone">
                <a href={`tel:${p.phone.replace(/\s/g, "")}`} className="link figure">
                  {p.phone}
                </a>
              </Fact>
              {p.email && <Fact label="Email">{p.email}</Fact>}
              {p.occupation && <Fact label="Occupation">{p.occupation}</Fact>}
              {p.locality && <Fact label="Locality">{p.locality}</Fact>}
              {(p.layoutName || p.plotNo) && (
                <Fact label="Layout">{[p.layoutName, p.plotNo ? `Plot ${p.plotNo}` : ""].filter(Boolean).join(", ")}</Fact>
              )}
              {(p.plotDimensions || p.plotArea > 0) && (
                <Fact label="Plot">
                  <span className="figure">
                    {[p.plotDimensions, p.plotArea > 0 ? `${p.plotArea.toLocaleString("en-IN")} sq ft` : ""].filter(Boolean).join(" · ")}
                  </span>
                </Fact>
              )}
              {p.facing && <Fact label="Facing">{FACING_WORDS[p.facing]}</Fact>}
              {p.bedrooms > 0 && (
                <Fact label="Bedrooms">
                  <span className="figure">{p.bedrooms} BHK</span>
                </Fact>
              )}
              {p.familySize > 0 && (
                <Fact label="Family">
                  <span className="figure">{p.familySize}</span>
                </Fact>
              )}
              {p.carParks > 0 && (
                <Fact label="Car parks">
                  <span className="figure">{p.carParks}</span>
                </Fact>
              )}
              {p.budget > 0 && (
                <Fact label="Budget">
                  <span className="figure" title={inr(p.budget)}>
                    {budgetWords(p.budget)}
                  </span>
                </Fact>
              )}
              {p.startBy && <Fact label="Start">{formatDate(p.startBy).replace(/^\d+\s/, "")}</Fact>}
              <Fact label="Service">{SERVICE_WORDS[p.service]}</Fact>
              <Fact label="Asset">{ASSET_WORDS[p.assetClass]}</Fact>
              <Fact label="Product">{PRODUCT_WORDS[p.product]}</Fact>
              <Fact label="Source">{p.sourceWords}</Fact>
              {p.referredBy && <Fact label="Referred by">{p.referredBy}</Fact>}
              <Fact label="Taken">{CAPTURE_WORDS[p.capture]}</Fact>
              <Fact label="Enquired">{formatDate(p.enquiredOn)}</Fact>
              {p.dob ? <Fact label="Date of birth">{formatDate(p.dob)}</Fact> : null}
            </dl>
            <div className="grid px-1 pt-3">
              <EditEnquiry p={p} />
            </div>
          </Panel>

          <Panel title="History">
            <ol className="grid gap-1">
              {history.map((step, i) => (
                <li key={`${step.kind}:${step.at}:${i}`} className="glass-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2">
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate text-15 text-ink">{stepWords(step, first)}</span>
                    {step.note && <span className="truncate text-13 text-ink-soft">{step.note}</span>}
                  </span>
                  <span className="text-13 text-ink-soft">
                    {first(step.by)} · {dated(step.at)}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <aside className="grid gap-4 max-[1199px]:order-first">
          <section className="glass-dark grid gap-3 p-5" aria-label="Where it stands">
            <p className="lettering text-lime/75">{p.status === "converted" ? ONBOARDING : p.status === "dropped" ? `At ${p.levelLabel}` : p.levelLabel}</p>
            <p className="display text-22">{p.status === "active" ? p.levelName : p.statusWords}</p>
            <ol className="flex gap-1" aria-label={`${p.levelLabel} of ${PROSPECT_LEVELS.length - 1}`}>
              {PROSPECT_LEVELS.map((l) => (
                <li
                  key={l.level}
                  title={l.name}
                  className={`h-1.5 flex-1 rounded-full ${p.status === "converted" || l.level <= p.level ? "bg-lime" : "bg-lime/20"}`}
                />
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-2">
              {p.status === "active" && <IdleChip p={p} />}
              <span className="text-13 text-lime/75">
                {advisor?.name ?? p.advisor} · held to {formatDate(p.holdsUntil)}
              </span>
            </div>
          </section>

          {p.status === "active" && <ContactPanel p={p} />}

          {p.status === "active" && mine && (
            <Panel title="Move">
              <ProspectActions p={p} className="px-1" />
            </Panel>
          )}

          {p.status === "active" && !mine && (
            <p className="glass px-4 py-3 text-15 text-ink">{advisor?.first ?? "Another"}&apos;s lead</p>
          )}

          {p.status === "converted" && (
            <Panel title="Signed up">
              <div className="grid gap-3 px-1">
                {p.signUp && (
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <span className="figure text-22 text-ink">{inr(p.signUp.amount)}</span>
                    <span className="text-13 text-ink-soft">
                      {dated(p.signUp.on)} · {p.signUp.reference}
                    </span>
                  </p>
                )}
                {p.draftId && (
                  <Link href={DESK_HREF.onboard(p.draftId)} className={`${rowBtn} justify-self-start`}>
                    Open onboarding
                  </Link>
                )}
              </div>
            </Panel>
          )}

          {p.status === "dropped" && (
            <Panel title="Dropped">
              <p className="px-1 text-15 text-ink">{p.dropReason}</p>
              <p className="px-1 pt-1 text-13 text-ink-soft">{p.droppedAt ? dated(p.droppedAt) : ""}</p>
              {(mine || firm.isBusinessHead(meId)) && (
                <button
                  type="button"
                  className={`${rowBtn} mt-3 justify-self-start`}
                  aria-disabled={pause.pending !== null ? true : undefined}
                  onClick={(event) => {
                    if (pause.pending !== null) return;
                    const { reopenProspect } = demo;
                    pause.start({
                      what: `${p.owner}, reopened`,
                      origin: event.currentTarget,
                      commit: () => void reopenProspect(p.id, actor),
                    });
                  }}
                >
                  Reopen
                </button>
              )}
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
