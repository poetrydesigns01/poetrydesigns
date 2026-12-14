/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { usePause } from "@/components/register/recording-pause";
import { inviteMessage, inviteStatusWords, inviteUrl, mailtoLink, whatsAppLink } from "@/lib/clean-start";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { InviteView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";

// One invite card for clients and staff alike (S5): the ID they sign in with, the link, and
// three ways to send it: Copy link, Share on WhatsApp (a plain wa.me link with the message) and
// Email again (a mailto: link). Nothing is sent from the portal; the phone or mail app opens
// with the words filled in. The status line says whether they have signed in, with Resend.

const noSubscribe = () => () => {};

/** The site's address, read once the page is in the browser ("" on the server, so nothing mismatches). */
function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
}

/** The invite a card shows: by its token, or a person's newest. */
function useInviteOf(token?: string, personId?: PersonId): InviteView | undefined {
  const firm = useFirm();
  return token ? firm.inviteFor(token) : personId ? firm.inviteOf(personId) : undefined;
}

/**
 * "Not signed in · Resend" or "Signed in 4 Dec", as a chip with its words (colour is never the
 * only signal). Resend records the invite as sent again, after the five-second pause. Pass the
 * token or the person; renders nothing when there is no invite.
 */
export function InviteStatus({ token, personId, resend = true }: { token?: string; personId?: PersonId; resend?: boolean }) {
  const invite = useInviteOf(token, personId);
  const demo = useDemo();
  const pause = usePause();
  const button = useRef<HTMLButtonElement>(null);
  if (!invite) return null;
  const signedIn = !!invite.signedInAt;
  return (
    <p className="flex flex-wrap items-center gap-2 text-15">
      <span className={`glass-chip ${signedIn ? "chip-done" : "chip-waiting"}`}>{inviteStatusWords(invite.signedInAt)}</span>
      {!signedIn && resend && (
        <button
          ref={button}
          type="button"
          className="btn btn-quiet min-h-11 px-3 text-15"
          onClick={() =>
            pause.start({
              verb: "Sending",
              what: `The invite to ${invite.name} again`,
              origin: button.current,
              commit: () => demo.resendInvite(invite.personId),
            })
          }
        >
          Resend
        </button>
      )}
      {invite.resentAt && !signedIn && <span className="text-13 text-ink-soft">Sent again</span>}
    </p>
  );
}

/**
 * The invite card: who it is for, the ID they sign in with, the link and the three buttons,
 * and the status line. Pass the invite's token, or a person (their newest invite). With no
 * invite yet it says so in one line.
 */
export function InviteCard({
  token,
  personId,
  className = "",
  headingLevel = 3,
}: {
  token?: string;
  personId?: PersonId;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const invite = useInviteOf(token, personId);
  const origin = useOrigin();
  const [copied, setCopied] = useState<"" | "done" | "failed">("");
  const Heading = headingLevel === 2 ? "h2" : "h3";

  if (!invite) {
    return (
      <section className={`glass grid gap-1 p-4 ${className}`}>
        <Heading className="text-17 font-semibold text-ink">No invite yet</Heading>
        <p className="text-15 text-ink-soft">An invite link is made when the workspace opens or the person is added.</p>
      </section>
    );
  }

  const url = origin ? inviteUrl(invite, origin) : invite.link;
  const message = inviteMessage(invite, url);
  const subject = invite.role === "client" ? `Your home on Poetry Designs${invite.projectName ? `: ${invite.projectName}` : ""}` : "Your Poetry Designs sign-in";
  const hasPhone = invite.phone.replace(/\D/g, "").length >= 10;
  const hasEmail = /\S+@\S+\.\S+/.test(invite.email);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <section className={`glass grid gap-4 p-4 sm:p-5 ${className}`} aria-label={`Invite for ${invite.name}`}>
      <div className="grid gap-1">
        <Heading className="text-17 font-semibold text-ink">Invite for {invite.name}</Heading>
        <InviteStatus token={invite.token} />
      </div>

      <dl className="grid gap-3 text-15">
        <div className="grid gap-0.5">
          <dt className="text-13 text-ink-soft">Signs in with the ID</dt>
          <dd className="figure font-semibold break-all text-ink">{invite.signInId}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-13 text-ink-soft">Invite link</dt>
          <dd className="break-all text-ink">{url}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary min-h-11 px-4 text-15" onClick={copy}>
          Copy link
        </button>
        {hasPhone ? (
          <a className="btn btn-glass min-h-11 px-4 text-15" href={whatsAppLink(invite.phone, message)} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp
          </a>
        ) : (
          <button type="button" className="btn btn-glass min-h-11 px-4 text-15" disabled aria-describedby={`invite-nophone-${invite.token}`}>
            Share on WhatsApp
          </button>
        )}
        {hasEmail ? (
          <a className="btn btn-glass min-h-11 px-4 text-15" href={mailtoLink(invite.email, subject, message)}>
            Email again
          </a>
        ) : (
          <button type="button" className="btn btn-glass min-h-11 px-4 text-15" disabled aria-describedby={`invite-noemail-${invite.token}`}>
            Email again
          </button>
        )}
      </div>
      <p className="text-13 text-ink-soft" aria-live="polite">
        {copied === "done" ? "Link copied." : copied === "failed" ? "Could not copy. Select the link above and copy it." : ""}
        {!hasPhone && <span id={`invite-nophone-${invite.token}`}> No phone number to share on WhatsApp.</span>}
        {!hasEmail && <span id={`invite-noemail-${invite.token}`}> No email address to send to.</span>}
      </p>
    </section>
  );
}
