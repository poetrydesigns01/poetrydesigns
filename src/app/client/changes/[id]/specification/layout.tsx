/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

// A revised specification is named for what it is; the page heads it with its own title.

export const metadata: Metadata = { title: "Revised specification" };

export default function SpecificationLayout({ children }: { children: ReactNode }) {
  return children;
}
