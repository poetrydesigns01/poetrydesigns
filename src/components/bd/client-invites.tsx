/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState } from "react";
import { InviteCard, InviteStatus } from "@/components/invite/invite-card";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { Firm } from "@/lib/firm";
import { heldWords } from "@/lib/lead-guard";
import type { Person, ProjectId } from "@/lib/firm-data";
import { useActor } from "./prospect-bits";

// A project's clients and their invites, as business development sees them once the workspace
// opens: each owner with an email has a sign-in and an invite link (made when it opened). The
// card is the shared one (the ID, the link, Copy link, WhatsApp, Email again); the short line
// on Onboarding says only "Not signed in · Resend" or "Signed in 4 Dec".

/** The project's clients who are people in the firm (an owner with an email when it opened). */
export function clientPeopleOf(firm: Firm, projectId: ProjectId): Person[] {
  return firm.people.filter((p) => p.role === "client" && firm.isClientOf(projectId, p.id));
}

/** The owners on the agreement with no email, so no sign-in was made for them. */
function ownersWithoutSignIn(firm: Firm, projectId: ProjectId): string[] {
  const p = firm.project(projectId);
  if (!p) return [];
  const people = clientPeopleOf(firm, projectId).map((x) => x.name);
  return p.clients.filter((name) => !people.includes(name));
}

/** One invite card for each of the project's clients, and a line for any owner left without one. */
export function ProjectInvites({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const people = clientPeopleOf(firm, projectId);
  const without = ownersWithoutSignIn(firm, projectId);
  return (
    <div className="grid gap-3">
      {people.length > 0 && (
        <div className="grid items-start gap-3 xl:grid-cols-2">
          {people.map((person) => (
            <InviteCard key={person.id} personId={person.id} />
          ))}
        </div>
      )}
      {without.map((name) => (
        <AddOwnerEmail key={name} projectId={projectId} owner={name} />
      ))}
    </div>
  );
}

/** "Aditi · Not signed in · Resend" for each client: the Onboarding list's short line. */
export function InviteLine({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const people = clientPeopleOf(firm, projectId).filter((person) => firm.inviteOf(person.id));
  if (people.length === 0) return <p className="text-13 text-ink-soft">No client sign-in yet</p>;
  return (
    <ul className="grid gap-1">
      {people.map((person) => (
        <li key={person.id} className="flex flex-wrap items-center gap-x-2">
          <span className="text-15 text-ink">{person.first}</span>
          <InviteStatus personId={person.id} />
        </li>
      ))}
    </ul>
  );
}

const EMAIL_PROBLEM = {
  "not-allowed": "Only business development or the admin can add it.",
  owner: "This owner already has an email here.",
  email: "Write an email address, such as name@example.com.",
  "email-taken": "A staff member signs in with this email. Use the client's own.",
  "client-taken": "Another homeowner uses this email. Use this owner's own.",
  held: "Another BD person holds a client with this email. Ask the admin.",
} as const;

/** "No email for Anil": a box to add it, and the sign-in and invite follow (F34). */
function AddOwnerEmail({ projectId, owner }: { projectId: ProjectId; owner: string }) {
  const demo = useDemo();
  const actor = useActor();
  const pause = usePause();
  const id = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const first = owner.split(/\s+/)[0];
  return (
    <form
      className="glass-inner grid gap-2 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (pause.pending !== null) return;
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
          setError(EMAIL_PROBLEM.email);
          return;
        }
        setError("");
        const mail = email.trim();
        pause.start({
          verb: "Sending",
          what: `Invite for ${owner}, to ${mail}`,
          origin: event.currentTarget.querySelector("button"),
          commit: () => {
            const result = demo.addOwnerEmail(projectId, owner, mail, actor);
            if (result.ok) setEmail("");
            else setError(result.reason === "held" && result.duplicate ? heldWords(result.duplicate) : EMAIL_PROBLEM[result.reason]);
          },
        });
      }}
    >
      <label htmlFor={id} className="text-15 text-ink">
        No email for {owner}, so no sign-in yet. Add {first}&apos;s email to send the invite.
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="off"
          className={`${field} min-w-0 flex-1`}
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending !== null ? true : undefined}>
          Send invite
        </button>
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
