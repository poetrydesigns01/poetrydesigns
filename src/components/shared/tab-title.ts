/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { useEffect } from "react";
import { SITE_NAME } from "@/app/shared-metadata";

/**
 * Names the browser tab after the record on screen: "MR-2026-0141 · Requests · Poetry Designs",
 * or with no place "Terrace jacuzzi specification, revised · Poetry Designs". The server cannot
 * know the tab's records, so its title is the place alone; this one is set once the record is
 * read, and the place's title comes back when the screen goes.
 */
export function useTabTitle(name: string | null | undefined, place?: string): void {
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    const mine = [name, place, SITE_NAME].filter(Boolean).join(" · ");
    document.title = mine;
    return () => {
      // Only put the place's title back if nothing has named the tab since (the next page may have).
      if (document.title === mine) document.title = before;
    };
  }, [name, place]);
}
