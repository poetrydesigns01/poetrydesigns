/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRef } from "react";
import { Initials, Panel } from "@/components/admin/glass-kit";
import { InviteCard, InviteStatus } from "@/components/invite/invite-card";
import { usePause } from "@/components/register/recording-pause";
import { inviteStatusWords } from "@/lib/clean-start";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { Person, ProjectId } from "@/lib/firm-data";

// The project's clients and their sign-in (S5): who has signed in to the portal, and for anyone
// who has not, the invite card with the ID, the link and the three ways to send it (business
// development and the admin, who look after the client). Everyone else reads the status only.

type FirmLike = ReturnType<typeof useFirm>;

/** The client people of a project: the ones who can sign in to its portal. */
export function projectClients(firm: FirmLike, projectId: ProjectId): Person[] {
  return firm.people.filter((person) => person.role === "client" && firm.isClientOf(projectId, person.id));
}

/** When a client first signed in, or undefined: the project's own sign-in date first. */
function signedInAtOf(firm: FirmLike, personId: string, projectId: ProjectId): string | undefined {
  return firm.inviteOf(personId)?.signedInAt ?? firm.signedInOn(personId, projectId);
}

/** Whether any client of the project still has to sign in. */
export function clientsToSignIn(firm: FirmLike, projectId: ProjectId): boolean {
  return projectClients(firm, projectId).some((c) => !signedInAtOf(firm, c.id, projectId));
}

export function ClientSignIn({ projectId, canSend }: { projectId: ProjectId; canSend: boolean }) {
  const firm = useFirm();
  const clients = projectClients(firm, projectId);
  if (clients.length === 0) return null;
  // Not signed in yet, with an invite, and this person sends invites: the whole card, so the link
  // goes out from here. Everyone else is a row with their status.
  const cards = canSend ? clients.filter((c) => !signedInAtOf(firm, c.id, projectId) && firm.inviteOf(c.id)) : [];
  const rows = clients.filter((c) => !cards.includes(c));
  return (
    <>
      {cards.map((client) => (
        <InviteCard key={client.id} personId={client.id} headingLevel={2} />
      ))}
      {rows.length > 0 && (
        <Panel title="Client sign-in">
          <ul className="grid gap-1">
            {rows.map((client) => (
              <ClientRow key={client.id} client={client} projectId={projectId} canSend={canSend} />
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function ClientRow({ client, projectId, canSend }: { client: Person; projectId: ProjectId; canSend: boolean }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const button = useRef<HTMLButtonElement>(null);
  const invite = firm.inviteOf(client.id);
  const signedInAt = signedInAtOf(firm, client.id, projectId);

  return (
    <li className="glass-row flex flex-wrap items-center gap-3 px-3 py-2">
      <Initials name={client.name} />
      <span className="grid min-w-0 flex-1 basis-40">
        <span className="truncate text-15 font-semibold">{client.name}</span>
        {invite && <span className="figure truncate text-13 text-ink-soft">{invite.signInId}</span>}
      </span>
      {invite ? (
        <InviteStatus token={invite.token} resend={canSend} />
      ) : signedInAt ? (
        <span className="glass-chip chip-done">{inviteStatusWords(signedInAt)}</span>
      ) : canSend ? (
        <button
          ref={button}
          type="button"
          className="btn btn-glass min-h-11 px-4 text-15"
          aria-disabled={pause.pending !== null}
          onClick={() => {
            if (pause.pending !== null) return;
            const { inviteLink } = demo;
            pause.start({ what: `An invite link for ${client.name}`, origin: button.current, commit: () => inviteLink(client.id) });
          }}
        >
          Make invite link
        </button>
      ) : (
        <span className="glass-chip chip-waiting">No invite yet</span>
      )}
    </li>
  );
}
