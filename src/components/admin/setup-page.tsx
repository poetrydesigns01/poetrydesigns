/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { EmailPreview } from "@/components/register/email-preview";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { sessionPersonOf, useDemo, useFirm } from "@/lib/demo-store";
import { emailRules, SITE_ROLE_WORDS } from "@/lib/firm-data";
import { postFirst, postHolder } from "@/lib/posts";
import { formatShortDate, formatStampShort, inr } from "@/lib/format";
import { PROGRESS_MIN_PHOTOS, siteReminderRules, type SiteReminderRule } from "@/lib/site-data";
import { stageFigure, stageName } from "@/lib/words";
import { vendorWhat } from "./admin-data";
import { CatalogueTab } from "./catalogue-tab";
import { DrawingsTab } from "./drawings-tab";
import { FeeRuleTab } from "./fee-rule";
import { Count, GlassTable, Icon, Panel, Segments } from "./glass-kit";
import { RackRatesTab } from "./rack-rates-tab";
import { SpecsTab } from "./spec-editor";
import { TemplatesTab } from "./templates-tab";
import { StruckNote, TwoStepDelete } from "./two-step-delete";
import { WorkflowTab } from "./workflow-tab";

// The admin's setup: the project workflow, category templates, the spec sheets, the add-on rack rates, the drawing lists, the material catalogue,
// vendors, the architect fee, who is told what (the email rules and the reminders: the
// Saturday reminder for the week's site photos shows here as a rule) and the platform. One tab
// at a time.

type Tab = "workflow" | "templates" | "specs" | "rates" | "drawings" | "catalogue" | "vendors" | "fees" | "emails" | "platform";

const TABS: { id: Tab; label: string }[] = [
  { id: "workflow", label: "Workflow" },
  { id: "templates", label: "Templates" },
  { id: "specs", label: "Specs" },
  { id: "rates", label: "Rack rates" },
  { id: "drawings", label: "Drawings" },
  { id: "catalogue", label: "Catalogue" },
  { id: "vendors", label: "Vendors" },
  { id: "fees", label: "Fees" },
  { id: "emails", label: "Notifications" },
  { id: "platform", label: "Platform" },
];

const HEADLINES: Record<Tab, string> = {
  workflow: "Project workflow",
  templates: "Category templates",
  specs: "Spec sheets",
  rates: "Rack rates",
  drawings: "Drawing lists",
  catalogue: "Material catalogue",
  vendors: "Vendors",
  fees: "Architect fee",
  emails: "Who is told what",
  platform: "Platform",
};

