/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { requestNumberOf, sampleRequestParams } from "@/app/staff/request-guard";
import { RequestDetail } from "@/components/finance/request-detail";

// One material request: its lines and report on the left, the Zoho PO linked on the right.
// Any number opens, so a request sent in this tab can too; the sample's are built ahead.
export function generateStaticParams() {
  return sampleRequestParams();
}

export default function FinanceRequestPage({ params }: PageProps<"/staff/finance/requests/[no]">) {
  return (
    <Suspense>
      <DetailFromParams params={params} />
    </Suspense>
  );
}

async function DetailFromParams({ params }: { params: Promise<{ no: string }> }) {
  const no = requestNumberOf((await params).no);
  return <RequestDetail no={no} />;
}
