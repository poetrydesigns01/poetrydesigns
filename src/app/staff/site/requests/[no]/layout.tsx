/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

// An older address of one of the site's requests: the page says where it is now (its stage's
// Order material tab). Any number opens; the page says when no request has it.

export const metadata: Metadata = { title: "Request · Tasks" };

export default function SiteRequestLayout({ children }: { children: ReactNode }) {
  return children;
}
