/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";
import { people } from "@/lib/firm-data";

// One architect's drawings page (their score for seniors and the admin; due dates and delays for a junior), named by the architect.

export async function generateMetadata({ params }: { params: Promise<{ person: string }> }): Promise<Metadata> {
  const id = (await params).person;
  const person = people.find((p) => p.id === id && p.role === "architect");
  return { title: person ? `${person.name} · Drawings` : "Drawings", robots: PRIVATE };
}

export default function ArchitectScoreLayout({ children }: { children: ReactNode }) {
  return children;
}
