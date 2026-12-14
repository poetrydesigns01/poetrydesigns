/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { NoHouse } from "@/components/client-home/no-house";
import { Chat } from "@/components/thread/chat";
import { useClientHouse, useDemo } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";

// The client's update log: one chat about the house she is looking at, with her architects,
// business development and the office (the site team is not in it; its weekly photos reach her
// on the home and the timeline, posted by the site team).

export default function UpdatesPage() {
  const demo = useDemo();
  const house = useClientHouse();
  const viewer: PersonId = demo.actor();
  if (!house.projectId) return <NoHouse title="Updates" />;

  return (
    <div className="chat-page mx-auto w-full max-w-4xl px-3 pt-3 sm:px-6 lg:py-6">
      <Chat key={house.projectId} projectId={house.projectId} viewer={viewer} title="Your team" heading="h1" fill="client" role="client" />
    </div>
  );
}
