/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Count, Initials, Panel } from "@/components/admin/glass-kit";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { clientPhase } from "@/lib/clean-start";
import { CLIENT_DETAIL_WORDS, isNewClient } from "@/lib/client-start";
import { TEAM_CONFIRM_PROBLEM_WORDS, useDemo, useFirm } from "@/lib/demo-store";
import { isSiteEngineer, type Person, type PersonId, type ProjectId, type TeamField } from "@/lib/firm-data";
import { buyersOf } from "@/lib/onboard-suggest";
import { postFirst } from "@/lib/posts";
import { CLIENT_DETAILS_ANCHOR, DESIGN_MEETING_ANCHOR, DOCUMENTS_ANCHOR, TEAM_SUGGESTED_ANCHOR } from "@/lib/project-routes";
import { projectClients } from "./client-sign-in";
import { MeetingActions } from "./onboard-rows";
import { useLocationHash } from "./stage-requests";
import { useProjectViewer } from "./viewer";

// A new client's first days, on the staff project page (the five onboarding changes):
// - Team suggested: the team the portal picked when the workspace opened before step 4. The Head
//   Architect (or the admin) confirms it as it is or changes it here; everyone else reads who
//   confirms it. Gone once confirmed.
// - First design meeting: the time the client asked for, with Confirm or Pick another time for
//   the Project Head, the point of contact and the admin.
// - Documents: what the client has sent (file names, sizes, days) and what is still needed.
// - Client details: what the client confirmed or changed ("Phone updated by the client, 12 Dec").
// Each panel shows only when there is something to show, so the sample's houses look as before.

/** Brings the panel into view when the address points at it (the panels draw after the tab's records are read). */
function useAnchor(anchor: string, shown: boolean) {
  const hash = useLocationHash();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shown && hash === anchor) box.current?.scrollIntoView({ block: "start" });
  }, [hash, anchor, shown]);
  return box;
}

const half = (n: number) => Number.isFinite(n) && n >= 0 && Math.round(n * 2) === n * 2;

/** A short number box for hours, in half hours. */
function HoursInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={0.5}
        aria-label={label}
        className={`${field} figure max-w-32`}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
      />
      <span className="text-15 text-ink-soft">hours</span>
    </span>
  );
}

