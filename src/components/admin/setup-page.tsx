/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { field } from "@/components/register/chips";
import { EmailPreview } from "@/components/register/email-preview";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import type { ReadinessKey } from "@/lib/clean-start";
import { sessionPersonOf, useDemo, useFirm, useReadiness, useStoreReady } from "@/lib/demo-store";
import { emailRules, SITE_ROLE_WORDS, type CategoryId } from "@/lib/firm-data";
import { postFirst, postHolder } from "@/lib/posts";
import { addDays, formatShortDate, formatStampShort, inr } from "@/lib/format";
import { PROGRESS_MIN_PHOTOS, siteReminderRules, type SiteReminderRule } from "@/lib/site-data";
import type { SpecId } from "@/lib/spec-sheets";
import { stageFigure, stageName } from "@/lib/words";
import { vendorWhat } from "./admin-data";
import { CatalogueTab } from "./catalogue-tab";
import { DrawingsTab } from "./drawings-tab";
import { FeeRuleTab } from "./fee-rule";
import { RequiredField } from "./form-bits";
import { LooksRight, useIsAdmin } from "./get-ready";
import { Count, Empty, GlassTable, Icon, Panel, Segments } from "./glass-kit";
import { ProjectTypesTab, type TypeTarget } from "./project-types-tab";
import { RackRatesTab } from "./rack-rates-tab";
import { SampleDataLine } from "./sample-data";
import { SpecsTab } from "./spec-editor";
import { StageMaterialsTab } from "./stage-materials-tab";
import { TemplatesTab } from "./templates-tab";
import { StruckNote, TwoStepDelete } from "./two-step-delete";
import { WorkflowTab } from "./workflow-tab";

// The admin's setup, one tab at a time: the project types (each type's instalments, drawing
// list, stage materials and spec on one card), then each of those to change, the rack rates,
// the material catalogue, vendors, the architect fee, who is told what (the email rules and the
// reminders), the read-only workflow and the platform. The tab is in the address (`?tab=`), so
// the "Get Poetry ready" checklist can open the right one; with none named, Setup opens on the
// first part of the checklist not done yet. Above the tabs, the "Sample data" line.

type Tab =
  | "types"
  | "instalments"
  | "specs"
  | "rack-rates"
  | "drawings"
  | "stage-materials"
  | "catalogue"
  | "vendors"
  | "fees"
  | "emails"
  | "workflow"
  | "platform";

const TABS: { id: Tab; label: string }[] = [
  { id: "types", label: "Project types" },
  { id: "instalments", label: "Instalments" },
  { id: "specs", label: "Specs" },
  { id: "rack-rates", label: "Rack rates" },
  { id: "drawings", label: "Drawings" },
  { id: "stage-materials", label: "Stage materials" },
  { id: "catalogue", label: "Catalogue" },
  { id: "vendors", label: "Vendors" },
  { id: "fees", label: "Fees" },
  { id: "emails", label: "Notifications" },
  { id: "workflow", label: "Workflow" },
  { id: "platform", label: "Platform" },
];

const HEADLINES: Record<Tab, string> = {
  types: "Project types",
  instalments: "Stages and instalments",
  specs: "Spec sheets",
  "rack-rates": "Rack rates",
  drawings: "Drawing lists",
  "stage-materials": "Stage materials",
  catalogue: "Material catalogue",
  vendors: "Vendors",
  fees: "Architect fee",
  emails: "Who is told what",
  workflow: "Project workflow",
  platform: "Platform",
};

/** Older addresses: "templates" was the instalments tab, "rates" the rack rates. */
const ALIASES: Record<string, Tab> = { templates: "instalments", rates: "rack-rates" };

/** The checklist line each tab answers, and what "Looks right" says there. */
const CHECKS: Partial<Record<Tab, { key: ReadinessKey; words: string }>> = {
  types: { key: "types", words: "Poetry's four project types are filled in to start with. Change what is different, or keep them." },
  specs: { key: "specs", words: "Poetry's spec sheets and rates are filled in to start with. Change what is different, or keep them." },
  "rack-rates": { key: "rack", words: "Some rack rates are still to enter. Enter them, or keep the list as it is." },
  "stage-materials": { key: "materials", words: "Each stage's materials are filled in to start with. Change what is different, or keep them." },
  vendors: { key: "vendors", words: "Add the vendors Poetry buys from. The material catalogue is filled in to start with." },
  catalogue: { key: "vendors", words: "The material catalogue is filled in to start with. Change what is different, or keep it." },
  fees: { key: "fees", words: "The hourly fee is filled in to start with. Change it if it is different, or keep it." },
};

