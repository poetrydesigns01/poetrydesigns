/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import type { AssetClass, EnquiryCapture, Facing, LeadSource, ProductPreference, ServiceKind } from "@/lib/bd-data";
import { DESK_HREF } from "@/lib/desk";
import { useDemo, useFirm, type EnquiryInput } from "@/lib/demo-store";
import { formatDate } from "@/lib/format";
import { ASSET_WORDS, CAPTURE_WORDS, FACING_WORDS, PRODUCT_WORDS, phoneKey, SERVICE_WORDS, UNDER_DISCUSSION } from "@/lib/prospects";
import { budgetWords } from "./bd-words";
import { Segmented } from "./bd-ui";
import { SourcePicker } from "./lead-source";
import { useActor, useMe } from "./prospect-bits";
import { capToToday, today } from "@/lib/clock";

// A new enquiry, short (step 1, D9): a walk-in or a phone call needs only four answers, each
// marked required: the phone (checked as it is typed: one held by anyone in the last twelve
// months blocks the save and says who holds it), the name, the locality and where the lead came
// from. Everything on Poetry's paper form (the plot, the home, the budget, how it was taken)
// sits in one closed section, "Plot and home: add now or later", all of it optional.

/** How an enquiry from each source is usually taken: picking the source sets it, and it can still be changed. */
const CAPTURE_FOR: Partial<Record<LeadSource, EnquiryCapture>> = {
  facebook: "online",
  instagram: "online",
  website: "online",
  "walk-in": "office",
  phone: "phone",
};

type Req = "phone" | "owner" | "locality" | "source" | "email";

const REQUIRED_WORDS: Record<Req, string> = {
  phone: "Add a 10-digit phone",
  owner: "Add the name",
  locality: "Add the locality",
  source: "Choose where the lead came from",
  email: "Write the email as name@example.com, or leave it empty",
};

