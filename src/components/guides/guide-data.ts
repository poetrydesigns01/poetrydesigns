/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The short guides for the training session: one per role, six or seven steps each. Every
// step is one sentence, one line on how it is done, and the screen it happens on. Plain
// data, so the guide pages can be drawn on the server. Every staff guide starts on Projects,
// the first page after signing in: pick a project, and its Today opens. The site guide is the
// Project Manager's and his site engineers': stages by payment, materials from the stage's
// own list, the week's photos every Saturday.

import { CLIENT_STAGES_HREF } from "@/lib/project-routes";
import { CLIENT_HOME, HOME_HREF, TODAY_HREF } from "@/lib/staff-routes";
import { FINANCE_AREA, requestStatusWords } from "@/lib/words";

type GuideRole = "client" | "bd" | "architect" | "site" | "finance" | "admin";

type GuideStep = {
  /** The step itself, as in the guide. */
  text: string;
  /** How it is done, in one line. */
  how: string;
  /** The screen it happens on. */
  href: string;
};

export type Guide = {
  role: GuideRole;
  /** "Project Manager and site engineers". */
  title: string;
  /** Who reads it, in role words: "For the Project Manager and the site engineers." */
  who: string;
  /** Where the role starts, for the link back: the staff's Projects page, the client's house. */
  home: { label: string; href: string };
  steps: GuideStep[];
};

export const GUIDE_ROLES: GuideRole[] = ["client", "bd", "architect", "site", "finance", "admin"];

