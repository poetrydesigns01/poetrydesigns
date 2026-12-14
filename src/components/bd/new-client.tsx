/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { IconPlus } from "@/components/architect/glass-ui";
import { usePause } from "@/components/register/recording-pause";
import { DESK_HREF } from "@/lib/desk";
import { useDemo, useFirm } from "@/lib/demo-store";
import { useActor } from "./prospect-bits";

// "+ New client": a client who came without an enquiry (a referral who paid at the office, a
// repeat client) starts onboarding on a new, empty draft. A lead who pays the sign-up gets one
// too, filled in from the enquiry (Sign-up paid on the lead). No slots and no limit. Business
// development and the admin may start one; anyone else sees nothing.

export function NewClientButton({ className = "" }: { className?: string }) {
  const firm = useFirm();
  const demo = useDemo();
  const actor = useActor();
  const pause = usePause();
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const role = firm.person(actor)?.role;
  if (role !== "bd" && role !== "admin") return null;
  const waiting = pause.pending !== null;

  return (
    <button
      ref={button}
      type="button"
      className={className}
      aria-disabled={waiting || undefined}
      onClick={() => {
        if (waiting) return;
        const { createDraft } = demo;
        pause.start({
          what: "A new client in Onboarding",
          origin: button.current,
          commit: () => {
            const id = createDraft(actor);
            if (id) router.push(DESK_HREF.onboard(id));
          },
        });
      }}
    >
      <IconPlus />
      New client
    </button>
  );
}