export function SetupPage() {
  const [tab, setTab] = useState<Tab>("workflow");
  const demo = useDemo();
  const firm = useFirm();
  // Any staff login can open Setup; only the admin's can change it (the writers refuse the rest).
  const signedIn = sessionPersonOf(demo.session) ?? postHolder(firm, "admin")?.personId;
  const me = signedIn ? firm.person(signedIn) : undefined;
  const lookingOnly = me !== undefined && me.role !== "admin";
  return (
    <>
      <StaffBoard place="Setup" headline={HEADLINES[tab]} chip={false} />
      <div className="mt-6 grid gap-5">
        {lookingOnly && (
          <p role="note" className="glass-strong p-4 text-15 sm:p-5">
            Signed in as {me.name}. Only {postFirst(firm, "admin")} can change Setup, so nothing here will save.
          </p>
        )}
        <Segments<Tab> label="Setup" value={tab} onChange={setTab} options={TABS} />
        {tab === "workflow" && <WorkflowTab />}
        {tab === "templates" && <TemplatesTab />}
        {tab === "specs" && <SpecsTab />}
        {tab === "rates" && <RackRatesTab />}
        {tab === "drawings" && <DrawingsTab />}
        {tab === "catalogue" && <CatalogueTab />}
        {tab === "vendors" && <VendorsTab />}
        {tab === "fees" && <FeeRuleTab />}
        {tab === "emails" && <EmailsTab />}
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
  const materialName = (id: string) => firm.catalogueAll.find((item) => item.id === id)?.name ?? id;
  const live = firm.vendors.filter((v) => !v.deleted).length;
  return (
    <Panel title="Vendors" aside={<Count n={live} />} strong>
      <ul className="grid gap-1">
        {firm.vendors.map((v) => {
          const gone = v.deleted;
          return (
            <li key={v.id} className={`glass-row grid gap-3 px-3 py-3 ${gone ? "opacity-70" : ""}`}>
              <div className="grid items-start gap-3 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto]">
                <div className="grid min-w-0 gap-0.5">
                  <span className="text-15 font-semibold">{gone ? <s>{v.name}</s> : v.name}</span>
                  <span className="inline-flex items-center gap-1 text-13 text-ink-soft">
                    <Icon name="pin" className="size-3" />
                    {v.area}
                  </span>
                  <span className="text-13 text-ink-soft">{v.gstin}</span>
                </div>
                {gone ? (
                  <div className="grid justify-items-start gap-1">
                    <StatusChip tone="locked">Deleted</StatusChip>
                    <StruckNote by={firm.person(gone.by)?.name ?? gone.by} at={formatStampShort(gone.at)} reason={gone.reason} />
                  </div>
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
                {!gone && (
                  <div className="md:justify-self-end">
                    <TwoStepDelete
                      quiet
                      question={`Delete ${v.name}?`}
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
  // opened one): its name, code, client, site engineer and stage come from data, never fixed.
  const sample = firm.projects.find((p) => p.phase === "building") ?? firm.projects.find((p) => p.phase !== "draft") ?? null;
  const sampleName = sample?.name ?? "the house";
  const sampleCode = sample?.code || sampleName;
  const clientName = sample?.clients[0] ?? "the client";
  const clientPerson = firm.people.find((x) => x.role === "client" && x.name === clientName);
  const clientTo = clientPerson ? `${clientPerson.name}, ${clientPerson.email}` : clientName;
  const hello = `Hello ${clientPerson?.first ?? clientName.split(" ")[0]},`;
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
            subject={`${sampleName}: Instalment 3 demand letter`}
            body={[
              hello,
              "The demand letter for instalment 3 is raised: ₹10,27,780 with GST.",
              "Open the portal to see it and mark the payment made once you have paid.",
            ]}
          />
          <EmailPreview
            label="Material request raised"
            to={named("procurementLead", "procurement lead")}
            subject={`MR-2026-0142, ${sampleCode} stage ${n}: cement, OPC 53 grade, 50 bags`}
            body={[
              `${engineer?.name ?? `The ${SITE_ROLE_WORDS.engineer.toLowerCase()}`} (${SITE_ROLE_WORDS.engineer}) raised a material request for ${sampleName}, ${sampleCode}, stage ${n}.`,
              "Cement, OPC 53 grade, 50 bags. Needed by 20 Nov.",
            ]}
          />
          <EmailPreview
            label="Instalment received"
            to={`${[engineer?.name, pm ? pm.name : "the Project Manager"].filter(Boolean).join(" and ")}, ${SITE_ROLE_WORDS.role}`}
            subject={`${sampleCode}, ${sampleName}: stage ${n + 1} is open`}
            body={[`Instalment ${n + 1} is received in full, so stage ${n + 1} is open.`, "Open the stage to order its materials."]}
          />
          <EmailPreview
            label="Weekly site photos posted"
            to={clientTo}
            subject={`${sampleName}: this week on site`}
            body={[hello, `This week's photos are in: ${open ? `${stageName(open.n)}, ${open.label}. ${stageFigure(open.n, open.percent)}` : "the stage under way"}.`, "Open the portal to see them."]}
          />
          <EmailPreview
            label="Hours added"
            to={`${clientName} and ${accountant ? accountant.name : "the accountant"}`}
            subject={`${sampleName}: 5 hours added`}
            body={["5 hours were added to your hours after your payment was received."]}
          />
        </div>
      </Panel>
    </div>
  );
}

function PlatformTab() {
  const tiles: { label: string; value: string; chip: { words: string; tone: "done" | "locked" } }[] = [
    { label: "Backup", value: "Today, 2:00 am", chip: { words: "Done", tone: "done" } },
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
