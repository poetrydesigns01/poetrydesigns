/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { dated, IconArrow, IconCheck, IconSend, Panel } from "@/components/architect/glass-ui";
import { Icon } from "@/components/admin/glass-kit";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { draftCodeTaken, useDemo, useFirm, useStoreReady } from "@/lib/demo-store";
import { DRAWING_HREF, drawingAssignee } from "@/lib/drawing-schedule";
import { projectOfDraft, type DraftView } from "@/lib/firm";
import { templateOf, type DraftId, type PersonId } from "@/lib/firm-data";
import { suggestTeam } from "@/lib/onboard-suggest";
import { postFirst } from "@/lib/posts";
import { ONBOARDING } from "@/lib/prospects";
import { projectCode } from "@/lib/workflow-plan";
import { useTabTitle } from "@/components/shared/tab-title";
import { MissingRecord } from "./bd-ui";
import { firstNames } from "./bd-words";
import { ProjectInvites } from "./client-invites";
import { DiscardDraft } from "./discard-draft";
import { PlanPanel } from "./plan-panel";
import { useActor } from "./prospect-bits";
import {
  draftTitle,
  openedTitle,
  STEP_NAMES,
  StepAgreement,
  StepClient,
  StepEstimate,
  StepTeam,
  stepsDone,
  type StepNo,
  type StepProps,
} from "./draft-steps";

// One client's workspace being set up, in four steps shown as a stepper, each with one "Save
// and continue". With steps 1 to 3 saved (an owner named, the rate clear) the draft can be
// opened; the team (step 4) is optional, and without it the workspace opens with the suggested
// team for the Head Architect to confirm. In one go the project gets its code and its plan (from
// the signing week), the architects their drawing tasks from the project type's list, and each
// owner with an email a sign-in and an invite link, shown here as the shared invite card (Copy
// link, Share on WhatsApp, Email again) with its status.

const STEPS: StepNo[] = [1, 2, 3, 4];

/** Onboarding's list, where the way back goes. */
const ONBOARD_HREF = "/staff/bd/onboard";

const FORMS: Record<StepNo, (props: StepProps) => ReactNode> = {
  1: StepClient,
  2: StepEstimate,
  3: StepAgreement,
  4: StepTeam,
};

