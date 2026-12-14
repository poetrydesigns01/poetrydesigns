/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { redirect } from "next/navigation";

// Revised pricing for any of her houses is on /client/pricing; this older address goes there.
export default function CottageEstimatePage() {
  redirect("/client/pricing");
}
