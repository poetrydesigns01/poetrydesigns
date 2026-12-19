/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { InviteCard } from "@/components/invite/invite-card";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { NEW_PERSON_ROLES, staffRoleOf, type NewPersonRole } from "@/lib/clean-start";
import { useDemo, useFirm, type AddPersonResult } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { postHolder } from "@/lib/posts";
import { RequiredField } from "./form-bits";

// People > Add person (S3): name, phone (required), email, role, senior or junior, who they
// report to and the projects they work on. Saving waits five seconds, then shows the invite
// card the new person signs in from (the ID, the link, Copy link, WhatsApp, Email again), with
// "Add another" for the next one.

type Errors = Partial<Record<"name" | "phone" | "email" | "role" | "senior" | "form", string>>;

const REFUSED: Record<Exclude<AddPersonResult, { ok: true }>["reason"], { on: keyof Errors; words: string }> = {
  "not-allowed": { on: "form", words: "Only the admin can add people." },
  name: { on: "name", words: "Write their full name." },
  phone: { on: "phone", words: "Enter a phone number with 10 digits." },
  email: { on: "email", words: "Write an email address, such as name@example.com, or leave it empty." },
  duplicate: { on: "phone", words: "Someone on the staff already has this phone number or email." },
};

/** Who a new person reports to unless the admin picks someone: the post above their role. */
function suggestedLead(firm: ReturnType<typeof useFirm>, role: NewPersonRole | null, senior: boolean | null): PersonId {
  const holder = (post: Parameters<typeof postHolder>[1]) => postHolder(firm, post)?.personId ?? "";
  switch (role) {
    case "site-engineer": {
      // The Project Manager with the fewest site engineers under him (Poetry, 19 Dec).
      const pms = (firm.postHolders.projectManager ?? []).filter((id) => firm.person(id)?.active);
      const under = (id: PersonId) => firm.people.filter((p) => p.active && p.role === "site" && p.lead === id).length;
      return [...pms].sort((a, b) => under(a) - under(b) || (firm.person(a)?.name ?? a).localeCompare(firm.person(b)?.name ?? b))[0] ?? holder("projectManager");
    }
    case "architect":
      return senior ? "" : holder("headArchitect");
    case "bd":
      return senior ? "" : holder("businessHead");
    case "procurement":
      return holder("procurementLead");
    default:
      return "";
  }
}

export function AddPerson({ onClose }: { onClose: () => void }) {
  const [added, setAdded] = useState<{ personId: PersonId; name: string } | null>(null);
  const [round, setRound] = useState(0);
  const headRef = useRef<HTMLHeadingElement>(null);
  return (
    <section aria-labelledby="add-person-head" className="glass-strong p-4 sm:p-5">
      <h2 id="add-person-head" ref={headRef} tabIndex={-1} className="text-17 font-semibold outline-none">
        {added ? `${added.name} is added` : "Add a person"}
      </h2>
      {added ? (
        <div className="mt-4 grid max-w-[44rem] gap-4">
          <p className="text-15 text-ink-soft">Send the invite. They set a password from the link and sign in with the ID below.</p>
          <InviteCard personId={added.personId} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary min-h-12 px-5"
              onClick={() => {
                setAdded(null);
                setRound((r) => r + 1);
                headRef.current?.focus();
              }}
            >
              Add another
            </button>
            <button type="button" className="btn btn-glass min-h-12 px-5" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <PersonForm
          key={round}
          onClose={onClose}
          onAdded={(personId, name) => {
            setAdded({ personId, name });
            headRef.current?.focus();
          }}
        />
      )}
    </section>
  );
}