function tabOf(asked: string | null): Tab | null {
  if (!asked) return null;
  if (ALIASES[asked]) return ALIASES[asked];
  return TABS.some((t) => t.id === asked) ? (asked as Tab) : null;
}

export function SetupPage() {
  const demo = useDemo();
  const firm = useFirm();
  const ready = useReadiness();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // With no tab named, open on the first part of the checklist not done that lives here.
  const firstOpen = ready.lines.find((l) => !l.done && (Object.values(CHECKS).some((c) => c?.key === l.key)));
  const fallback = (Object.keys(CHECKS) as Tab[]).find((t) => CHECKS[t]?.key === firstOpen?.key) ?? "types";
  const asked = tabOf(params.get("tab"));
  const tab = asked ?? fallback;
  // Opened with no tab (the menu), the tab it lands on is pinned in the address once the tab's
  // records are read, so a save that finishes its line does not move the page to the next one.
  const storeReady = useStoreReady();
  useEffect(() => {
    if (storeReady && !asked) router.replace(`${pathname}?tab=${fallback}`, { scroll: false });
  }, [storeReady, asked, fallback, pathname, router]);
  const typeParam = params.get("type");
  const category = firm.templates.some((t) => t.id === typeParam) ? (typeParam as CategoryId) : undefined;
  const specParam = params.get("spec");
  const spec = firm.specs.some((s) => s.id === specParam) ? (specParam as SpecId) : undefined;

  const go = (to: Tab, extra = "") => router.replace(`${pathname}?tab=${to}${extra}`, { scroll: false });
  const open = (target: TypeTarget) =>
    target.tab === "specs" ? go("specs", `&spec=${target.spec}`) : go(target.tab, `&type=${target.category}`);

  // Any staff login can open Setup; only the admin's can change it (the writers refuse the rest).
  const signedIn = sessionPersonOf(demo.session) ?? postHolder(firm, "admin")?.personId;
  const me = signedIn ? firm.person(signedIn) : undefined;
  const lookingOnly = me !== undefined && me.role !== "admin";
  const check = CHECKS[tab];
  return (
    <>
      <StaffBoard place="Setup" headline={HEADLINES[tab]} chip={false} />
      <div className="mt-6 grid gap-5">
        {lookingOnly && (
          <p role="note" className="glass-strong p-4 text-15 sm:p-5">
            Signed in as {me.name}. Only {postFirst(firm, "admin")} can change Setup, so nothing here will save.
          </p>
        )}
        {!lookingOnly && <SampleDataLine />}
        <Segments<Tab> label="Setup" value={tab} onChange={(t) => go(t)} options={TABS} scroll />
        {/* Pinning the tab in the address keeps the page where it is once its line is done. */}
        {check && <LooksRight lineKey={check.key} words={check.words} onChecked={() => go(tab)} />}
        {tab === "types" && <ProjectTypesTab onOpen={open} />}
        {tab === "instalments" && <TemplatesTab key={category ?? "first"} initialCategory={category} />}
        {tab === "specs" && <SpecsTab key={spec ?? "first"} initialSpec={spec} />}
        {tab === "rack-rates" && <RackRatesTab />}
        {tab === "drawings" && <DrawingsTab key={category ?? "first"} initialCategory={category} />}
        {tab === "stage-materials" && <StageMaterialsTab key={category ?? "first"} initialCategory={category} />}
        {tab === "catalogue" && <CatalogueTab />}
        {tab === "vendors" && <VendorsTab />}
        {tab === "fees" && <FeeRuleTab />}
        {tab === "emails" && <EmailsTab />}
        {tab === "workflow" && <WorkflowTab />}
        {tab === "platform" && <PlatformTab />}
      </div>
    </>
  );
}

/** "each" for things counted in pieces, "per bag" otherwise. */
function perWords(unit: string): string {
  return unit === "each" || unit === "nos" ? "each" : `per ${unit}`;
}

