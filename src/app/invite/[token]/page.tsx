/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { InviteForm } from "./invite-form";

// Accepting an invite, for a client or a member of staff. The page says which ID they sign in
// with and the password rule; setting a password makes their sign-in in this tab (a salted
// hash, never the password) and opens their home, signed in. It is their first screen, so it
// is set like the sign-in page: the firm's name as a masthead and the promise under it on the
// glass backdrop, the form in a frosted card beside them. Any token opens the page; one this
// tab does not know says so.

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="glass-world flex min-h-svh flex-1 flex-col text-ink">
      <div className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-6 px-4 py-6 sm:gap-10 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-16">
        <div className="grid min-w-0 justify-items-start gap-2.5 sm:gap-3.5">
          <Link href="/" className="inline-flex max-w-full" aria-label="Poetry Designs, sign in">
            <Brand size="hero" />
          </Link>
          <p className="display text-22 leading-tight sm:text-32">From concept to reality.</p>
        </div>
        <Suspense fallback={<section className="glass-strong min-h-80 p-5 sm:p-7" aria-label="Your invitation" />}>
          <InviteFromParams params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function InviteFromParams({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteForm token={token} />;
}