function PersonForm({ onClose, onAdded }: { onClose: () => void; onAdded: (personId: PersonId, name: string) => void }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const save = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<NewPersonRole | null>(null);
  const [senior, setSenior] = useState<boolean | null>(null);
  // null: the suggested senior for the role; "" nobody.
  const [lead, setLead] = useState<PersonId | null>(null);
  const [projects, setProjects] = useState<ProjectId[]>([]);
  const [errors, setErrors] = useState<Errors>({});

  const forcedSenior = role === "project-manager";
  const isSenior = forcedSenior ? true : senior;
  const reportsTo = lead ?? suggestedLead(firm, role, isSenior);
  const staff = firm.people.filter((p) => p.role !== "client" && p.active);
  const live = firm.projects.filter((p) => p.phase !== "draft");
  const first = name.trim().split(/\s+/)[0] || "them";

  const clear = (key: keyof Errors) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending) return;
    const found: Errors = {};
    const full = name.trim().replace(/\s+/g, " ");
    if (full.length < 2) found.name = "Write their full name.";
    if (phone.replace(/\D/g, "").length < 10) found.phone = "Enter a phone number with 10 digits.";
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Write an email address, such as name@example.com, or leave it empty.";
    if (!role) found.role = "Choose a role.";
    if (isSenior === null) found.senior = "Choose senior or junior.";
    setErrors(found);
    if (Object.keys(found).length > 0 || !role || isSenior === null) return;
    const title = staffRoleOf(role, isSenior).title.toLowerCase();
    pause.start({
      what: `Add ${full}, ${title}`,
      origin: save.current,
      commit: () => {
        const result = demo.addPerson({
          name: full,
          phone: phone.trim(),
          email: email.trim() || undefined,
          role,
          senior: isSenior,
          lead: reportsTo || undefined,
          projects,
        });
        if (result.ok) onAdded(result.personId, full);
        else setErrors({ [REFUSED[result.reason].on]: REFUSED[result.reason].words });
      },
    });
  };

  return (
    <form onSubmit={submit} className="mt-4 grid max-w-[44rem] gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <RequiredField label="Full name" error={errors.name}>
          <input
            id={`${ids}-name`}
            className={field}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clear("name");
            }}
            autoComplete="off"
            aria-required="true"
          />
        </RequiredField>
        <RequiredField label="Phone" hint="Their invite can go on WhatsApp." error={errors.phone}>
          <input
            id={`${ids}-phone`}
            type="tel"
            inputMode="tel"
            className={field}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              clear("phone");
            }}
            autoComplete="off"
            aria-required="true"
          />
        </RequiredField>
        <Field label="Email" hint="Optional." error={errors.email}>
          <input
            id={`${ids}-email`}
            type="email"
            className={field}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clear("email");
            }}
            autoComplete="off"
          />
        </Field>
      </div>

      <div>
        <ChipGroup label="Role (required)">
          {NEW_PERSON_ROLES.map((r) => (
            <Chip
              key={r.id}
              pressed={role === r.id}
              onClick={() => {
                setRole(r.id);
                setLead(null);
                clear("role");
              }}
            >
              {r.label}
            </Chip>
          ))}
        </ChipGroup>
        {errors.role && (
          <p className="mt-1.5 text-15 font-semibold text-brick" role="alert">
            {errors.role}
          </p>
        )}
      </div>

      {!forcedSenior && (
        <div>
          <ChipGroup label="Senior or junior (required)">
            <Chip
              pressed={senior === true}
              onClick={() => {
                setSenior(true);
                setLead(null);
                clear("senior");
              }}
            >
              Senior
            </Chip>
            <Chip
              pressed={senior === false}
              onClick={() => {
                setSenior(false);
                setLead(null);
                clear("senior");
              }}
            >
              Junior
            </Chip>
          </ChipGroup>
          {errors.senior && (
            <p className="mt-1.5 text-15 font-semibold text-brick" role="alert">
              {errors.senior}
            </p>
          )}
        </div>
      )}

      <Field label="Reports to" hint="Optional.">
        <select id={`${ids}-lead`} className={`${field} cursor-pointer`} value={reportsTo} onChange={(e) => setLead(e.target.value)}>
          <option value="">Nobody</option>
          {staff.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.title ? `, ${p.title}` : ""}
            </option>
          ))}
        </select>
      </Field>

      {live.length > 0 ? (
        <ChipGroup label="Projects (optional)">
          {live.map((p) => (
            <Chip
              key={p.id}
              pressed={projects.includes(p.id)}
              detail={p.code || undefined}
              onClick={() => setProjects((list) => (list.includes(p.id) ? list.filter((x) => x !== p.id) : [...list, p.id]))}
            >
              {p.name}
            </Chip>
          ))}
        </ChipGroup>
      ) : (
        <p className="text-15 text-ink-soft">No projects yet. Put them on projects later from their row.</p>
      )}

      {errors.form && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button ref={save} type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending ? true : undefined}>
          Add {first}
        </button>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