function VendorsTab() {
  const firm = useFirm();
  const admin = useIsAdmin();
  const [adding, setAdding] = useState(false);
  const materialName = (id: string) => firm.catalogueAll.find((item) => item.id === id)?.name ?? id;
  const live = firm.vendors.filter((v) => !v.deleted).length;
  return (
    <Panel
      title="Vendors"
      aside={
        <div className="flex flex-wrap items-center gap-2">
          <Count n={live} />
          {admin && !adding && (
            <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => setAdding(true)}>
              <Icon name="plus" />
              New vendor
            </button>
          )}
        </div>
      }
      strong
    >
      {adding && <NewVendor onClose={() => setAdding(false)} />}
      {firm.vendors.length === 0 && !adding && <Empty>No vendors yet. Add the ones Poetry buys from; their rates come in with their bills.</Empty>}
      <ul className="grid gap-1">
        {firm.vendors.map((v) => {
          const gone = v.deleted;
          return (
            <li key={v.id} className={`glass-row grid gap-3 px-3 py-3 ${gone ? "opacity-70" : ""}`}>
              <div className="grid items-start gap-3 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto]">
                <div className="grid min-w-0 gap-0.5">
                  <span className="text-15 font-semibold">{gone ? <s>{v.name}</s> : v.name}</span>
                  {v.area && (
                    <span className="inline-flex items-center gap-1 text-13 text-ink-soft">
                      <Icon name="pin" className="size-3" />
                      {v.area}
                    </span>
                  )}
                  {v.gstin && <span className="text-13 text-ink-soft">{v.gstin}</span>}
                </div>
                {gone ? (
                  <div className="grid justify-items-start gap-1">
                    <StatusChip tone="locked">Deleted</StatusChip>
                    <StruckNote by={firm.person(gone.by)?.name ?? gone.by} at={formatStampShort(gone.at)} reason={gone.reason} />
                  </div>
                ) : v.rates.length === 0 ? (
                  <p className="text-15 text-ink-soft">No rates yet. They come in with the first bill.</p>
                ) : (
                  <ul className="grid gap-0.5 text-15">
                    {v.rates.map((r) => (
                      <li key={`${r.material}-${r.sub}`} className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="text-ink-soft">
                          {materialName(r.material)}, {r.sub}
                        </span>
                        <span className="figure">{inr(r.rate)}</span>
                        <span className="text-13 text-ink-soft">
                          {perWords(r.unit)} · {formatShortDate(r.on)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {!gone && admin && (
                  <div className="md:justify-self-end">
                    <TwoStepDelete
                      quiet
                      question={`Delete ${v.name}?`}
                      warning={openOrdersWarning(firm.pos.filter((po) => po.vendorId === v.id && !po.receivedAt).map((po) => po.no))}
                      what={vendorWhat(v.name)}
                      target={{ kind: "vendor", vendorId: v.id }}
                    />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Before a vendor is deleted: the orders from them still on their way (F68), or nothing. */
function openOrdersWarning(nos: string[]): string | undefined {
  if (nos.length === 0) return undefined;
  const short = nos.map((no) => no.replace(/^PO-\d{4}-/, "Order "));
  return nos.length === 1 ? `${short[0]} from them is not in yet.` : `${nos.length} orders from them are not in yet: ${short.join(", ")}.`;
}

/** "New vendor": a name, and the area, phone and GSTIN when known. */
function NewVendor({ onClose }: { onClose: () => void }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const save = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; gstin?: string; form?: string }>({});

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending) return;
    const found: typeof errors = {};
    const n = name.trim();
    if (!n) found.name = "Write the vendor's name.";
    else if (firm.vendors.some((v) => !v.deleted && v.name.trim().toLowerCase() === n.toLowerCase())) found.name = "A vendor with this name is already here.";
    const digits = phone.replace(/\D/g, "");
    if (phone.trim() && digits.length < 10) found.phone = "Enter a phone number with at least 10 digits, or leave it empty.";
    if (gstin.trim() && !/^[0-9A-Z]{15}$/i.test(gstin.trim())) found.gstin = "A GSTIN has 15 letters and numbers. Leave it empty if you do not have it.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    pause.start({
      what: `Vendor ${n}`,
      origin: save.current,
      commit: () => {
        const id = demo.addVendor({ name: n, area, phone, gstin });
        if (id) onClose();
        else setErrors({ form: "Could not add the vendor. Only the admin or procurement can add vendors." });
      },
    });
  };

  return (
    <form onSubmit={submit} aria-label="New vendor" className="glass-inner mb-3 grid gap-4 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <RequiredField label="Name" error={errors.name}>
          <input id={`${ids}-name`} className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" aria-required="true" />
        </RequiredField>
        <Field label="Area" hint="Optional.">
          <input id={`${ids}-area`} className={field} value={area} onChange={(e) => setArea(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Phone" hint="Optional." error={errors.phone}>
          <input id={`${ids}-phone`} className={field} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="GSTIN" hint="Optional." error={errors.gstin}>
          <input id={`${ids}-gstin`} className={`${field} uppercase`} value={gstin} onChange={(e) => setGstin(e.target.value)} autoComplete="off" />
        </Field>
      </div>
      {errors.form && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button ref={save} type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending ? true : undefined}>
          Add vendor
        </button>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** One reminder as a card: when, what, who is reminded, who hears of a miss, and where it shows. */
function ReminderCard({ rule }: { rule: SiteReminderRule }) {
  const fact = (label: string, value: string) => (
    <div className="grid min-w-0 gap-0.5">
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className="text-15 text-ink">{value}</dd>
    </div>
  );
  return (
    <li className="glass-row grid gap-3 px-3 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/60 text-rosewood" aria-hidden="true">
          <Icon name="clock" className="size-5" />
        </span>
        <span className="grid min-w-40 flex-1">
          <span className="text-17 font-semibold">{rule.what}</span>
          <span className="figure text-15 text-ink-soft">{rule.when}</span>
        </span>
        <StatusChip tone="done">On, in the portal</StatusChip>
      </div>
      <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-3">
        {fact("Reminded", rule.to)}
        {fact("If missed", rule.then)}
        {fact("Shows", rule.shows)}
      </dl>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-13 text-ink-soft">
        <StatusChip tone="locked">Phone alert not on yet</StatusChip>
        <span>{rule.phone}.</span>
      </p>
    </li>
  );
}

function EmailsTab() {
  const firm = useFirm();
  // The examples read as the real ones do, from the first house being built (else the first
  // opened one): its name, code, client, project engineer and stage come from data, never fixed.
  const sample = firm.projects.find((p) => p.phase === "building") ?? firm.projects.find((p) => p.phase !== "draft") ?? null;
  // With no house yet, the examples speak of "your client's home" and greet no one by name.
  const sampleName = sample?.name ?? "your client's home";
  const Name = sampleName.charAt(0).toUpperCase() + sampleName.slice(1);
  const sampleCode = sample?.code || "";
  const clientName = sample?.clients[0] ?? "";
  // Her as a person of this house (a namesake on another house is someone else).
  const clientPerson =
    sample && clientName ? firm.people.find((x) => x.role === "client" && x.name === clientName && firm.isClientOf(sample.id, x.id)) : undefined;
  const clientTo = clientPerson ? `${clientPerson.name}, ${clientPerson.email}` : clientName || "The client";
  const hello = clientPerson || clientName ? `Hello ${clientPerson?.first ?? clientName.split(" ")[0]},` : "Hello,";
  const mrNo = `MR-${firm.today.slice(0, 4)}-0142`;
  const neededBy = formatShortDate(addDays(firm.today, 9));
  const engineer = sample ? firm.person(sample.team.engineers.find((id) => id !== postHolder(firm, "projectManager")?.personId) ?? sample.team.engineers[0] ?? "") : undefined;
  const open = sample ? (firm.stageBoard(sample.id)?.open ?? null) : null;
  const n = open?.n ?? 4;
  // Staff in the examples are whoever holds each post now.
  const named = (post: Parameters<typeof postHolder>[1], title: string) => {
    const h = postHolder(firm, post);
    return h ? `${h.name}, ${title}` : `The ${title}`;
  };
  const pm = postHolder(firm, "projectManager");
  const accountant = postHolder(firm, "accountant");
  return (
    <div className="grid gap-5">
      <Panel title="Reminders" aside={<Count n={siteReminderRules.length} />} strong>
        <ul className="grid gap-1">
          {siteReminderRules.map((rule) => (
            <ReminderCard key={rule.id} rule={rule} />
          ))}
        </ul>
        <p className="px-1 pt-3 text-13 text-ink-soft">
          A week needs at least {PROGRESS_MIN_PHOTOS} photos, the stage, % complete and remarks. The client sees them the same day.
        </p>
      </Panel>
      <Panel title="Who is emailed" aside={<Count n={emailRules.length} />}>
        <GlassTable<{ event: string; to: string }>
          caption="Email rules"
          rows={emailRules}
          rowKey={(r) => r.event}
          columns={[
            { label: "When", cell: (r) => r.event },
            { label: "Emailed to", cell: (r) => <span className="font-normal text-ink-soft">{r.to}</span> },
          ]}
        />
      </Panel>
      <Panel title="Examples">
        <div className="grid gap-1 px-1">
          <EmailPreview
            label="Payment raised"
            to={clientTo}
            subject={`${Name}: Instalment 3 demand letter`}
            body={[
              hello,
              "The demand letter for instalment 3 is raised: ₹10,27,780 with GST.",
              "Open the portal to see it and mark the payment made once you have paid.",
            ]}
          />
          <EmailPreview
            label="Material request raised"
            to={named("procurementLead", "procurement lead")}
            subject={`${mrNo}, ${sampleCode || sampleName}, stage ${n}: cement, OPC 53 grade, 50 bags`}
            body={[
              `${engineer ? `${engineer.name} (${SITE_ROLE_WORDS.engineer})` : `The ${SITE_ROLE_WORDS.engineer.toLowerCase()}`} raised a material request for ${sampleName}${sampleCode ? `, ${sampleCode}` : ""}, stage ${n}.`,
              `Cement, OPC 53 grade, 50 bags. Needed by ${neededBy}.`,
            ]}
          />
          <EmailPreview
            label="Instalment received"
            to={`${[engineer?.name, pm ? pm.name : "the Project Manager"].filter(Boolean).join(" and ")}, ${SITE_ROLE_WORDS.role}`}
            subject={`${sampleCode ? `${sampleCode}, ${sampleName}` : Name}: stage ${n + 1} is open`}
            body={[`Instalment ${n + 1} is received in full, so stage ${n + 1} is open.`, "Open the stage to order its materials."]}
          />
          <EmailPreview
            label="Weekly site photos posted"
            to={clientTo}
            subject={`${Name}: this week on site`}
            body={[hello, `This week's photos are in: ${open ? `${stageName(open.n)}, ${open.label}. ${stageFigure(open.n, open.percent)}` : "the stage under way"}.`, "Open the portal to see them."]}
          />
          <EmailPreview
            label="Hours added"
            to={`${clientName || "The client"} and ${accountant ? accountant.name : "the accountant"}`}
            subject={`${Name}: 5 hours added`}
            body={["5 hours were added to your hours after your payment was received."]}
          />
        </div>
      </Panel>
    </div>
  );
}

function PlatformTab() {
  const tiles: { label: string; value: string; chip: { words: string; tone: "done" | "locked" } }[] = [
    // Nothing is backed up in this build: everything entered is kept in this browser tab only.
    { label: "Backup", value: "Not backed up", chip: { words: "Kept in this browser tab only", tone: "locked" } },
    { label: "Purchase orders", value: "Zoho Books", chip: { words: "Uploaded here", tone: "done" } },
  ];
  const later = ["Stock tracking", "POs inside the portal", "Vendor portal", "WhatsApp", "Phone alerts", "Phone apps", "Payment gateway"];
  return (
    <div className="grid gap-5">
      <section aria-label="Status" className="grid gap-3 sm:grid-cols-2">
        {tiles.map((t) => (
          <div key={t.label} className="glass grid content-start gap-1 p-4">
            <p className="lettering text-ink-soft">{t.label}</p>
            <p className="text-17 font-semibold">{t.value}</p>
            <StatusChip tone={t.chip.tone} className="justify-self-start">
              {t.chip.words}
            </StatusChip>
          </div>
        ))}
      </section>
      <Panel title="Not in phase 1">
        <div className="flex flex-wrap gap-1.5 px-1">
          {later.map((words) => (
            <StatusChip key={words} tone="locked">
              {words}
            </StatusChip>
          ))}
        </div>
      </Panel>
    </div>
  );
}
