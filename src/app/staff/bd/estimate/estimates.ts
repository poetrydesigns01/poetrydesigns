/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ProjectId } from "@/lib/firm-data";

// The estimate pages built ahead of time (the sample's projects with an estimate on paper). A
// prerender list only: any project opens, and one with no estimate shows a "not found" card.

export const ESTIMATES: readonly ProjectId[] = ["kulkarni", "iyer-cottage", "sharma", "iyer"];
