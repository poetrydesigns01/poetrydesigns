/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

// One of the site's requests. Any number opens; the page says when no request has it.

export const metadata: Metadata = { title: "Request · My requests" };

export default function SiteRequestLayout({ children }: { children: ReactNode }) {
  return children;
}