/** Digits only, for the number fields kept as text so they can be empty. */
function num(text: string): number {
  const n = Number(text.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** A required field: its label says "Required" in words, and the control says so to a screen reader. */
function Required({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex h-full flex-col">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-15 font-semibold">{label}</span>
        <span className="text-13 text-ink-soft">Required</span>
      </span>
      <span className="mt-auto block pt-1.5">{children}</span>
      {error && (
        <span className="mt-1.5 block text-15 font-semibold text-brick" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid min-w-0 gap-4 border-t border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <legend className="lettering float-left mb-1 w-full text-ink-soft">{title}</legend>
      <div className="grid items-start gap-4 sm:grid-cols-2 [&>label]:h-auto">{children}</div>
    </fieldset>
  );
}

export function EnquiryForm() {
  const firm = useFirm();
  const demo = useDemo();
  const meId = useMe();
  const actor = useActor();
  const pause = usePause();
  const router = useRouter();
  const submitRef = useRef<HTMLButtonElement>(null);

  const [owner, setOwner] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [occupation, setOccupation] = useState("");
  const [familySize, setFamilySize] = useState("");
  const [layoutName, setLayoutName] = useState("");
  const [locality, setLocality] = useState("");
  const [plotNo, setPlotNo] = useState("");
  const [plotDimensions, setPlotDimensions] = useState("");
  const [plotArea, setPlotArea] = useState("");
  const [areaTyped, setAreaTyped] = useState(false);
  const [facing, setFacing] = useState<Facing | null>(null);
  const [service, setService] = useState<ServiceKind>("turnkey");
  const [assetClass, setAssetClass] = useState<AssetClass>("villa");
  const [product, setProduct] = useState<ProductPreference>("conventional");
  const [bedrooms, setBedrooms] = useState("");
  const [carParks, setCarParks] = useState("");
  const [budgetLakh, setBudgetLakh] = useState("");
  const [startBy, setStartBy] = useState("");
  const [referredBy, setReferredBy] = useState("");
  const [capture, setCapture] = useState<EnquiryCapture>("office");
  // Where the lead came from: one of the four answers asked for, so nothing is assumed.
  const [source, setSource] = useState<LeadSource | null>(null);
  const [enquiredOn, setEnquiredOn] = useState(today());
  const [tried, setTried] = useState(false);
  // Once registered, the enquiry holds its own phone: say so, not "blocked", while the page moves on.
  const [saved, setSaved] = useState(false);

  const duplicate = saved ? null : firm.findDuplicate(phone, email);
  const heldWords = duplicate ? `Already registered by ${duplicate.holderName}` : undefined;
  const me = firm.person(meId);
  const waiting = pause.pending !== null;

  const missing: Req[] = [];
  // Ten digits that are a number someone has: not one digit repeated ("0000000000").
  if (!phoneKey(phone) || /^(\d)\1{9}$/.test(phoneKey(phone))) missing.push("phone");
  if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) missing.push("email");
  if (!owner.trim()) missing.push("owner");
  if (!locality.trim()) missing.push("locality");
  if (!source) missing.push("source");
  const errorOf = (key: Req) => (tried && missing.includes(key) ? REQUIRED_WORDS[key] : undefined);

  const onDimensions = (value: string) => {
    setPlotDimensions(value);
    if (areaTyped) return;
    const numbers = value.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
    setPlotArea(numbers.length === 2 ? String(Math.round(numbers[0] * numbers[1])) : "");
  };

  const submit = () => {
    setTried(true);
    if (saved || waiting || duplicate || missing.length > 0 || !source) return;
    const dims = plotDimensions.trim();
    const enquiry: EnquiryInput = {
      owner: owner.trim(),
      layoutName: layoutName.trim(),
      locality: locality.trim(),
      service,
      assetClass,
      occupation: occupation.trim(),
      plotDimensions: !dims || /ft|m\b/i.test(dims) ? dims : `${dims} ft`,
      plotArea: Math.round(num(plotArea)),
      // Facing can wait until later: "" stands for "not given".
      facing: facing ?? "",
      startBy: startBy ? `${startBy}-01` : "",
      email: email.trim(),
      phone: phone.trim(),
      bedrooms: Math.round(num(bedrooms)),
      carParks: Math.round(num(carParks)),
      product,
      budget: Math.round(num(budgetLakh) * 100000),
      referredBy: referredBy.trim(),
      enquiredOn,
      familySize: Math.round(num(familySize)),
      plotNo: plotNo.trim() || undefined,
      capture,
      source,
    };
    const { registerProspect } = demo;
    pause.start({
      what: `Enquiry, ${enquiry.owner}`,
      origin: submitRef.current,
      commit: () => {
        // Recorded as whoever signed in; the lead goes to the BD person the screen is seen as.
        const result = registerProspect(enquiry, actor, meId);
        if (!result.ok) return;
        setSaved(true);
        router.push(DESK_HREF.prospect(result.id));
      },
    });
  };

  const text = (value: string, set: (v: string) => void, extra: Record<string, string | boolean> = {}) => (
    <input className={field} value={value} autoComplete="off" onChange={(e) => set(e.target.value)} {...extra} />
  );

  return (
    <>
      <StaffBoard
        place={UNDER_DISCUSSION}
        headline="New enquiry"
        back={{ label: `Back to ${UNDER_DISCUSSION}`, href: DESK_HREF.prospects }}
        chip={false}
      />

      <form
        className="mt-6 grid items-start gap-4 lg:mt-8 min-[1200px]:grid-cols-[minmax(0,1fr)_20rem]"
        noValidate
        aria-label="New enquiry"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="grid min-w-0 gap-4">
          <div className="glass-strong grid min-w-0 gap-4 p-4 sm:p-6">
            <div className="grid items-start gap-4 sm:grid-cols-2 [&>label]:h-auto">
              <Required label="Phone" error={duplicate?.on === "phone" ? heldWords : errorOf("phone")}>
                <input
                  className={`${field} ${duplicate?.on === "phone" ? "ring-2 ring-brick/60" : ""}`}
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  required
                  value={phone}
                  aria-invalid={duplicate?.on === "phone" || Boolean(errorOf("phone")) || undefined}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Required>
              <Required label="Name" error={errorOf("owner")}>
                {text(owner, setOwner, { autoComplete: "name", required: true, "aria-invalid": Boolean(errorOf("owner")) })}
              </Required>
              <Required label="Locality" error={errorOf("locality")}>
                {text(locality, setLocality, { required: true, "aria-invalid": Boolean(errorOf("locality")) })}
              </Required>
            </div>
            <SourcePicker
              label="Source"
              required
              error={errorOf("source")}
              value={source}
              onChange={(next) => {
                setSource(next);
                const taken = CAPTURE_FOR[next];
                if (taken) setCapture(taken);
              }}
            />
          </div>

          <details className="glass group min-w-0">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-laterite sm:px-6 [&::-webkit-details-marker]:hidden">
              <span className="grid min-w-0 gap-0.5">
                <span className="text-15 font-semibold text-ink">Plot and home: add now or later</span>
                <span className="text-13 text-ink-soft">Optional</span>
              </span>
              <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-ink-soft group-open:rotate-180" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.6}>
                <path d="M4 6l4 4 4-4" />
              </svg>
            </summary>
            <div className="grid min-w-0 gap-6 px-4 pb-4 sm:px-6 sm:pb-6">
              <Section title="Owner">
                <Field label="Email" error={duplicate?.on === "email" ? heldWords : errorOf("email")}>
                  <input
                    className={`${field} ${duplicate?.on === "email" ? "ring-2 ring-brick/60" : ""}`}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    value={email}
                    aria-invalid={duplicate?.on === "email" || undefined}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>
                <Field label="Occupation">{text(occupation, setOccupation)}</Field>
                <Field label="Family size">{text(familySize, setFamilySize, { inputMode: "numeric" })}</Field>
              </Section>

              <Section title="Plot">
                <Field label="Layout or community">{text(layoutName, setLayoutName)}</Field>
                <Field label="Plot no.">{text(plotNo, setPlotNo)}</Field>
                <Field label="Dimensions, ft">{text(plotDimensions, onDimensions, { placeholder: "40 x 60" })}</Field>
                <Field label="Area, sq ft">
                  {text(
                    plotArea,
                    (v) => {
                      setPlotArea(v);
                      setAreaTyped(v.trim() !== "");
                    },
                    { inputMode: "numeric" },
                  )}
                </Field>
                <Segmented
                  label="Facing"
                  showLabel
                  options={(Object.keys(FACING_WORDS) as Facing[]).map((f) => ({ id: f, label: f, title: FACING_WORDS[f] }))}
                  value={facing}
                  onChange={(f) => setFacing(f)}
                />
              </Section>

              <Section title="Home">
                <Segmented
                  label="Service"
                  showLabel
                  options={(Object.keys(SERVICE_WORDS) as ServiceKind[]).map((s) => ({ id: s, label: SERVICE_WORDS[s] }))}
                  value={service}
                  onChange={(s) => setService(s)}
                />
                <Segmented
                  label="Product"
                  showLabel
                  options={(Object.keys(PRODUCT_WORDS) as ProductPreference[]).map((s) => ({ id: s, label: PRODUCT_WORDS[s] }))}
                  value={product}
                  onChange={(s) => setProduct(s)}
                />
                <Segmented
                  className="sm:col-span-2"
                  label="Asset class"
                  showLabel
                  options={(Object.keys(ASSET_WORDS) as AssetClass[]).map((s) => ({ id: s, label: ASSET_WORDS[s] }))}
                  value={assetClass}
                  onChange={(s) => setAssetClass(s)}
                />
                <Field label="Bedrooms (BHK)">{text(bedrooms, setBedrooms, { inputMode: "numeric" })}</Field>
                <Field label="Car parks">{text(carParks, setCarParks, { inputMode: "numeric" })}</Field>
                <Field label="Budget, ₹ lakh" hint={num(budgetLakh) > 0 ? budgetWords(num(budgetLakh) * 100000) : undefined}>
                  {text(budgetLakh, setBudgetLakh, { inputMode: "decimal" })}
                </Field>
                <Field label="Start building">
                  <input type="month" className={field} value={startBy} min={today().slice(0, 7)} onChange={(e) => setStartBy(e.target.value)} />
                </Field>
              </Section>

              <Section title="How it came in">
                <Field label="Referred by">{text(referredBy, setReferredBy)}</Field>
                <Field label="Date of enquiry">
                  <input type="date" className={field} value={enquiredOn} max={today()} onChange={(e) => setEnquiredOn(capToToday(e.target.value || today()))} />
                </Field>
                <Segmented
                  className="sm:col-span-2"
                  label="Taken"
                  showLabel
                  options={(Object.keys(CAPTURE_WORDS) as EnquiryCapture[]).map((s) => ({ id: s, label: CAPTURE_WORDS[s] }))}
                  value={capture}
                  onChange={(s) => setCapture(s)}
                />
              </Section>
            </div>
          </details>
        </div>

        <aside className="grid gap-3 min-[1200px]:sticky min-[1200px]:top-6">
          <section aria-live="polite" aria-label="Duplicate check" className={duplicate ? "glass-strong grid gap-2 p-4 ring-2 ring-brick/50" : "glass grid gap-2 p-4"}>
            {duplicate ? (
              <>
                <span className="glass-chip chip-late justify-self-start">Blocked</span>
                <p className="text-17 font-semibold text-ink">
                  Already registered by {duplicate.holderName} on {formatDate(duplicate.since)}
                </p>
                <p className="text-13 text-ink-soft">
                  {duplicate.name} · same {duplicate.on} · held to {formatDate(duplicate.until)}
                </p>
                {duplicate.kind === "prospect" && duplicate.holder === meId ? (
                  <Link href={DESK_HREF.prospect(duplicate.ref)} className="btn btn-glass min-h-11 justify-self-start px-4 text-15">
                    Open {duplicate.name}
                  </Link>
                ) : (
                  <p className="text-13 text-ink-soft">Only the admin can reassign</p>
                )}
              </>
            ) : (
              <>
                <span className={`glass-chip justify-self-start ${phoneKey(phone) || email.includes("@") ? "chip-done" : ""}`}>
                  {phoneKey(phone) || email.includes("@") ? "Not registered" : "Phone and email checked live"}
                </span>
                {me && <p className="text-13 text-ink-soft">Advisor · {me.name}</p>}
              </>
            )}
          </section>

          {tried && missing.length > 0 && !duplicate && (
            <p className="glass px-4 py-3 text-15 font-semibold text-brick" role="alert">
              {missing.length === 1 ? REQUIRED_WORDS[missing[0]] : `${missing.length} required answers to fill`}
            </p>
          )}

          <button
            ref={submitRef}
            type="submit"
            className="btn btn-primary min-h-12 w-full"
            aria-disabled={duplicate || waiting ? true : undefined}
          >
            {saved ? "Registered" : duplicate ? "Cannot register" : "Register enquiry"}
          </button>
        </aside>
      </form>
    </>
  );
}
