/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { useDemoState } from "@/lib/demo-core";
import { sessionAccount, signInSwitchedOff, useClientHouse, useDemo, useStoreReady } from "@/lib/demo-store";
import { homeHref } from "@/lib/staff-routes";
import { ArrivalVeil } from "./arrival-veil";

// The client's and staff screens open only after signing in on the first screen. The
// session lives in the tab, so the server cannot know it: the server and the first client
// pass draw the screen hidden, and it shows once the tab's state is read and holds a
// session. A visitor with no session is sent back to sign in and never sees the screen.
// The server's copy is drawn from the server's own state (the seed on one fixed day, never
// the clock: lib/demo-core.tsx), and the first client pass hydrates with that same state, so a
// page prerendered on one day hydrates on any other. A page can finish hydrating after this
// gate opens, so on a hard load it would show that copy and then flip. The screen is therefore
// drawn afresh once, when the tab's state is first read (the key below), and every hook in it
// starts from the tab's events, its dataset and the real day. After that the gate stays open
// across navigations, so nothing remounts.

// Each area opens only for its own people: the homeowner's screens for the client, the staff
// screens for the team. Anyone else is sent to their own home: the staff to their Projects page
// (lib/staff-routes.ts), the client to her house. A sign-in made in this tab from an invite
// counts the same as the sample's own accounts.
export function SessionGate({ area, children }: { area: "client" | "staff"; children: ReactNode }) {
  const onClient = useStoreReady();
  const { session, clientProject, setClientProject, signOut } = useDemo();
  const state = useDemoState();
  const house = useClientHouse();
  const router = useRouter();
  const belongs = session !== null && (area === "client") === (session.role === "client");
  // A person the admin deactivated, or a session that is no account of the role it claims (one
  // written into the tab's storage by hand): the session is closed, and the screen never shows.
  const account = session ? sessionAccount(session, state) : undefined;
  const off =
    onClient && session !== null && (!account || account.role !== session.role || signInSwitchedOff(account.person, state));
  const open = onClient && belongs && !off;

  useEffect(() => {
    if (off) signOut();
  }, [off, signOut]);

  useEffect(() => {
    if (!onClient) return;
    if (session === null) router.replace("/");
    else if (!belongs) router.replace(sessionAccount(session)?.home ?? homeHref(session.role));
  }, [onClient, session, belongs, router]);

  // A client's chosen house is always one of hers: the first, when the tab names another
  // (a new client signing in after the sample's, or a house she no longer holds).
  useEffect(() => {
    if (!onClient || area !== "client" || !house.projectId || house.projectId === clientProject) return;
    setClientProject(house.projectId);
  }, [onClient, area, house.projectId, clientProject, setClientProject]);

  return (
    <>
      <div key={onClient ? "tab" : "seed"} className={open ? "contents" : "hidden"} aria-busy={open ? undefined : true}>
        {children}
      </div>
      {/* While the gate is shut (a hard load, before the tab is read) the ground and the
          name stand in, so the first paint is the portal's own and not an empty page. */}
      {!open && (
        <div aria-hidden="true" className="on-dark fixed inset-0 z-40 bg-rosewood text-lime">
          <p className="flex px-4 pt-6 sm:px-8">
            <Brand />
          </p>
        </div>
      )}
      <ArrivalVeil />
    </>
  );
}
