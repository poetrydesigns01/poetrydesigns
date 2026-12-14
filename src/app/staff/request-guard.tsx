/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { sampleRequestNumbers } from "@/lib/clean-start";

// The material request pages, for the project engineer and for procurement, open any number in
// the address: one raised in this tab after the seed ones has a number the server has never
// seen. The page itself reads the tab's records and shows a plain "not found" card for a
// number no request has (S2), never the missing page.

/** The request number in an address segment, as typed. */
export function requestNumberOf(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** The sample's request numbers, for prerendering the request pages only (never to gate a page). */
export function sampleRequestParams(): { no: string }[] {
  return sampleRequestNumbers().map((no) => ({ no }));
}
