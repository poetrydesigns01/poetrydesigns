/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { usePause } from "@/components/register/recording-pause";
import { CLIENT_DETAIL_FIELDS, CLIENT_DETAIL_WORDS, CLIENT_DETAILS_PROBLEM_WORDS, type ClientDetailsProblem } from "@/lib/client-start";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ClientDetailField, ProjectId } from "@/lib/firm-data";
import type { ClientDetailsView } from "@/lib/onboard";
import { emailKey, phoneKey } from "@/lib/prospects";

// "Check your details": her name, phone, email and site address as Poetry has them. "These are
// right" records a confirmation; "Edit" opens the four fields and "Save" records only what she
// changed. A blank detail cannot be confirmed: the button opens the form at that field instead. The same checks the store makes run before the pause, so a refusal shows at once
// beside its field instead of after five seconds.

const INPUT = "glass-field block min-h-12 w-full px-3 text-17 text-ink";

type Values = Record<ClientDetailField, string>;

const INPUT_TYPES: Record<ClientDetailField, { type: string; autoComplete: string; inputMode?: "tel" | "email" }> = {
  name: { type: "text", autoComplete: "name" },
  phone: { type: "tel", autoComplete: "tel", inputMode: "tel" },
  email: { type: "email", autoComplete: "email", inputMode: "email" },
  address: { type: "text", autoComplete: "street-address" },
};

/** The first problem with the values, by field, as the store would refuse them. */
function problemOf(
  values: Values,
  now: ClientDetailsView,
  emailTaken: (email: string) => boolean,
): { field: ClientDetailField; reason: ClientDetailsProblem } | null {
  if (values.name.trim().replace(/\s+/g, " ").length < 2) return { field: "name", reason: "name" };
  if (!phoneKey(values.phone)) return { field: "phone", reason: "phone" };
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) return { field: "email", reason: "email" };
  if (emailKey(values.email) !== emailKey(now.email) && emailTaken(values.email)) return { field: "email", reason: "email-taken" };
  if (!values.address.trim()) return { field: "address", reason: "address" };
  return null;
}

export function StartDetails({ projectId, details }: { projectId: ProjectId; details: ClientDetailsView }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Values>(() => pick(details));
  const [problem, setProblem] = useState<{ field: ClientDetailField; reason: ClientDetailsProblem } | null>(null);
  // The field to focus once the form opens (a blank detail to fill in).
  const focusOn = useRef<ClientDetailField | null>(null);
  const busy = pause.pending !== null;
  const blank = CLIENT_DETAIL_FIELDS.find((field) => !details[field].trim());

  useEffect(() => {
    if (!editing || !focusOn.current) return;
    document.getElementById(`${id}-${focusOn.current}`)?.focus();
    focusOn.current = null;
  }, [editing, id]);

  const confirm = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const { confirmClientDetails } = demo;
    pause.start({ what: "Your details, confirmed", origin: event.currentTarget, commit: () => confirmClientDetails(projectId) });
  };

  const save = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const taken = (email: string) => firm.people.some((p) => p.id !== details.personId && emailKey(p.email ?? "") === emailKey(email));
    const found = problemOf(values, details, taken);
    setProblem(found);
    if (found) {
      document.getElementById(`${id}-${found.field}`)?.focus();
      return;
    }
    const patch = { ...values };
    const { changeClientDetails } = demo;
    pause.start({
      what: "Your details",
      origin: event.currentTarget,
      commit: () => {
        const result = changeClientDetails(projectId, patch);
        if (result.ok) setEditing(false);
        else setProblem({ field: fieldOf(result.reason), reason: result.reason });
      },
    });
  };

  if (editing) {
    return (
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {CLIENT_DETAIL_FIELDS.map((field) => {
            const error = problem?.field === field ? CLIENT_DETAILS_PROBLEM_WORDS[problem.reason] : undefined;
            const t = INPUT_TYPES[field];
            return (
              <label key={field} className={`grid gap-1.5 ${field === "address" ? "sm:col-span-2" : ""}`} htmlFor={`${id}-${field}`}>
                <span className="text-15 font-semibold text-ink">{CLIENT_DETAIL_WORDS[field]}</span>
                <input
                  id={`${id}-${field}`}
                  type={t.type}
                  inputMode={t.inputMode}
                  autoComplete={t.autoComplete}
                  value={values[field]}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-${field}-error` : undefined}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setValues((v) => ({ ...v, [field]: value }));
                  }}
                  className={INPUT}
                />
                {error && (
                  <span id={`${id}-${field}-error`} className="late-text text-15" role="alert">
                    {error}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" aria-disabled={busy ? true : undefined} onClick={save}>
            Save
          </button>
          <button
            type="button"
            className="btn btn-glass"
            onClick={() => {
              setEditing(false);
              setProblem(null);
              setValues(pick(details));
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <dl className="glass-inner grid gap-3 p-4 sm:grid-cols-2">
        {CLIENT_DETAIL_FIELDS.map((field) => (
          <div key={field} className={`grid min-w-0 ${field === "address" ? "sm:col-span-2" : ""}`}>
            <dt className="lettering text-ink-soft">{CLIENT_DETAIL_WORDS[field]}</dt>
            <dd className="break-words text-17 text-ink">{details[field] || "Not given yet"}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        {!details.done && blank && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setValues(pick(details));
              setProblem({ field: blank, reason: blank });
              focusOn.current = blank;
              setEditing(true);
            }}
          >
            Add your {CLIENT_DETAIL_WORDS[blank].toLowerCase()}
          </button>
        )}
        {!details.done && !blank && (
          <button type="button" className="btn btn-primary" aria-disabled={busy ? true : undefined} onClick={confirm}>
            These are right
          </button>
        )}
        <button
          type="button"
          className="btn btn-glass"
          onClick={() => {
            setValues(pick(details));
            setProblem(null);
            setEditing(true);
          }}
        >
          Edit
        </button>
      </div>
    </div>
  );
}

function pick(d: ClientDetailsView): Values {
  return { name: d.name, phone: d.phone, email: d.email, address: d.address };
}

function fieldOf(reason: ClientDetailsProblem): ClientDetailField {
  if (reason === "email-taken" || reason === "email") return "email";
  if (reason === "phone" || reason === "address" || reason === "name") return reason;
  return "name";
}
