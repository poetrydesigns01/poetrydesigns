/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { DraftSpecSheet } from "@/components/specs/spec-sheet";
import { useFirm, useStoreReady } from "@/lib/demo-store";
import type { DraftId } from "@/lib/firm-data";
import { ONBOARDING } from "@/lib/prospects";
import { useTabTitle } from "@/components/shared/tab-title";
import { MissingRecord } from "./bd-ui";
import { draftName } from "./bd-words";

// A draft's spec sheet by its address: any draft this tab holds, else a plain "not found" card.

export function DraftSpecPage({ id }: { id: DraftId }) {
  const firm = useFirm();
  const ready = useStoreReady();
  const draft = firm.drafts.find((d) => d.id === id);
  useTabTitle(draft ? draftName({ id: draft.id, step1: draft.step1 ?? draft.prefill?.step1 }) : null, "Spec sheet");
  if (!ready) return null;
  if (!draft)
    return <MissingRecord place={ONBOARDING} words="No client in onboarding at this address" back={{ label: ONBOARDING, href: "/staff/bd/onboard" }} />;
  return <DraftSpecSheet draftId={draft.id} />;
}