function Stepper({
  open,
  done,
  held,
  optional,
  onChoose,
}: {
  open: StepNo;
  done: Record<StepNo, boolean>;
  /** A step that waits for the rate's approval: drawn with a lock. */
  held?: StepNo;
  /** A step the workspace may open without (the team, once the agreement is in). */
  optional?: StepNo;
  onChoose: (n: StepNo) => void;
}) {
  return (
    <nav aria-label="Steps" className="glass p-2">
      <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {STEPS.map((n) => {
          const current = open === n;
          return (
            <li key={n} className="min-w-0">
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                onClick={() => onChoose(n)}
                className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left ${
                  current ? "bg-rosewood text-lime" : "text-ink hover:bg-white/55"
                }`}
              >
                {/* A saved agreement whose rate now waits for approval is drawn held, not done. */}
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-13 font-semibold ${
                    done[n] && held !== n
                      ? current
                        ? "bg-lime text-rosewood"
                        : "bg-kota text-lime"
                      : current
                        ? "border border-lime/60"
                        : "border border-ink/30"
                  }`}
                >
                  {held === n ? <Icon name="lock" className="size-3.5" /> : done[n] ? <IconCheck /> : n}
                </span>
                <span className="min-w-0 text-15 leading-tight">
                  {STEP_NAMES[n]}
                  {optional === n && !done[n] && (
                    <span className={`block text-13 ${current ? "text-lime/75" : "text-ink-soft"}`}>Optional</span>
                  )}
                  <span className="sr-only">{held === n ? ", held for the rate" : done[n] ? ", done" : ", to do"}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** "Vikram 7 · Ananya 8": how many drawings each architect draws, in the team's order. */
function byPerson(ids: PersonId[], first: (id: PersonId) => string): string {
  const counts = new Map<PersonId, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => `${first(id)} ${n}`).join(" · ");
}

/**
 * The architects' drawing tasks: before opening, how many the project type's list will
 * create and for whom; once open, how many were created, with a link to the project's drawings.
 */
function DrawingTasks({ draft }: { draft: DraftView }) {
  const firm = useFirm();
  const first = (id: PersonId) => firm.person(id)?.first ?? id;
  const register = draft.opened && draft.projectId ? firm.projectDrawings(draft.projectId) : null;
  if (draft.opened) {
    if (!register || !draft.projectId) return null;
    const ids = register.drawings.map((d) => d.by);
    const names = [...new Set(ids)].map(first);
    return (
      <div role="status" className="glass-inner flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
        <span className="figure text-32 leading-none text-ink">{ids.length}</span>
        <span className="grid min-w-40 flex-1 gap-0.5">
          <span className="text-15 font-semibold text-ink">
            Drawing tasks created{names.length === 1 ? ` for ${names[0]}` : ""}
          </span>
          <span className="text-13 text-ink-soft">
            {templateOf(register.category).name} list{names.length > 1 ? ` · ${byPerson(ids, first)}` : ""}
          </span>
        </span>
        <Link href={DRAWING_HREF.project(draft.projectId)} className="btn btn-glass min-h-11 gap-1.5 px-4 text-15 max-sm:w-full">
          Drawings <IconArrow />
        </Link>
      </div>
    );
  }
  const category = draft.step2?.category;
  // Without step 4 the workspace opens with the suggested team: its Project Head draws them.
  const head = draft.step4?.head ?? (draft.canOpen ? suggestTeam(firm, draft).head?.personId : undefined);
  if (!category) return null;
  const list = firm.drawingTemplate(category);
  const ids = head ? list.items.map((i) => drawingAssignee({ head, architects: draft.step4?.architects ?? [] }, i.discipline)) : [];
  return (
    <p className="text-15 text-ink-soft">
      Opening creates {list.items.length} drawing tasks
      {ids.length > 0 ? `: ${byPerson(ids, first)}` : ""}
    </p>
  );
}

/** The owners a draft names, each with the email (if any) that gets them a sign-in. */
function ownersOf(draft: DraftView): { name: string; email: string }[] {
  const s = draft.step1;
  if (!s) return [];
  if (s.owners?.length) return s.owners.filter((o) => o.name.trim()).map((o) => ({ name: o.name.trim(), email: o.email.trim() }));
  return s.clients.filter((c) => c.trim()).map((name, i) => ({ name: name.trim(), email: i === 0 ? s.email.trim() : "" }));
}

const hasEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email);

function OpenWorkspace({ draft, stepsReady }: { draft: DraftView; stepsReady: boolean }) {
  const demo = useDemo();
  const firm = useFirm();
  const actor = useActor();
  const pause = usePause();
  const name = draftTitle(draft);
  const owners = ownersOf(draft);
  const clients = owners.map((o) => o.name);
  // The project code and the agreement need the first owner's name: step 1 saves without one, but
  // the workspace does not open until it is there.
  const noOwner = clients.length === 0;
  // Another house opened with the same code since step 1 was saved: it cannot open (F64).
  const codeTaken = !draft.opened && draftCodeTaken(firm, draft.id, { layout: draft.step1?.layout, plotNo: draft.step1?.plotNo, clients }, projectOfDraft(draft.id));
  const [failed, setFailed] = useState("");
  // Steps 1 to 3 saved, a rate below the sheet approved by the Business Head, an owner named, and a code of its own.
  const ready = draft.canOpen && !codeTaken;
  // Someone on the saved team left or changed posts: it is chosen again in step 4 first.
  const teamChanged = stepsReady && !noOwner && !draft.rateApproval?.blocked ? draft.teamProblem : null;
  // Opened without step 4, the workspace takes the suggested team for the Head Architect to confirm.
  const suggestedTeam = ready && !draft.step4?.head;
  const invited = owners.filter((o) => hasEmail(o.email));
  const unreached = owners.filter((o) => !hasEmail(o.email));
  const waiting = pause.pending !== null;
  // The code the project opens with: layout, plot number and the first owner's initials.
  const code = projectCode(draft.step1?.layout ?? "", draft.step1?.plotNo ?? "", clients[0] ?? "");
  const project = draft.projectId ? firm.project(draft.projectId) : undefined;

  return (
    <Panel
      title="Workspace"
      aside={
        draft.opened ? (
          <>
            {project?.code && <span className="figure text-15 text-ink">{project.code}</span>}
            <StatusChip tone="done">{draft.openedAt ? `Opened ${dated(draft.openedAt)}` : "Opened"}</StatusChip>
          </>
        ) : (
          <>
            {code && <span className="figure text-15 text-ink">{code}</span>}
            <StatusChip tone={ready ? "done" : teamChanged || (codeTaken && draft.canOpen) ? "late" : "locked"}>
              {ready ? "Ready" : codeTaken && draft.canOpen ? "Code taken" : stepsReady && noOwner ? "Owner needed" : teamChanged ? "Team to check" : `${draft.stepsDone} of 4 steps`}
            </StatusChip>
          </>
        )
      }
    >
      {draft.opened && draft.projectId && (
        <div className="grid gap-4 px-1 pb-1">
          <DrawingTasks draft={draft} />
          <section aria-label="Client sign-in" className="grid gap-2">
            <h3 className="text-15 font-semibold text-ink">Client sign-in</h3>
            <ProjectInvites projectId={draft.projectId} />
          </section>
        </div>
      )}
      {!draft.opened && draft.rateApproval?.blocked && (
        <p className="px-1 pb-2 text-15 text-ink-soft">Opens once {postFirst(firm, "businessHead")} approves the rate.</p>
      )}
      {!draft.opened && !draft.rateApproval?.blocked && !stepsReady && (
        <p className="px-1 pb-2 text-15 text-ink-soft">{draft.missing}</p>
      )}
      {!draft.opened && !draft.rateApproval?.blocked && stepsReady && noOwner && (
        <p className="px-1 pb-2 text-15 text-ink-soft">Add the owner&rsquo;s name in step 1 to open the workspace.</p>
      )}
      {!draft.opened && teamChanged && (
        <p className="px-1 pb-2 text-15 font-semibold text-brick" role="alert">
          {teamChanged.words}. {teamChanged.fix}
        </p>
      )}
      {draft.canOpen && codeTaken && (
        <p className="px-1 pb-2 text-15 font-semibold text-brick" role="alert">
          Another house already has the code {code}. Check the layout and plot no. in step 1.
        </p>
      )}
      {!draft.opened && ready && (
        <div className="grid gap-3 px-1 pb-1">
          {suggestedTeam && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-15 text-ink">
              <StatusChip tone="waiting">Team suggested</StatusChip>
              {postFirst(firm, "headArchitect") || "The Head Architect"} can confirm the team later.
            </p>
          )}
          <DrawingTasks draft={draft} />
          <p className="text-15 text-ink-soft">
            Opening starts the plan from the signing week
            {invited.length > 0 ? ` and makes a sign-in and invite link for ${firstNames(invited.map((o) => o.name))}` : ""}.
          </p>
          {unreached.length > 0 && (
            <p className="text-15 text-ink">No email for {firstNames(unreached.map((o) => o.name))}: add one in step 1 to give a sign-in.</p>
          )}
          <div>
            <button
              type="button"
              className="btn btn-primary min-h-12 gap-2"
              aria-disabled={waiting || undefined}
              onClick={(event) => {
                if (waiting) return;
                const { openWorkspace } = demo;
                pause.start({
                  verb: invited.length > 0 ? "Sending" : "Recording",
                  what: `Workspace for ${name}${invited.length > 0 ? `, invite to ${firstNames(invited.map((o) => o.name))}` : ""}${
                    draft.step2 ? `, ${firm.drawingTemplate(draft.step2.category).items.length} drawing tasks` : ""
                  }${suggestedTeam ? ", suggested team" : ""}`,
                  origin: event.currentTarget,
                  commit: () => {
                    setFailed(openWorkspace(draft.id, actor) ? "" : "It did not open. Check the steps above and try again.");
                  },
                });
              }}
            >
              <IconSend /> {invited.length > 0 ? `Open and invite ${firstNames(invited.map((o) => o.name))}` : "Open the workspace"}
            </button>
            {failed && (
              <p className="pt-2 text-15 font-semibold text-brick" role="alert">
                {failed}
              </p>
            )}
          </div>
        </div>
      )}
      {!draft.opened && (
        <div className="grid px-1 pt-2">
          <DiscardDraft draft={draft} />
        </div>
      )}
    </Panel>
  );
}

/**
 * The step a draft opens on: the next one to do, or the rate (step 2) while a rate waiting for
 * the Business Head holds the agreement. Worked out when the page opens only, so an approval or
 * a decline answered on this page leaves it where it is.
 */
function openingStep(draft: DraftView): StepNo {
  const done = stepsDone(draft);
  const next = draft.nextStep as StepNo | null;
  const rateHeld = !draft.opened && !!draft.rateApproval?.blocked && done[2] && (next === null || next >= 3);
  return rateHeld ? 2 : (next ?? 4);
}

/** One client's onboarding by its address: any draft id this tab holds, else a plain "not found" card. */
export function DraftPage({ id }: { id: DraftId }) {
  const firm = useFirm();
  const ready = useStoreReady();
  const draft = firm.drafts.find((d) => d.id === id);
  useTabTitle(draft ? openedTitle(draft, draft.projectId ? firm.project(draft.projectId)?.name : undefined) : null, ONBOARDING);
  // Before the tab's own records are read, a draft made in this tab is not known yet: wait.
  if (!ready) return null;
  if (!draft)
    return <MissingRecord place={ONBOARDING} words="No client in onboarding at this address" back={{ label: ONBOARDING, href: ONBOARD_HREF }} />;
  return <DraftSteps key={draft.id} draft={draft} />;
}

function DraftSteps({ draft }: { draft: DraftView }) {
  const demo = useDemo();
  const firm = useFirm();
  // Another executive's draft is read only here: its BD person, the Business Head and the admin change it.
  const actor = useActor();
  const readOnly = firm.person(actor)?.role === "bd" && draft.by !== actor && !firm.isBusinessHead(actor);
  const [chosen, setChosen] = useState<StepNo>(() => openingStep(draft));
  // Where an opened step should land: the agreement's spec opens step 2 at the client's sheet.
  const [focus, setFocus] = useState<{ step: StepNo; to: "specs" } | null>(null);
  const stepsRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLDivElement>(null);

  const done = stepsDone(draft);
  const open: StepNo = chosen;
  const ready = STEPS.every((n) => done[n]);
  // Steps 1 to 3 hold what opening needs; the team (step 4) may follow.
  const stepsReady = done[1] && done[2] && done[3];
  const name = openedTitle(draft, draft.projectId ? firm.project(draft.projectId)?.name : undefined);

  // The last save of each step keys its form, so a form starts again from the record after it is saved.
  const lastSave = (step: StepNo) =>
    demo.events.findLast((e) => e.kind === "draft.saved" && e.draftId === draft.id && e.step === step)?.id ?? "seed";

  const onSaved = (step: StepNo, stay = false) => {
    // A rate saved below the sheet and not approved stays on step 2, where it is asked for.
    const next = stay ? undefined : STEPS.find((n) => n !== step && !done[n]);
    setChosen(next ?? step);
    setFocus(null);
    const target = next || stay ? stepsRef.current : openRef.current;
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  };

  const onOpen = (step: StepNo, to?: "specs") => {
    setChosen(step);
    setFocus(to ? { step, to } : null);
  };

  const Form = FORMS[open];

  return (
    <>
      <StaffBoard place={ONBOARDING} headline={name} chip={false} back={{ label: ONBOARDING, href: ONBOARD_HREF }} />
      <div className="mt-6 grid gap-4 lg:mt-8">
        <div ref={stepsRef} tabIndex={-1} className="grid scroll-mt-4 gap-4 outline-none">
          <Stepper
            open={open}
            done={done}
            held={!draft.opened && draft.rateApproval?.blocked ? 3 : undefined}
            optional={draft.teamOptional && !draft.opened ? 4 : undefined}
            onChoose={(n) => onOpen(n)}
          />
          <Form
            key={`${draft.id}-${open}-${lastSave(open)}`}
            draft={draft}
            locked={draft.opened || readOnly}
            onSaved={onSaved}
            primary={!ready && !draft.canOpen}
            onOpen={onOpen}
            focus={focus?.step === open ? focus.to : undefined}
          />
        </div>
        <div ref={openRef} tabIndex={-1} className="grid scroll-mt-4 gap-4 outline-none">
          <OpenWorkspace draft={draft} stepsReady={stepsReady} />
          <PlanPanel draft={draft} />
        </div>
      </div>
    </>
  );
}
