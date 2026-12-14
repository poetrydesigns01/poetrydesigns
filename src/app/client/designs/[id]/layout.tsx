/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DESIGN_TITLES } from "@/lib/portal-data";

// A design item is named by its own title, "Door frames", the way its page heads it: the
// workflow's title for the item, the same on every house. Any other sheet is a "Design".

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: DESIGN_TITLES[id] ?? "Design" };
}

export default function DesignLayout({ children }: { children: ReactNode }) {
  return children;
}