function PersonSelect({
  value,
  onChange,
  options,
  none,
}: {
  value: string;
  onChange: (v: PersonId | "") => void;
  options: Person[];
  none: string;
}) {
  return (
    <select className={field} value={value} onChange={(e) => onChange(e.target.value as PersonId | "")}>
      <option value="">{none}</option>
      {options.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

/** "Team suggested": confirm or change the team picked when the workspace opened without step 4. */
export function TeamSuggestedPanel({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const s = firm.teamSuggestion(projectId);
  // The same rule as the Today row (teamsToConfirm): a handed-over house has no team to confirm.
  const shown = s?.state === "suggested" && firm.project(projectId)?.phase !== "handed-over";
  const box = useAnchor(TEAM_SUGGESTED_ANCHOR, shown);
  if (!s || !shown) return null;
  return (
    <div ref={box} id={TEAM_SUGGESTED_ANCHOR} className="scroll-mt-28">
      <TeamSuggestedBody projectId={projectId} />
    </div>
  );
}

function TeamSuggestedBody({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const viewer = useProjectViewer();
  const s = firm.teamSuggestion(projectId);
  const p = firm.project(projectId);
  const may = !!s && demo.mayConfirmTeam(projectId, viewer.id);

  const [poc, setPoc] = useState<PersonId | "">(p?.team.poc ?? "");
  const [head, setHead] = useState<PersonId | "">(p?.team.head ?? "");
  const [engineer, setEngineer] = useState<PersonId | "">(p?.team.engineers[0] ?? "");
  const [siteManager, setSiteManager] = useState<PersonId | "">(p?.team.manager ?? "");
  const [procurement, setProcurement] = useState<PersonId | "">(p?.team.procurement[0] ?? "");
  const [architects, setArchitects] = useState<PersonId[]>(p?.team.architects ?? []);
  const [before, setBefore] = useState<number>(p?.credits?.before ?? s?.credits.before ?? 0);
  const [during, setDuring] = useState<number>(p?.credits?.during ?? s?.credits.during ?? 0);
  const [error, setError] = useState("");

  if (!s || !p) return null;
  const confirmer = postFirst(firm, "headArchitect");

  // Everyone but the Head Architect and the admin: who confirms it, and nothing to press.
  if (!may) {
    return (
      <Panel title="Team suggested" aside={<StatusChip tone="waiting">To confirm</StatusChip>}>
        <p className="px-1 text-15 text-ink-soft">{confirmer} confirms the team.</p>
      </Panel>
    );
  }

  const active = (role: Person["role"], seniorOnly = false) =>
    firm.people.filter((x) => x.role === role && x.active && (!seniorOnly || x.senior));
  // Whoever is chosen now stays in the list even if the list would leave them out.
  const withChosen = (list: Person[], id: string) => {
    const chosen = id ? firm.person(id as PersonId) : undefined;
    return chosen && !list.some((x) => x.id === chosen.id) ? [chosen, ...list] : list;
  };
  const titleOf = (id: string) => (id ? firm.person(id as PersonId)?.title : undefined);
  // The reason shows while the pick is still the suggested one; a changed pick shows its title.
  const hint = (f: TeamField, now: string, suggested: string) => (now && now === suggested ? s.reasons[f] : titleOf(now));
  const hoursSame = before === s.credits.before && during === s.credits.during;
  const changed =
    poc !== p.team.poc ||
    head !== p.team.head ||
    engineer !== (p.team.engineers[0] ?? "") ||
    siteManager !== (p.team.manager ?? "") ||
    procurement !== (p.team.procurement[0] ?? "") ||
    architects.length !== p.team.architects.length ||
    architects.some((a) => !p.team.architects.includes(a)) ||
    before !== (p.credits?.before ?? 0) ||
    during !== (p.credits?.during ?? 0);

  // The form edits only the first engineer and buyer: anyone else already on the house stays.
  const keepRest = (pick: PersonId | "", now: PersonId[]): PersonId[] =>
    pick === (now[0] ?? "") ? now : pick ? [pick, ...now.slice(1).filter((x) => x !== pick)] : now.slice(1);
  const confirm = (event: MouseEvent<HTMLButtonElement>) => {
    if (pause.pending !== null) return;
    if (!poc) return setError(TEAM_CONFIRM_PROBLEM_WORDS.poc);
    if (!head) return setError(TEAM_CONFIRM_PROBLEM_WORDS.head);
    if (!half(before) || !half(during)) return setError(TEAM_CONFIRM_PROBLEM_WORDS.hours);
    setError("");
    const { confirmTeam } = demo;
    const me = viewer.id;
    pause.start({
      what: changed ? `Team for ${p.name}, changed and confirmed` : `Team for ${p.name}, confirmed`,
      origin: event.currentTarget,
      commit: () => {
        const r = confirmTeam(
          projectId,
          {
            poc,
            head,
            architects,
            engineers: keepRest(engineer, p.team.engineers),
            ...(siteManager ? { manager: siteManager } : {}),
            procurement: keepRest(procurement, p.team.procurement),
            credits: { before, during },
          },
          me,
        );
        if (!r.ok) setError(TEAM_CONFIRM_PROBLEM_WORDS[r.reason]);
      },
    });
  };

  return (
    <Panel title="Team suggested" strong aside={<StatusChip tone="waiting">To confirm</StatusChip>}>
      <div className="grid gap-5 px-1">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Point of contact" hint={hint("poc", poc, s.team.poc)}>
            <PersonSelect value={poc} onChange={setPoc} options={withChosen(active("bd"), poc)} none="Choose a person" />
          </Field>
          <Field label="Project Head" hint={hint("head", head, s.team.head) ?? "Senior architects only"}>
            <PersonSelect value={head} onChange={setHead} options={withChosen(active("architect", true), head)} none="Choose a person" />
          </Field>
          <Field label="Project Manager" hint={hint("manager", siteManager, s.team.manager ?? "")}>
            <PersonSelect
              value={siteManager}
              onChange={setSiteManager}
              options={withChosen(active("site").filter((x) => firm.isProjectManager(x.id)), siteManager)}
              none="Not chosen yet"
            />
          </Field>
          <Field label="Site engineer" hint={hint("engineers", engineer, s.team.engineers[0] ?? "")}>
            <PersonSelect value={engineer} onChange={setEngineer} options={withChosen(active("site").filter((x) => isSiteEngineer(x)), engineer)} none="Not chosen yet" />
          </Field>
          <Field label="Procurement" hint={hint("procurement", procurement, s.team.procurement[0] ?? "")}>
            <PersonSelect value={procurement} onChange={setProcurement} options={withChosen(buyersOf(firm), procurement)} none="Not chosen yet" />
          </Field>
        </div>
        <ChipGroup label="Architects">
          {active("architect").map((x) => (
            <Chip
              key={x.id}
              pressed={architects.includes(x.id)}
              onClick={() => setArchitects(architects.includes(x.id) ? architects.filter((a) => a !== x.id) : [...architects, x.id])}
            >
              {x.name}
            </Chip>
          ))}
        </ChipGroup>
        <fieldset className="grid min-w-0 gap-2">
          <legend className="text-15 font-semibold">Advisory hours</legend>
          {hoursSame && s.reasons.hours && <p className="text-15 text-ink-soft">{s.reasons.hours}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Before construction">
              <HoursInput value={before} onChange={setBefore} label="Before construction" />
            </Field>
            <Field label="During construction">
              <HoursInput value={during} onChange={setDuring} label="During construction" />
            </Field>
          </div>
        </fieldset>
        {error && (
          <p className="late-text text-15" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="btn btn-primary justify-self-start"
          aria-disabled={pause.pending !== null ? true : undefined}
          onClick={confirm}
        >
          {changed ? "Save and confirm" : "Confirm team"}
        </button>
      </div>
    </Panel>
  );
}

/** "First design meeting": the time the client asked for, and the answer. */
export function DesignMeetingPanel({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const m = firm.designMeeting(projectId);
  const box = useAnchor(DESIGN_MEETING_ANCHOR, !!m);
  if (!m) return null;
  const confirmed = m.state === "confirmed";
  return (
    <div ref={box} id={DESIGN_MEETING_ANCHOR} className="scroll-mt-28">
      <Panel
        title="First design meeting"
        className="h-full"
        aside={<StatusChip tone={confirmed ? "done" : "waiting"}>{confirmed ? "Confirmed" : `With ${m.deciderFirst}`}</StatusChip>}
      >
        <div className="grid gap-3">
          <div className="glass-inner grid gap-0.5 px-3 py-3">
            <span className="figure text-17 font-semibold text-ink">{m.slotWords}</span>
            <span className="text-13 text-ink-soft">
              {confirmed
                ? m.moved
                  ? `${m.modeWords} · New time`
                  : m.modeWords
                : m.lapsed
                  ? `Time passed · Pick another`
                  : `${m.modeWords} · Asked by ${m.clientFirst}`}
            </span>
          </div>
          <MeetingActions projectId={projectId} me={viewer.id} className="px-1 pb-0" />
        </div>
      </Panel>
    </div>
  );
}

/** "Documents": what the client sent, and what is still needed. Shown for a new client's house, or once anything arrived. */
export function DocumentsPanel({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  const docs = firm.documentsFor(projectId, viewer.id);
  const isNew = !!p && projectClients(firm, projectId).some((c) => isNewClient(firm, p, c.id));
  const shown = !!docs && (docs.received.length > 0 || isNew);
  const box = useAnchor(DOCUMENTS_ANCHOR, shown);
  if (!docs || !shown) return null;
  return (
    <div ref={box} id={DOCUMENTS_ANCHOR} className="scroll-mt-28">
      <Panel
        title="Documents"
        className="h-full"
        aside={
          <StatusChip tone={docs.complete ? "done" : "waiting"}>
            {docs.complete ? "All received" : `${docs.requiredDone} of ${docs.requiredCount}`}
          </StatusChip>
        }
      >
        <div className="grid gap-3">
          {docs.received.length > 0 && (
            <ul className="grid gap-1" aria-label="Received">
              {docs.received.map((d) => (
                <li key={d.item.id} className="glass-row grid gap-1.5 px-3 py-2.5">
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-15 font-semibold">{d.item.name}</span>
                    <Count n={d.files.length} tone="done" />
                  </span>
                  <ul className="grid gap-1">
                    {d.files.map((file) => (
                      <li key={file.id} className="flex min-w-0 items-center gap-2.5">
                        {file.thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={file.thumb} alt="" className="size-10 shrink-0 rounded-lg object-cover" decoding="async" />
                        ) : (
                          <span aria-hidden className="glass-inner grid size-10 shrink-0 place-items-center text-13 text-ink-soft">
                            {file.isImage ? "IMG" : "PDF"}
                          </span>
                        )}
                        <span className="grid min-w-0">
                          <span className="truncate text-15 text-ink">{file.name}</span>
                          <span className="text-13 text-ink-soft">
                            {file.sizeWords} · {file.dayWords}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          {docs.stillNeeded.length > 0 && (
            <div className="grid gap-1.5 px-1">
              <p className="lettering text-ink-soft">Still needed</p>
              <ul className="flex flex-wrap gap-1.5">
                {docs.stillNeeded.map((d) => (
                  <li key={d.item.id} className="glass-chip chip-waiting">
                    {d.item.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

/**
 * The architect's project screen (the stages and photos, not the overview): the suggested team
 * for whoever may confirm it (the Head Architect, the admin), and, while the house is in
 * design, the first design meeting and the client's documents. Nothing when none applies, so a
 * house being built reads as before.
 */
export function ArchitectStartPanels({ projectId }: { projectId: ProjectId }): ReactNode {
  const firm = useFirm();
  const demo = useDemo();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const team = firm.teamSuggestion(projectId)?.state === "suggested" && p.phase !== "handed-over" && demo.mayConfirmTeam(projectId, viewer.id);
  const design = clientPhase(p) === "design";
  const docs = design ? firm.documentsFor(projectId, viewer.id) : null;
  const meeting = design && !!firm.designMeeting(projectId);
  const documents = !!docs && (docs.received.length > 0 || projectClients(firm, projectId).some((c) => isNewClient(firm, p, c.id)));
  if (!team && !meeting && !documents) return null;
  return (
    <div className="grid gap-5 @container">
      {team && <TeamSuggestedPanel projectId={projectId} />}
      {(meeting || documents) && (
        <div className="grid items-start gap-5 @2xl:grid-cols-2">
          {meeting && <DesignMeetingPanel projectId={projectId} />}
          {documents && <DocumentsPanel projectId={projectId} />}
        </div>
      )}
    </div>
  );
}

/** "Client details": what the client confirmed or changed, newest first. */
export function ClientDetailsPanel({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const notes = firm.clientDetailNotes(projectId);
  const box = useAnchor(CLIENT_DETAILS_ANCHOR, notes.length > 0);
  if (notes.length === 0) return null;
  return (
    <div ref={box} id={CLIENT_DETAILS_ANCHOR} className="scroll-mt-28">
      <Panel title="Client details" className="h-full">
        <ul className="grid gap-1">
          {notes.slice(0, 6).map((n, i) => (
            <li key={`${n.at}-${n.field ?? n.kind}-${i}`} className="glass-row flex items-center gap-3 px-3 py-2.5">
              <Initials name={firm.person(n.personId)?.name ?? n.first} />
              <span className="grid min-w-0">
                <span className="text-15 text-ink">{n.words}</span>
                {n.kind === "changed" && n.to !== undefined && (
                  <span className="truncate text-13 text-ink-soft">
                    {n.field ? `${CLIENT_DETAIL_WORDS[n.field]}: ` : ""}
                    {n.to}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/** The new-client panels after the contract and team: the meeting, the documents, the details. Nothing when none has anything. */
export function NewClientPanels({ projectId }: { projectId: ProjectId }): ReactNode {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  const docs = firm.documentsFor(projectId, viewer.id);
  const any =
    !!firm.designMeeting(projectId) ||
    firm.clientDetailNotes(projectId).length > 0 ||
    (!!docs && (docs.received.length > 0 || (!!p && projectClients(firm, projectId).some((c) => isNewClient(firm, p, c.id)))));
  if (!any) return null;
  return (
    <div className="grid items-start gap-5 @2xl:grid-cols-2">
      <DesignMeetingPanel projectId={projectId} />
      <DocumentsPanel projectId={projectId} />
      <ClientDetailsPanel projectId={projectId} />
    </div>
  );
}
