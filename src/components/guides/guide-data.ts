/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The short guides for the training session: one per role, six or seven steps each. Every
// step is one sentence, one line on how it is done, and the screen it happens on. Plain
// data, so the guide pages can be drawn on the server. Every staff guide starts on Projects,
// the first page after signing in. The site guide is the Project Manager's and his site
// engineers' (Poetry, 19 Dec): the project screen, a stage's own screen (Drawings, Order
// material, Work), and the places on the left: Today and Tasks. The architect's has his own
// places and work, and the client change from both sides.
// No money in the site's guide.

import { CLIENT_STAGES_HREF } from "@/lib/project-routes";
import { ARCHITECT_PLACE_HREF, CLIENT_HOME, HOME_HREF, SITE_PLACE_HREF, TODAY_HREF } from "@/lib/staff-routes";
import { FINANCE_AREA } from "@/lib/words";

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
        how: "The top card names the next thing to do. After each stage, it asks you to rate us 0 to 10.",
        href: CLIENT_HOME,
      },
      {
        text: "See your site every week.",
        how: "Each Saturday the site team posts photos, how far the stage has got and a note for you. Tap a photo to see it full size.",
        href: CLIENT_HOME,
      },
      {
        text: "Tap Approve, then confirm.",
        how: "Every approval waits five seconds before it is recorded, so you can still cancel it.",
        href: "/client/designs",
      },
      {
        text: "Pay each instalment before its stage starts.",
        how: "Poetry sends a demand letter for your bank. Pay it, then tap I have paid. The stage starts once the money is in.",
        href: "/client/payments",
      },
      {
        text: "Try a change on the house before you decide.",
        how: "Each priced change shows what it adds to the price and to the handover date.",
        href: "/client/changes",
      },
      {
        text: "Ask for a change inside a stage.",
        how: "Tap Request change: say what and where, and add a photo if you like. The site holds that stage until you approve the cost and pay; the days on hold are counted as yours.",
        href: CLIENT_STAGES_HREF.list,
      },
      {
        text: "Updates replace the WhatsApp group.",
        how: "Your architect, business development and the office answer here. Site photos, new drawings and every decision land here too.",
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
        how: "Open the client's draft in Onboarding. Step 2's area and rate give Part A; Part B works itself out. Estimate sheet prints it alone.",
        href: "/staff/bd/onboard",
      },
      {
        text: "Upload the signed agreement, set the team, then open the workspace.",
        how: "Steps 3 and 4 of the draft in Onboarding. Pick the point of contact, the Project Head and the hours; the client is invited when it opens.",
        href: "/staff/bd/onboard",
      },
      {
        text: "Settle what a Project Head escalates to you.",
        how: "Charge or waive the fee and note what was agreed. Hour requests stay with the Project Head.",
        href: "/staff/bd/hours",
      },
      {
        text: "Talk to the client when she asks for a change on site.",
        how: "Today shows it. Call her with the architect; if she drops it, close it with a note and the site goes on.",
        href: TODAY_HREF.bd,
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
        how: "Projects is your first page. Tap a house: the design, the ten stages and the handover run down the page, the client chat sits on the right.",
        href: HOME_HREF.architect,
      },
      {
        text: "Today puts client requests, site requests and team tasks on top.",
        how: "The count on the left says how many of each. Urgent first, then what has waited longest.",
        href: TODAY_HREF.architect,
      },
      {
        text: "Tasks lists the drawings to upload, correct or answer.",
        how: "Late or due within 5 days first. A drawing the Project Manager sent back comes here: upload it again or reply. The client's design sheets are uploaded in the project's Drawings tab, under Design.",
        href: `${ARCHITECT_PLACE_HREF.tasks}#drawings`,
      },
      {
        text: "A client change holds the stage on site.",
        how: "Tasks shows it under Client requests. Review it, talk with the client and business development, then post a short summary and the cost for her to approve.",
        href: `${ARCHITECT_PLACE_HREF.tasks}#requests`,
      },
      {
        text: "Upload the revised drawing to start the site again.",
        how: "Once the client has paid, the hold clears. Your upload turns the engineer's task green and work goes on.",
        href: `${ARCHITECT_PLACE_HREF.tasks}#requests`,
      },
      {
        text: "Send instructions to the site from Tasks.",
        how: "An instruction, a stop, pause or hold order, or a material change, for one stage. Log your time and consultations here too.",
        href: ARCHITECT_PLACE_HREF.tasks,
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
        text: "Pick a project.",
        how: "Projects opens first and says how many things wait on you. Tap a house: the bar on top shows how far it has got, the ten stages run down the left, the new photos sit on the right.",
        href: HOME_HREF.site,
      },
      {
        text: "Today lists what waits on you.",
        how: "Each line opens the stage it is about. The Project Manager also sees who is holding things up: the client, the architect or the site.",
        href: TODAY_HREF.site,
      },
      {
        text: "Open a stage to do its work.",
        how: "Three tabs: Drawings, Order material and Work. A red line means its drawings are not issued yet; green shows the date. The Project Manager accepts each drawing or sends it back with a note.",
        href: HOME_HREF.site,
      },
      {
        text: "Order material inside the open stage.",
        how: "Order material lists the stage's Regular items and its Add-ons. Enter the quantities and the date, then Send. A site engineer's order goes to the Project Manager to check, then to procurement. Every Saturday add the photos, any video and the % done on Work.",
        href: HOME_HREF.site,
      },
      {
        text: "Tasks holds the architect's instructions and your orders.",
        how: "Start, pause or finish each instruction. Each order reads With PM, PM approved, Accepted, Ordered or Received; escalate one that is late. A stage on hold shows On hold.",
        href: SITE_PLACE_HREF.tasks,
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
        text: "Open the stage, then Requests.",
        how: "Inside each project, every stage has its own Money and Requests. You see a request once the house's Project Manager has checked its quantities.",
        href: TODAY_HREF.finance,
      },
      {
        text: "Mark it seen, then link the Zoho PO.",
        how: "Upload the PO and enter the vendor, quantities, rates and GST. Vendors near the site come first. Two POs can cover one request.",
        href: TODAY_HREF.finance,
      },
      {
        text: "Record what the bank and the client paid.",
        how: "On the stage's Money tab, enter each part with its bank reference. Paid in full, the stage then waits for procurement's green signal.",
        href: TODAY_HREF.finance,
      },
      {
        text: "Give the green signal.",
        how: "Once the instalment is in full, procurement gives the green signal on the stage's Money tab. The site can start once the stage before is complete.",
        href: TODAY_HREF.finance,
      },
      {
        text: "Bill the architect fees clients approve.",
        how: "They wait on the project's Money tab under Architect fees. Raise the invoice, then record the receipt with its UTR.",
        href: TODAY_HREF.finance,
      },
      {
        text: "Enter bills against a stage, before GST.",
        how: "On the stage's Money tab. A bill against a PO moves it from committed to spent.",
        href: TODAY_HREF.finance,
      },
      {
        text: "Send the payment link for a client change.",
        how: "Today shows it once the client approves the cost. Mark the link sent, then confirm her payment: only then does the site's hold clear.",
        href: TODAY_HREF.finance,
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
