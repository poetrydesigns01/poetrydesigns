/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { RequestView, SiteRequestView } from "./firm";

// The site-safe projection of a material request (Poetry, 19 Dec): the site (Project Managers
// and site engineers) never sees a vendor, a rate or a PO's money. Every site screen reads a
// request through this, never the office's RequestView. Pure.

/** A request with its orders stripped to when, how much and whether it came. */
export function siteRequestView(r: RequestView | SiteRequestView): SiteRequestView {
  return {
    ...r,
    pos: r.pos.map((po) => ({
      no: po.no,
      requestNo: po.requestNo,
      at: po.at,
      receivedAt: po.receivedAt,
      receivedBy: po.receivedBy,
      lines: po.lines.map((l) => ({ lineId: l.lineId, qty: l.qty })),
    })),
  };
}

/** "Order 1", "Order 2": a request's orders as the site counts them, oldest first (never the PO number). */
export function siteOrderWords(r: Pick<SiteRequestView, "pos">, poNo: string): string {
  const order = [...r.pos].sort((a, b) => a.at.localeCompare(b.at)).findIndex((po) => po.no === poNo);
  return `Order ${order >= 0 ? order + 1 : 1}`;
}
