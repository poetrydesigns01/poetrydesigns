/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MISSING_TITLE } from "@/app/shared-metadata";

// A demand letter is named by its instalment, raised or not, as the payments screen counts
// them: instalments 1 to 10, and the sign-up (0) when the office raised a letter for the rest of it.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const n = /^\d+$/.test(id) ? Number(id) : -1;
  return { title: n === 0 ? "Demand letter, sign-up" : n >= 1 && n <= 10 ? `Demand letter, instalment ${n}` : MISSING_TITLE };
}

export default function DemandLetterLayout({ children }: { children: ReactNode }) {
  return children;
}
