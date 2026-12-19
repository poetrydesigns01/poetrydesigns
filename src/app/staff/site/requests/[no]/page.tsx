/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { requestNumberOf, sampleRequestParams } from "@/app/staff/request-guard";
import { RequestMoved } from "@/components/site/request-moved";

// An older address of a site request (Poetry, 19 Dec: requests live in their stage's Order
// material tab). The address keeps working and says where the request is now. Any number opens,
// so a request raised in this tab can too; the sample's are built ahead.
export function generateStaticParams() {
  return sampleRequestParams();
}

export default function SiteRequestPage({ params }: PageProps<"/staff/site/requests/[no]">) {
  return (
    <Suspense>
      <RequestFromParams params={params} />
    </Suspense>
  );
}

async function RequestFromParams({ params }: { params: Promise<{ no: string }> }) {
  const no = requestNumberOf((await params).no);
  return <RequestMoved no={no} />;
}
