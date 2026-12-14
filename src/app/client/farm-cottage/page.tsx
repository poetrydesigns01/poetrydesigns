/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { redirect } from "next/navigation";

// Each house has the same pages now, chosen in her person menu, so the cottage's own page is
// retired: the address goes home (next.config.ts sends it there first).
export default function FarmCottagePage() {
  redirect("/client");
}
