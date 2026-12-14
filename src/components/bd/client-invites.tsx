/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { InviteCard, InviteStatus } from "@/components/invite/invite-card";
import { useFirm } from "@/lib/demo-store";
import type { Firm } from "@/lib/firm";
import type { Person, ProjectId } from "@/lib/firm-data";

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
      {without.length > 0 && (
        <p className="text-15 text-ink-soft">
          No email for {without.join(" and ")}, so no sign-in was made.
        </p>
      )}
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