export const GUIDES: Record<GuideRole, Guide> = {
  client: {
    role: "client",
    title: "Homeowner",
    who: "For every client of Poetry Designs.",
    home: { label: "Back to your home", href: CLIENT_HOME },
    steps: [
      {
        text: "Your home shows what is waiting for you.",
        how: "The brass peg on the house marks the next thing. After each stage, it asks you to rate us 0 to 10.",
        href: CLIENT_HOME,
      },
      {
        text: "See your site every week.",
        how: "Each Saturday the site team posts photos, how far the stage has got and a note for you. Tap a photo to see it full size.",
        href: CLIENT_HOME,
      },
      {
        text: "Hold to approve, or tap for two steps.",
        how: "Every approval waits five seconds before it is recorded, so you can still cancel it.",
        href: "/client/designs",
      },
      {
        text: "Payments write a letter for your bank.",
        how: "Approve the instalment for a finished stage and the demand letter, with the stage proof, is ready to download.",
        href: "/client/payments",
      },
      {
        text: "Try a change on the house before you decide.",
        how: "Each priced change shows what it adds to the price and to the handover date.",
        href: "/client/changes",
      },
      {
        text: "Ask for a change inside a stage.",
        how: "It goes to your Project Head. You approve the cost before it is billed.",
        href: CLIENT_STAGES_HREF.list,
      },
      {
        text: "Updates replace the WhatsApp group.",
        how: "Site photos, new drawings and every decision land here, with the floor they are about.",
        href: "/client/updates",
      },
    ],
  },
  bd: {
    role: "bd",
    title: "Business development",
    who: "For the Business Head and the business executives.",
    home: { label: "Back to Projects", href: HOME_HREF.bd },
    steps: [
      {
        text: "Start with new leads, then pick a project.",
        how: "The top line counts new leads and follow-ups due. Each project below is a card: tap one to open its Today.",
        href: HOME_HREF.bd,
      },
      {
        text: "Register each enquiry in Under discussion.",
        how: "Phone and email are checked. A lead held in the last 12 months cannot be added again.",
        href: "/staff/bd/prospects/new",
      },
      {
        text: "Move a lead from level 0 to level 3.",
        how: "When the sign-up is paid, tap Sign-up paid. The client moves to Onboarding with the enquiry filled in.",
        href: "/staff/bd/prospects",
      },
      {
        text: "Enter the estimate in front of the client and download it.",
        how: "Area and rate give Part A; Part B items work out their own formulas. It prints alone.",
        href: "/staff/bd/estimate/kulkarni",
      },
      {
        text: "Upload the signed agreement, set the team, then open the workspace.",
        how: "Pick the point of contact, the Project Head and the hours; the client is invited when it opens.",
        href: "/staff/bd/onboard/kulkarni",
      },
      {
        text: "Settle what a Project Head escalates to you.",
        how: "Charge or waive the fee and note what was agreed. Hour requests stay with the Project Head.",
        href: "/staff/bd/hours",
      },
    ],
  },
  architect: {
    role: "architect",
    title: "Architect and Project Head",
    who: "For the Head Architect, the Project Heads and their juniors.",
    home: { label: "Back to Projects", href: HOME_HREF.architect },
    steps: [
      {
        text: "Pick a project.",
        how: "Projects is your first page. Each card shows the house, how far it has got and how much waits on you.",
        href: HOME_HREF.architect,
      },
      {
        text: "Today lists what waits on you in that project.",
        how: "Urgent first, then what has waited longest. Client requests for hours and changes are yours to decide.",
        href: TODAY_HREF.architect,
      },
      {
        text: "Upload a version with a note on what changed.",
        how: "The client is emailed and the version waits for her decision; earlier versions are kept.",
        href: "/staff/architect/designs",
      },
      {
        text: "Log time and mark consultations.",
        how: "Consultation time comes off the client's hours. Logging is never blocked.",
        href: "/staff/architect/tasks",
      },
      {
        text: "Raise a payment once the site marks a stage complete.",
        how: "The letter number is given for you, and the client accepts the stage before she approves the payment.",
        href: TODAY_HREF.architect,
      },
      {
        text: "Seniors put juniors on projects and set their tasks.",
        how: "A project's Team tab ranks juniors by fit, to invite or assign. Tasks are set here: who, what, by when.",
        href: "/staff/architect/team",
      },
    ],
  },
  site: {
    role: "site",
    title: "Project Manager and site engineers",
    who: "For the Project Manager and the site engineers.",
    home: { label: "Back to Projects", href: HOME_HREF.site },
    steps: [
      {
        text: "Pick a site.",
        how: "Each card shows the house, its stage and how far it has got. A mark on the card says the week's photos are due.",
        href: HOME_HREF.site,
      },
      {
        text: "Only the green stage opens.",
        how: "Grey is locked until its instalment is recorded. Green is open. Orange is complete. Nobody has to call finance.",
        href: TODAY_HREF.site,
      },
      {
        text: "Order materials from the stage's own list.",
        how: "Pick the material, enter the quantity and the date. It goes to procurement and accounts with the project code and your name.",
        href: `${TODAY_HREF.site}#order`,
      },
      {
        text: "Post the week's photos every Saturday.",
        how: "At least five photos, the stage, % complete and remarks. The client sees them, and the % moves the progress bar.",
        href: "/staff/site/update",
      },
      {
        text: "Mark the stage complete.",
        how: "It turns orange and the next instalment falls due. The next stage opens by itself once that instalment is recorded.",
        href: "/staff/site/stage",
      },
      {
        text: "Keep each stage inside its days.",
        how: "Every stage has a number of days. Past them it counts days late. The Project Manager sees a delay score for each engineer.",
        href: TODAY_HREF.site,
      },
      {
        text: "Check whether a PO is sent before you call.",
        how: `Each request shows New, Seen, PO in part, ${requestStatusWords("PO uploaded")} or Delivered, with who did it and when.`,
        href: "/staff/site/requests",
      },
    ],
  },
  finance: {
    role: "finance",
    title: FINANCE_AREA,
    who: "For the procurement lead, procurement staff and the accountant.",
    home: { label: "Back to Projects", href: HOME_HREF.finance },
    steps: [
      {
        text: "Pick a project.",
        how: "Projects is your first page. Each card shows the house, how far it has got and how much waits on you.",
        href: HOME_HREF.finance,
      },
      {
        text: "Mark new requests seen.",
        how: "Each request carries the project code, the stage and the engineer who raised it. He sees your tick straight away.",
        href: "/staff/finance/requests",
      },
      {
        text: "Link the Zoho PO to the request.",
        how: "Upload the PO and enter the vendor, quantities, rates and GST. Two POs can cover one request.",
        href: "/staff/finance/requests",
      },
      {
        text: "Record what the bank and the client paid.",
        how: "Enter each part with its bank reference. An instalment recorded in full opens its stage on site by itself.",
        href: "/staff/finance/money",
      },
      {
        text: "Bill the architect fees clients approve.",
        how: "They wait in Money in under Architect fees. Raise the invoice, then record the receipt with its UTR.",
        href: "/staff/finance/money",
      },
      {
        text: "Enter bills against a stage, before GST.",
        how: "A bill against a PO moves it from committed to spent.",
        href: "/staff/finance/costs",
      },
    ],
  },
  admin: {
    role: "admin",
    title: "Admin",
    who: "For the admin.",
    home: { label: "Back to Projects", href: HOME_HREF.admin },
    steps: [
      {
        text: "Pick a project, or open them all.",
        how: "Projects is your first page: each home as a card with how complete it is and what waits on you. Profit sits below.",
        href: HOME_HREF.admin,
      },
      {
        text: "Today lists what is waiting on you, urgent first.",
        how: "Five days waiting or past its date is urgent, with a brick mark. Projects running late follow.",
        href: TODAY_HREF.admin,
      },
      {
        text: "Leads shows who holds each enquiry.",
        how: "A lead is held for 12 months. Only you can reassign one, and it needs a reason.",
        href: "/staff/admin/leads",
      },
      {
        text: "Setup holds templates, the catalogue and fees.",
        how: "Fees sets the architect's rate an hour. Client requests are priced from it, plus 18% GST.",
        href: "/staff/admin/setup",
      },
      {
        text: "Performance has a report for each person.",
        how: "Approval delays, client NPS, the drawing and site delay scores, and tasks. Open a name for the report; it prints on its own.",
        href: "/staff/admin/performance",
      },
      {
        text: "The log cannot be edited.",
        how: "Every approval and staff action, with name and time. Role changes in People keep their reason here.",
        href: "/staff/admin/log",
      },
    ],
  },
};

export function isGuideRole(value: string): value is GuideRole {
  return (GUIDE_ROLES as string[]).includes(value);
}
