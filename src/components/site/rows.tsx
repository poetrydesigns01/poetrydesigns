/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { Ref } from "react";
import { usePause } from "@/components/register/recording-pause";
import { useDemo } from "@/lib/demo-store";
import type { RequestView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";
import { Icon } from "./site-kit";
import { requestShortName } from "@/lib/words";

// A delivery to mark, with one press: the site's last step, "Received" (Requested · Accepted ·
// Dispatched · Received), order by order (audit F15): a request ordered in part stays open until
// every line is ordered and every order is in. Handing in a task and reviewing a junior's
// hand-in are in components/shared/task-action.tsx, on Today's rows and the task list.

/** The orders of a request on their way: written, not marked received. Oldest first. */
export function ordersToReceive(request: RequestView): RequestView["pos"] {
  return request.queued || request.deliveredAt ? [] : request.pos.filter((po) => !po.receivedAt);
}

/** "Order 0418". */
export function orderWords(poNo: string): string {
  return poNo.replace(/^PO-\d{4}-/, "Order ");
}

/** "Mark received" for an order on its way (the oldest, unless one is named). One press, then the pause. */
export function DeliveredButton({
  request,
  person,
  po,
  primary = false,
  ref,
}: {
  request: RequestView;
  person: PersonId;
  /** The order to mark; the oldest on its way when not named. */
  po?: string;
  primary?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const demo = useDemo();
  const pause = usePause();
  const waiting = ordersToReceive(request);
  const order = po ? waiting.find((x) => x.no === po) : waiting[0];
  // Only someone on the house's site marks its orders received (the store refuses anyone else).
  if (!order || !demo.mayActOnSite(request.projectId, person)) return null;
  // Named when there is more than one to tell apart.
  const named = waiting.length > 1 || request.stillToOrder !== null;
  return (
    <button
      ref={ref}
      type="button"
      className={`btn ${primary ? "btn-primary" : "btn-glass"} gap-2 btn-sm`}
      aria-disabled={pause.pending !== null ? true : undefined}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { receiveOrder } = demo;
        pause.start({
          what: `${requestShortName(request.no)}, ${orderWords(order.no).toLowerCase()} received`,
          origin: event.currentTarget,
          commit: () => void receiveOrder(request.no, order.no, person),
        });
      }}
    >
      <Icon name="truck" className="size-4.5" />
      {named ? `${orderWords(order.no)} received` : primary ? "Mark received" : "Received"}
    </button>
  );
}
