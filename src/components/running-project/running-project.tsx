/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { RequiredField } from "@/components/admin/form-bits";
import { Icon } from "@/components/admin/glass-kit";
import { InviteCard } from "@/components/invite/invite-card";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import {
  RUNNING_PROJECT_PROBLEM_WORDS,
  sessionPersonOf,
  useDemo,
  useFirm,
  type RunningProjectInput,
  type RunningProjectProblem,
} from "@/lib/demo-store";
import { stageLabel } from "@/lib/drawing-schedule";
import type { CategoryId, PersonId, ProjectId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import { heldByAnother, heldWords } from "@/lib/lead-guard";
import { postHolder, postHoldersOf } from "@/lib/posts";
import { PROJECT_HREF } from "@/lib/project-routes";
import { SPEC_FOR_CATEGORY, type SpecId } from "@/lib/spec-sheets";
import { projectCode } from "@/lib/workflow-plan";
import type { WorkflowStageId } from "@/lib/workflow-template";

// "Add a running project" (S7): a house Poetry is already designing or building, brought into
// the portal on one screen, for the admin and the Business Head. The clients with their phones
// and emails; the project type and spec; the layout and plot number (they make the code); the
// contract value; when the plan started (a past date is fine); the stage in hand and how far it
// has got (tap the stage); the drawings already issued; the instalments received; spend so far
// per stage as one lump each; and the Project Head, Project Manager and site engineer. On save
// the project opens with the earlier stages done and paid, without a drawing gate, tasks or
// photo weeks for them, and the client sees those as "Before the portal". Each owner with an
// email gets a sign-in and an invite. Then "Add another".
//
// <RunningProjectScreen backHref /> is the whole page (the admin's at
// /staff/admin/projects?add=running; business development's Projects page can open it the same
// way). <AddRunningProjectButton href /> is the button that opens it.

/** The button that opens the screen, for a Projects page. */
export function AddRunningProjectButton({ href }: { href: string }) {
  return (
    <Link href={href} className="btn btn-glass min-h-11 px-4 text-15">
      <Icon name="plus" />
      Add a running project
    </Link>
  );
}

type OwnerRow = { key: number; name: string; phone: string; email: string };
/** One instalment row: paid in full, part paid, or not paid (an amount of 0, still owed). */
type PaidStatus = "full" | "part" | "none";
type PaidRow = { key: number; n: number; status: PaidStatus; amount: string; on: string; utr: string };
const PAID_WORDS: Record<PaidStatus, string> = { full: "Paid in full", part: "Part paid", none: "Not paid" };
type ErrorKey = "owners" | "site" | "value" | "date" | "stage" | "percent" | "head" | "instalments" | "form";
type Errors = Partial<Record<ErrorKey, string>> & { owner?: Record<number, string>; paid?: Record<number, string> };

const MAX_OWNERS = 4;

/** A figure typed with or without commas: "12,50,000" is 1250000. NaN when there is none. */
function amountOf(text: string): number {
  const t = text.replace(/[,\s₹]/g, "");
  if (!t) return Number.NaN;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

const digits = (phone: string) => phone.replace(/\D/g, "");
const emailOk = (email: string) => /^\S+@\S+\.\S+$/.test(email.trim());

/** Which field a refusal belongs next to. */
const PROBLEM_FIELD: Record<RunningProjectProblem, ErrorKey> = {
  "not-allowed": "form",
  owner: "owners",
  held: "owners",
  site: "site",
  code: "site",
  value: "value",
  date: "date",
  stage: "stage",
  head: "head",
  team: "form",
  instalment: "instalments",
};

const PHASE_WORDS: Record<string, string> = {
  "pre-construction": "Design and approvals",
  construction: "Building",
  "close-out": "Close-out",
};

/** The whole screen: the board, then the form or what was added. */
export function RunningProjectScreen({ backHref }: { backHref: string }) {
  const demo = useDemo();
  const firm = useFirm();
  const [added, setAdded] = useState<ProjectId | null>(null);
  const [round, setRound] = useState(0);
  const me = sessionPersonOf(demo.session);
  const allowed = !me || firm.person(me)?.role === "admin" || firm.isBusinessHead(me);
  const project = added ? firm.project(added) : undefined;

  return (
    <>
      <StaffBoard
        place="Projects"
        headline={project ? `${project.name} is in` : "Add a running project"}
        back={{ label: "Back to projects", href: backHref }}
        chip={false}
      />
      <div className="mt-6 grid gap-5 lg:mt-8">
        {!allowed ? (
          <section className="glass grid gap-2 p-4 sm:p-5">
            <h2 className="text-17 font-semibold text-ink">Only the admin or the Business Head can add a running project</h2>
            <p className="text-15 text-ink-soft">Ask {postHolder(firm, "admin")?.first ?? "the admin"} to bring it in.</p>
          </section>
        ) : project ? (
          <Added
            projectId={project.id}
            onAnother={() => {
              setAdded(null);
              setRound((r) => r + 1);
            }}
            backHref={backHref}
          />
        ) : (
          <RunningProjectForm key={round} onAdded={setAdded} backHref={backHref} />
        )}
      </div>
    </>
  );
}

/** After saving: what went in, an invite for each owner with an email, and the next step. */
function Added({ projectId, onAnother, backHref }: { projectId: ProjectId; onAnother: () => void; backHref: string }) {
  const firm = useFirm();
  const project = firm.project(projectId);
  if (!project) return null;
  const clients = firm.people.filter((p) => p.role === "client" && firm.isClientOf(projectId, p.id));
  const noEmail = (project.owners ?? []).filter((o) => !emailOk(o.email)).map((o) => o.name);
  return (
    <section aria-label={`${project.name} added`} className="glass-strong grid gap-4 p-4 sm:p-5">
      <div className="grid gap-1">
        <h2 className="text-22 font-semibold text-ink">{project.name} is in the portal</h2>
        <p className="text-15 text-ink-soft">
          {[project.code, project.stageWords].filter(Boolean).join(" · ")}. Earlier stages are marked done and paid, and the client sees
          them as before the portal.
        </p>
      </div>
      {clients.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {clients.map((c) => (
            <InviteCard key={c.id} personId={c.id} />
          ))}
        </div>
      )}
      {noEmail.length > 0 && (
        <p className="text-15 text-ink">
          No email for {noEmail.join(" and ")}, so no sign-in or invite yet.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href={PROJECT_HREF.project(projectId)} className="btn btn-primary min-h-12 px-5">
          Open the project
        </Link>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={onAnother}>
          Add another
        </button>
        <Link href={backHref} className="btn btn-glass min-h-12 px-5">
          Back to projects
        </Link>
      </div>
    </section>
  );
}

/** One part of the form, with its heading. */
function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="glass grid min-w-0 gap-4 p-4 sm:p-5">
      <header className="grid gap-0.5">
        <h2 id={id} className="text-17 font-semibold text-ink">
          {title}
        </h2>
        {hint && <p className="text-15 text-ink-soft">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

function RunningProjectForm({ onAdded, backHref }: { onAdded: (id: ProjectId) => void; backHref: string }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const save = useRef<HTMLButtonElement>(null);
  const counter = useRef(2);
  const nextKey = () => counter.current++;
  const day = firm.today;

  // ---- The form's state ----
  const [owners, setOwners] = useState<OwnerRow[]>([{ key: 1, name: "", phone: "", email: "" }]);
  const [category, setCategory] = useState<CategoryId>(firm.templates[0]?.id ?? "city-villa");
  const [spec, setSpec] = useState<SpecId | null>(null);
  const [layout, setLayout] = useState("");
  const [plotNo, setPlotNo] = useState("");
  const [value, setValue] = useState("");
  const [planStart, setPlanStart] = useState("");
  const [stage, setStage] = useState<WorkflowStageId | null>(null);
  const [percent, setPercent] = useState("0");
  const [issued, setIssued] = useState<string[]>([]);
  const [paid, setPaid] = useState<PaidRow[]>([]);
  const [spend, setSpend] = useState<Record<number, string>>({});
  const [head, setHead] = useState<PersonId>(postHolder(firm, "headArchitect")?.personId ?? "");
  // The Project Manager running the fewest active houses, as onboarding suggests (Poetry, 19 Dec).
  const [manager, setManager] = useState<PersonId>(() => {
    const live = firm.projects.filter((p) => p.phase !== "draft" && p.phase !== "handed-over");
    const ranked = postHoldersOf(firm, "projectManager")
      .map((h) => ({ id: h.personId, n: live.filter((p) => p.team.manager === h.personId).length, name: h.name }))
      .sort((a, b) => a.n - b.n || a.name.localeCompare(b.name));
    return ranked[0]?.id ?? "";
  });
  const [engineer, setEngineer] = useState<PersonId>("");
  const [poc, setPoc] = useState<PersonId>(postHolder(firm, "businessHead")?.personId ?? "");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [area, setArea] = useState("");
  const [rate, setRate] = useState("");
  const [plotArea, setPlotArea] = useState("");
  const [loanBank, setLoanBank] = useState("");
  const [hoursBefore, setHoursBefore] = useState("");
  const [hoursDuring, setHoursDuring] = useState("");
  const [hoursUsed, setHoursUsed] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  // A figure far out of range is asked about once: the same figures saved again go through.
  const [bigAsked, setBigAsked] = useState("");

  // ---- What follows from it ----
  const template = firm.templates.find((t) => t.id === category) ?? firm.templates[0];
  const specId: SpecId = spec ?? SPEC_FOR_CATEGORY[category];
  const stages = firm.workflow.stages;
  const stageIndex = stage ? stages.findIndex((s) => s.id === stage) : -1;
  const current = stageIndex >= 0 ? stages[stageIndex] : null;
  const code = projectCode(layout, plotNo, owners[0]?.name ?? "");
  const codeTaken = !!code && firm.projects.some((p) => p.code === code);
  const contract = amountOf(value);
  const schedule = [
    { n: 0, name: "Sign-up", percent: template?.signUpPercent ?? 5 },
    ...(template?.milestones ?? []).map((m) => ({ n: m.n, name: m.name, percent: m.percent })),
  ];
  const dueWithGst = (n: number) => {
    const row = schedule.find((s) => s.n === n);
    if (!row || !(contract > 0)) return 0;
    const amount = Math.round((contract * row.percent) / 100);
    return amount + Math.round(amount * 0.18);
  };
  const instalmentName = (n: number) => (n === 0 ? "Sign-up" : `Instalment ${n}`);
  // Instalments up to the stage in hand's own (all ten at close-out), as the project is saved: the
  // sign-up and each of them left out count as received in full before the portal.
  const dueBefore = current?.milestone ?? (current?.phase === "close-out" ? 10 : 0);
  const leftOutWords = !current
    ? "Enter each instalment the client has paid."
    : dueBefore === 0
      ? "The sign-up counts as paid in full before the portal unless you enter it here."
      : `The sign-up and ${dueBefore === 1 ? "instalment 1" : `instalments 1 to ${dueBefore}`} count as paid in full before the portal unless you enter them here. Add one as Not paid if it is still owed.`;
  // Drawings whose site work is in a stage already built count as issued and received.
  const builtTasks = new Set(stages.slice(0, Math.max(stageIndex, 0)).flatMap((s) => s.tasks.map((t) => t.id)));
  const drawings = firm.drawingTemplate(category).items;
  const counted = new Set(drawings.filter((d) => builtTasks.has(d.before)).map((d) => d.id));
  const drawingGroups = [...new Set(drawings.map((d) => d.stage))].map((no) => ({ no, items: drawings.filter((d) => d.stage === no) }));
  const tickedCount = drawings.filter((d) => counted.has(d.id) || issued.includes(d.id)).length;
  // Spend before building (0) and each building stage up to the one in hand.
  const spendStages = [0, ...Array.from({ length: Math.min(dueBefore, 10) }, (_, i) => i + 1)];

  const architects = firm.people.filter((p) => p.active && p.role === "architect" && p.senior);
  const pms = postHoldersOf(firm, "projectManager");
  const siteTeam = firm.people.filter((p) => p.active && p.role === "site");
  const bdTeam = firm.people.filter((p) => p.active && p.role === "bd");

  const clear = (key: ErrorKey) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  const setOwner = (key: number, patch: Partial<OwnerRow>) => {
    setOwners((list) => list.map((o) => (o.key === key ? { ...o, ...patch } : o)));
    setErrors((e) => ({ ...e, owners: undefined, owner: { ...e.owner, [key]: "" } }));
  };
  const setRow = (key: number, patch: Partial<PaidRow>) => {
    setPaid((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setErrors((e) => ({ ...e, instalments: undefined, paid: { ...e.paid, [key]: "" } }));
  };
  const addPaid = () => {
    const used = new Set(paid.map((r) => r.n));
    const n = schedule.find((s) => !used.has(s.n))?.n ?? 0;
    const due = dueWithGst(n);
    setPaid((list) => [...list, { key: nextKey(), n, status: "full", amount: due > 0 ? String(due) : "", on: "", utr: "" }]);
  };

  // ---- Checking and saving ----
  const check = (): Errors => {
    const found: Errors = {};
    const owner: Record<number, string> = {};
    const first = owners[0];
    if (!first || first.name.trim().length < 2) found.owners = "Enter the first owner's name.";
    else if (digits(first.phone).length < 10) found.owners = "Enter the first owner's phone, with 10 digits.";
    for (const o of owners) {
      if (o.email.trim() && !emailOk(o.email)) owner[o.key] = "Write an email address, such as name@example.com, or leave it empty.";
      else if (o !== first && o.phone.trim() && digits(o.phone).length < 10) owner[o.key] = "Enter a phone number with 10 digits, or leave it empty.";
    }
    if (Object.keys(owner).length > 0) found.owner = owner;
    // The duplicate rule: a client another BD person holds is theirs (the admin may go ahead).
    const by = sessionPersonOf(demo.session);
    const held = !found.owners && firm.person(by ?? "")?.role !== "admin" ? heldByAnother(firm, owners, by) : null;
    if (held) found.owners = heldWords(held);
    if (!layout.trim() || !plotNo.trim()) found.site = RUNNING_PROJECT_PROBLEM_WORDS.site;
    else if (codeTaken) found.site = RUNNING_PROJECT_PROBLEM_WORDS.code;
    if (!(contract > 0)) found.value = RUNNING_PROJECT_PROBLEM_WORDS.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(planStart) || planStart > day) found.date = RUNNING_PROJECT_PROBLEM_WORDS.date;
    if (!stage) found.stage = RUNNING_PROJECT_PROBLEM_WORDS.stage;
    const pct = Number(percent);
    if (!/^\d{1,3}$/.test(percent.trim()) || pct > 100) found.percent = "Enter how far through, from 0 to 100.";
    if (!head) found.head = RUNNING_PROJECT_PROBLEM_WORDS.head;
    const rows: Record<number, string> = {};
    const seen = new Set<number>();
    for (const r of paid) {
      if (seen.has(r.n)) rows[r.key] = `${instalmentName(r.n)} is entered twice. Remove one.`;
      seen.add(r.n);
      if (rows[r.key] || r.status === "none") continue;
      if (!(amountOf(r.amount) > 0)) rows[r.key] = "Enter the amount received.";
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(r.on) || r.on > day) rows[r.key] = "Enter the date it came in, today or earlier.";
    }
    if (Object.keys(rows).length > 0) {
      found.paid = rows;
      found.instalments = "Put right the instalments marked below.";
    }
    return found;
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending) return;
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const hours = [hoursBefore, hoursDuring, hoursUsed].some((h) => h.trim())
      ? {
          before: amountOf(hoursBefore) || 0,
          during: amountOf(hoursDuring) || 0,
          ...(amountOf(hoursUsed) > 0 ? { usedBefore: amountOf(hoursUsed) } : {}),
        }
      : undefined;
    const input: RunningProjectInput = {
      owners: owners.filter((o) => o.name.trim()).map((o) => ({ name: o.name.trim(), phone: o.phone.trim(), email: o.email.trim() })),
      category,
      specId,
      layout,
      plotNo,
      address: address.trim() || undefined,
      name: name.trim() || undefined,
      contractValue: contract,
      builtUpArea: amountOf(area) > 0 ? amountOf(area) : undefined,
      ratePerSqFt: amountOf(rate) > 0 ? amountOf(rate) : undefined,
      plotArea: amountOf(plotArea) > 0 ? amountOf(plotArea) : undefined,
      planStart,
      currentStage: stage!,
      stagePercent: Number(percent),
      issuedDrawings: issued.filter((d) => !counted.has(d)),
      instalments: paid.map((r) =>
        r.status === "none" ? { n: r.n, amount: 0, on: "" } : { n: r.n, amount: amountOf(r.amount), on: r.on, utr: r.utr.trim() || undefined },
      ),
      spend: Object.fromEntries(
        Object.entries(spend)
          .map(([n, v]) => [Number(n), amountOf(v)] as const)
          .filter(([n, v]) => v > 0 && spendStages.includes(n)),
      ),
      head,
      projectManager: manager || undefined,
      engineer: engineer || undefined,
      poc: poc || undefined,
      loanBank: loanBank.trim() || undefined,
      hours,
    };
    // Received far above the contract (with GST) is likely a slip: ask once.
    const withGst = contract + Math.round(contract * 0.18);
    const receivedSum = input.instalments.reduce((t, i) => t + i.amount, 0);
    const big = receivedSum > withGst * 1.1 ? `${receivedSum}/${withGst}` : "";
    if (big && bigAsked !== big) {
      setBigAsked(big);
      setErrors({ instalments: `${inr(receivedSum)} received is more than the whole contract with GST (${inr(withGst)}). Check the amounts, or press Add the project again if they are right.` });
      return;
    }
    const title = input.name ?? `${input.owners[0].name.split(/\s+/).pop()} Residence`;
    pause.start({
      what: `${title}, brought into the portal`,
      origin: save.current,
      commit: () => {
        const result = demo.addRunningProject(input);
        if (result.ok) onAdded(result.projectId);
        else setErrors({ [PROBLEM_FIELD[result.reason]]: RUNNING_PROJECT_PROBLEM_WORDS[result.reason] });
      },
    });
  };

  const errorCount =
    Object.entries(errors).filter(([k, v]) => k !== "owner" && k !== "paid" && !!v).length +
    Object.values(errors.owner ?? {}).filter(Boolean).length;

  return (
    <form onSubmit={submit} noValidate className="grid gap-5" aria-label="Add a running project">
      <p className="px-1 text-15 text-ink-soft">
        For a house already being designed or built. Earlier stages open as done and paid, with no drawing checks, tasks or photo weeks
        owed for them.
      </p>

      {/* ---- Clients ---- */}
      <Part title="Clients" hint="Each owner with an email gets a sign-in and an invite link.">
        {errors.owners && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {errors.owners}
          </p>
        )}
        <ol className="grid gap-4">
          {owners.map((o, i) => (
            <li key={o.key} className="grid gap-3">
              <div className="flex min-h-11 items-center justify-between gap-2">
                <h3 className="lettering text-ink-soft">{i === 0 ? "First owner" : `Owner ${i + 1}`}</h3>
                {i > 0 && (
                  <button
                    type="button"
                    className="btn btn-quiet min-h-11 px-3 text-15"
                    onClick={() => setOwners((list) => list.filter((x) => x.key !== o.key))}
                    aria-label={`Remove owner ${i + 1}`}
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {i === 0 ? (
                  <>
                    <RequiredField label="Name">
                      <input
                        id={`${ids}-o${o.key}-name`}
                        className={field}
                        value={o.name}
                        onChange={(e) => setOwner(o.key, { name: e.target.value })}
                        autoComplete="off"
                        aria-required="true"
                      />
                    </RequiredField>
                    <RequiredField label="Phone">
                      <input
                        id={`${ids}-o${o.key}-phone`}
                        className={field}
                        type="tel"
                        inputMode="tel"
                        value={o.phone}
                        onChange={(e) => setOwner(o.key, { phone: e.target.value })}
                        autoComplete="off"
                        aria-required="true"
                      />
                    </RequiredField>
                  </>
                ) : (
                  <>
                    <Field label="Name">
                      <input
                        id={`${ids}-o${o.key}-name`}
                        className={field}
                        value={o.name}
                        onChange={(e) => setOwner(o.key, { name: e.target.value })}
                        autoComplete="off"
                      />
                    </Field>
                    <Field label="Phone" hint="Optional.">
                      <input
                        id={`${ids}-o${o.key}-phone`}
                        className={field}
                        type="tel"
                        inputMode="tel"
                        value={o.phone}
                        onChange={(e) => setOwner(o.key, { phone: e.target.value })}
                        autoComplete="off"
                      />
                    </Field>
                  </>
                )}
                <Field label="Email" hint={i === 0 ? "For her sign-in." : "Optional."} error={errors.owner?.[o.key] || undefined}>
                  <input
                    id={`${ids}-o${o.key}-email`}
                    className={field}
                    type="email"
                    value={o.email}
                    onChange={(e) => setOwner(o.key, { email: e.target.value })}
                    autoComplete="off"
                  />
                </Field>
              </div>
            </li>
          ))}
        </ol>
        {owners.length < MAX_OWNERS && (
          <div>
            <button
              type="button"
              className="btn btn-glass min-h-11 px-4 text-15"
              onClick={() => setOwners((list) => [...list, { key: nextKey(), name: "", phone: "", email: "" }])}
            >
              <Icon name="plus" />
              Add another owner
            </button>
          </div>
        )}
      </Part>

      {/* ---- The house ---- */}
      <Part title="The house">
        <ChipGroup label="Project type" columns={2}>
          {firm.templates.map((t) => (
            <Chip
              key={t.id}
              pressed={category === t.id}
              onClick={() => {
                setCategory(t.id);
                setSpec(null);
                setIssued([]);
              }}
            >
              {t.name}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Spec" columns={2}>
          {firm.specs.map((s) => (
            <Chip key={s.id} pressed={specId === s.id} onClick={() => setSpec(s.id)} detail={`${inr(s.rate)} per sq ft`}>
              {s.name}
            </Chip>
          ))}
        </ChipGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <RequiredField label="Layout" hint="Its short code, such as CFS." error={errors.site}>
            <input
              id={`${ids}-layout`}
              className={`${field} uppercase`}
              value={layout}
              onChange={(e) => {
                setLayout(e.target.value);
                clear("site");
              }}
              autoComplete="off"
              aria-required="true"
            />
          </RequiredField>
          <RequiredField label="Plot number">
            <input
              id={`${ids}-plot`}
              className={`${field} uppercase`}
              value={plotNo}
              onChange={(e) => {
                setPlotNo(e.target.value);
                clear("site");
              }}
              autoComplete="off"
              aria-required="true"
            />
          </RequiredField>
        </div>
        <p className="text-15 text-ink" aria-live="polite">
          {code ? (
            <>
              Project code <span className="figure font-semibold">{code}</span>
              {codeTaken && <span className="font-semibold text-brick">, already used by another project</span>}
            </>
          ) : (
            <span className="text-ink-soft">The code is made from the layout, the plot number and the first owner&apos;s initials.</span>
          )}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <RequiredField label="Contract value" hint="Before GST, in rupees." error={errors.value}>
            <input
              id={`${ids}-value`}
              className={field}
              inputMode="numeric"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                clear("value");
              }}
              autoComplete="off"
              aria-required="true"
            />
          </RequiredField>
          <RequiredField label="Plan start date" hint="When work began. A past date is fine." error={errors.date}>
            <input
              id={`${ids}-start`}
              className={field}
              type="date"
              max={day}
              value={planStart}
              onChange={(e) => {
                setPlanStart(e.target.value);
                clear("date");
              }}
              aria-required="true"
            />
          </RequiredField>
        </div>
        {contract > 0 && (
          <p className="text-15 text-ink-soft">
            <span className="figure text-ink">{inr(contract)}</span> before GST, <span className="figure text-ink">{inr(contract + Math.round(contract * 0.18))}</span> with
            GST.
          </p>
        )}
        <details className="glass-inner p-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-15 font-semibold text-ink">More about the house (optional)</summary>
          <div className="grid gap-4 pt-3 sm:grid-cols-2">
            <Field label="Project name" hint={`Left empty, it is "${(owners[0]?.name.trim().split(/\s+/).pop() || "Surname")} Residence".`}>
              <input id={`${ids}-name`} className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Address" hint="Road, area and PIN.">
              <input id={`${ids}-address`} className={field} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Built-up area" hint="In sq ft.">
              <input id={`${ids}-area`} className={field} inputMode="numeric" value={area} onChange={(e) => setArea(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Rate per sq ft" hint="Before GST.">
              <input id={`${ids}-rate`} className={field} inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Plot area" hint="In sq ft.">
              <input id={`${ids}-plotarea`} className={field} inputMode="numeric" value={plotArea} onChange={(e) => setPlotArea(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Client's loan bank" hint="If a bank pays some instalments.">
              <input id={`${ids}-bank`} className={field} value={loanBank} onChange={(e) => setLoanBank(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Advisory hours before building">
              <input id={`${ids}-hb`} className={field} inputMode="numeric" value={hoursBefore} onChange={(e) => setHoursBefore(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Advisory hours while building">
              <input id={`${ids}-hd`} className={field} inputMode="numeric" value={hoursDuring} onChange={(e) => setHoursDuring(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Hours already used" hint="Before the portal.">
              <input id={`${ids}-hu`} className={field} inputMode="numeric" value={hoursUsed} onChange={(e) => setHoursUsed(e.target.value)} autoComplete="off" />
            </Field>
          </div>
        </details>
      </Part>

      {/* ---- Where it stands ---- */}
      <Part title="Where it stands" hint="Tap the stage in hand. The stages before it open as done.">
        <div className="grid gap-4">
          {(["pre-construction", "construction", "close-out"] as const).map((phase) => (
            <ChipGroup key={phase} label={PHASE_WORDS[phase]} columns={phase === "construction" ? 3 : 2}>
              {stages
                .filter((s) => s.phase === phase)
                .map((s) => (
                  <Chip
                    key={s.id}
                    pressed={stage === s.id}
                    detail={s.milestone !== null ? s.short : undefined}
                    onClick={() => {
                      setStage(s.id);
                      clear("stage");
                    }}
                  >
                    {s.name}
                  </Chip>
                ))}
            </ChipGroup>
          ))}
        </div>
        {errors.stage && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {errors.stage}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <RequiredField
            label={current ? `How far through ${current.milestone !== null ? current.name.toLowerCase() : current.name}` : "How far through the stage"}
            hint="In %, from 0 to 100."
            error={errors.percent}
          >
            <input
              id={`${ids}-percent`}
              className={field}
              inputMode="numeric"
              value={percent}
              onChange={(e) => {
                setPercent(e.target.value);
                clear("percent");
              }}
              autoComplete="off"
              aria-required="true"
            />
          </RequiredField>
        </div>

        <details className="glass-inner p-3">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 text-15 font-semibold text-ink">
            Drawings already issued
            <span className="figure font-normal text-ink-soft">
              {tickedCount} of {drawings.length}
            </span>
          </summary>
          <p className="pt-2 text-15 text-ink-soft">
            Tick the drawings the client already has. Those for stages already built count as issued.
          </p>
          <div className="grid gap-4 pt-3">
            {drawingGroups.map((g) => (
              <fieldset key={g.no} className="grid gap-1">
                <legend className="lettering pb-1 text-ink-soft">{stageLabel(g.no)}</legend>
                {g.items.map((d) => {
                  const auto = counted.has(d.id);
                  const on = auto || issued.includes(d.id);
                  return (
                    <label key={d.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-white/50">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-rosewood"
                        checked={on}
                        disabled={auto}
                        onChange={() => setIssued((list) => (list.includes(d.id) ? list.filter((x) => x !== d.id) : [...list, d.id]))}
                      />
                      <span className="min-w-0 text-15 text-ink">
                        <span className="figure text-ink-soft">{d.number}.</span> {d.title}
                        {auto && <span className="text-13 text-ink-soft"> · counted, its stage is built</span>}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
        </details>
      </Part>

      {/* ---- Money so far ---- */}
      <Part title="Money so far">
        <div className="grid gap-3">
          <h3 className="text-15 font-semibold text-ink">Instalments</h3>
          {/* Beside the rows: what is left out counts as paid, so an instalment still owed must be entered. */}
          <p className="text-15 text-ink-soft" aria-live="polite">
            {leftOutWords}
          </p>
          {errors.instalments && (
            <p className="text-15 font-semibold text-brick" role="alert">
              {errors.instalments}
            </p>
          )}
          {paid.length === 0 && <p className="text-15 text-ink-soft">None entered.</p>}
          <ul className="grid gap-3">
            {paid.map((r) => (
              <li key={r.key} className="glass-inner grid gap-3 p-3">
                <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <Field label="Instalment" htmlFor={`${ids}-p${r.key}-n`}>
                    <select
                      id={`${ids}-p${r.key}-n`}
                      className={`${field} cursor-pointer`}
                      value={r.n}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        const due = dueWithGst(n);
                        setRow(r.key, { n, ...(due > 0 && r.status === "full" ? { amount: String(due) } : {}) });
                      }}
                    >
                      {schedule.map((s) => (
                        <option key={s.n} value={s.n}>
                          {instalmentName(s.n)}, {s.percent}%
                        </option>
                      ))}
                    </select>
                  </Field>
                  {r.status !== "none" && (
                    <>
                      <Field label="Amount with GST">
                        <input
                          id={`${ids}-p${r.key}-amount`}
                          className={field}
                          inputMode="numeric"
                          value={r.amount}
                          onChange={(e) => setRow(r.key, { amount: e.target.value })}
                          autoComplete="off"
                        />
                      </Field>
                      <Field label="Received on">
                        <input
                          id={`${ids}-p${r.key}-on`}
                          className={field}
                          type="date"
                          max={day}
                          value={r.on}
                          onChange={(e) => setRow(r.key, { on: e.target.value })}
                        />
                      </Field>
                      <Field label="UTR" hint="Optional.">
                        <input
                          id={`${ids}-p${r.key}-utr`}
                          className={field}
                          value={r.utr}
                          onChange={(e) => setRow(r.key, { utr: e.target.value })}
                          autoComplete="off"
                        />
                      </Field>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-quiet min-h-12 px-3 text-15"
                    onClick={() => setPaid((list) => list.filter((x) => x.key !== r.key))}
                    aria-label={`Remove ${instalmentName(r.n).toLowerCase()}`}
                  >
                    Remove
                  </button>
                </div>
                <ChipGroup label={`${instalmentName(r.n)} paid?`}>
                  {(["full", "part", "none"] as const).map((st) => (
                    <Chip
                      key={st}
                      pressed={r.status === st}
                      onClick={() => {
                        const due = dueWithGst(r.n);
                        setRow(r.key, { status: st, ...(st === "full" && due > 0 ? { amount: String(due) } : st === "part" ? { amount: "" } : {}) });
                      }}
                    >
                      {PAID_WORDS[st]}
                    </Chip>
                  ))}
                </ChipGroup>
                {errors.paid?.[r.key] && (
                  <p className="text-15 font-semibold text-brick" role="alert">
                    {errors.paid[r.key]}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <div>
            <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={addPaid}>
              <Icon name="plus" />
              Add an instalment
            </button>
          </div>
        </div>

        <div className="grid gap-3 border-t border-ink/10 pt-4">
          <h3 className="text-15 font-semibold text-ink">Spend so far</h3>
          <p className="text-15 text-ink-soft">One amount for each stage, before GST. Leave a stage empty if nothing was spent.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {spendStages.map((n) => (
              <Field key={n} label={n === 0 ? "Before building" : `Stage ${n}`}>
                <input
                  id={`${ids}-spend-${n}`}
                  className={field}
                  inputMode="numeric"
                  value={spend[n] ?? ""}
                  onChange={(e) => setSpend((s) => ({ ...s, [n]: e.target.value }))}
                  autoComplete="off"
                />
              </Field>
            ))}
          </div>
        </div>
      </Part>

      {/* ---- Team ---- */}
      <Part title="Team">
        <div className="grid gap-4 sm:grid-cols-2">
          <RequiredField label="Project Head" hint="A senior architect." error={errors.head} htmlFor={`${ids}-head`}>
            <select
              id={`${ids}-head`}
              className={`${field} cursor-pointer`}
              value={head}
              onChange={(e) => {
                setHead(e.target.value);
                clear("head");
              }}
              aria-required="true"
            >
              <option value="">Choose</option>
              {architects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </RequiredField>
          <Field label="Project Manager" htmlFor={`${ids}-pm`}>
            <select id={`${ids}-pm`} className={`${field} cursor-pointer`} value={manager} onChange={(e) => setManager(e.target.value)}>
              <option value="">Nobody yet</option>
              {(pms.length > 0 ? pms.map((h) => ({ id: h.personId, name: h.name })) : siteTeam).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Site engineer" htmlFor={`${ids}-engineer`}>
            <select id={`${ids}-engineer`} className={`${field} cursor-pointer`} value={engineer} onChange={(e) => setEngineer(e.target.value)}>
              <option value="">Nobody yet</option>
              {siteTeam
                .filter((p) => !pms.some((h) => h.personId === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Business development contact" htmlFor={`${ids}-poc`}>
            <select id={`${ids}-poc`} className={`${field} cursor-pointer`} value={poc} onChange={(e) => setPoc(e.target.value)}>
              <option value="">The Business Head</option>
              {bdTeam.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Part>

      <div className="glass-strong grid gap-3 p-4 sm:p-5">
        {errors.form && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {errors.form}
          </p>
        )}
        {errorCount > 0 && !errors.form && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {errorCount === 1 ? "One thing to put right above." : `${errorCount} things to put right above.`}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button ref={save} type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending ? true : undefined}>
            Add the project
          </button>
          <Link href={backHref} className="btn btn-glass min-h-12 px-5">
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}
