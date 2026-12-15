/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { formatDate } from "@/lib/format";
import { PASSWORD_RULE, useDemo, useFirm, useInvite, useStoreReady } from "@/lib/demo-store";

// The invite card: who set it up, the ID she signs in with from now on, and the password rule.
// Setting a password keeps a salted hash of it in this tab (never the password itself), makes
// her sign-in and opens her home. A link may be used again to set a new password: the office
// sends the same link when someone forgets theirs. That is for this build only (audit F63): with
// a back end each link is single use and expires, and a forgotten password gets a fresh link.

const input =
  "glass-field block min-h-12 w-full px-3.5 text-17 text-ink placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";

type Errors = { password?: string; again?: string; form?: string };

export function InviteForm({ token }: { token: string }) {
  const ready = useStoreReady();
  const invite = useInvite(token);
  const firm = useFirm();
  const { acceptInvite } = useDemo();
  const router = useRouter();
  const ids = useId();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  // The tab's own links are read in the browser: hold the card until then.
  if (!ready) return <section className="glass-strong min-h-80 p-5 sm:p-7" aria-label="Your invitation" />;

  if (!invite) {
    return (
      <section className="glass-strong grid gap-4 p-5 sm:p-7" aria-labelledby={`${ids}-title`}>
        <h1 id={`${ids}-title`} className="display text-22 leading-snug">
          This invite link is not known
        </h1>
        <p className="text-15 text-ink-soft">Ask Poetry&apos;s office to send a new invite link.</p>
        <Link href="/" className="btn btn-glass min-h-12 w-full">
          Go to sign in
        </Link>
      </section>
    );
  }

  const client = invite.role === "client";
  const by = firm.person(invite.createdBy)?.name;
  const heading = client
    ? `${by ?? "Poetry Designs"} has set up ${invite.projectName ?? "your home"} for you.`
    : `Welcome to Poetry Designs, ${invite.first}.`;
  const opens = client ? "your home" : "the portal";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const result = await acceptInvite(token, password, again);
    if (result.ok) {
      router.push(result.home);
      return;
    }
    setBusy(false);
    setErrors(result.reason === "rule" ? { password: result.words } : result.reason === "mismatch" ? { again: result.words } : { form: result.words });
  };

  return (
    <section className="glass-strong grid gap-5 p-5 sm:p-7" aria-labelledby={`${ids}-title`}>
      <div className="grid gap-1.5">
        <h1 id={`${ids}-title`} className="display text-22 leading-snug">
          {heading}
        </h1>
        <p className="text-15 text-ink-soft">Set a password to open {opens}.</p>
      </div>

      <div className="glass-inner grid gap-0.5 px-4 py-3">
        <p className="text-13 text-ink-soft">You sign in with the ID</p>
        <p className="figure text-17 font-semibold break-all text-ink">{invite.signInId}</p>
        <p className="text-13 text-ink-soft">Type it on the sign-in page with the password you set here.</p>
      </div>

      {invite.signedInAt && (
        <p className="text-15 text-ink">You first signed in on {formatDate(invite.signedInAt)}. A new password replaces the old one.</p>
      )}

      <form onSubmit={submit} className="grid gap-4" noValidate>
        <div>
          <label htmlFor={`${ids}-password`} className="block text-15 font-semibold">
            Choose a password
          </label>
          <p id={`${ids}-rule`} className="mt-0.5 text-15 text-ink-soft">
            {PASSWORD_RULE}
          </p>
          <input
            id={`${ids}-password`}
            type="password"
            autoComplete="new-password"
            required
            className={`${input} mt-1.5`}
            value={password}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? `${ids}-rule ${ids}-password-error` : `${ids}-rule`}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password || errors.form) setErrors({ ...errors, password: undefined, form: undefined });
            }}
          />
          {errors.password && (
            <p id={`${ids}-password-error`} className="mt-1.5 text-15 font-semibold text-brick" role="alert">
              {errors.password}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${ids}-again`} className="block text-15 font-semibold">
            Type it again
          </label>
          <input
            id={`${ids}-again`}
            type="password"
            autoComplete="new-password"
            required
            className={`${input} mt-1.5`}
            value={again}
            aria-invalid={errors.again ? true : undefined}
            aria-describedby={errors.again ? `${ids}-again-error` : undefined}
            onChange={(e) => {
              setAgain(e.target.value);
              if (errors.again || errors.form) setErrors({ ...errors, again: undefined, form: undefined });
            }}
          />
          {errors.again && (
            <p id={`${ids}-again-error`} className="mt-1.5 text-15 font-semibold text-brick" role="alert">
              {errors.again}
            </p>
          )}
        </div>
        {errors.form && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {errors.form}
          </p>
        )}
        <button type="submit" className="btn btn-primary mt-1 min-h-12 w-full" aria-busy={busy || undefined}>
          Set password and open {opens}
        </button>
      </form>
    </section>
  );
}
