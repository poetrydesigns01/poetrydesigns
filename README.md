# Poetry Designs portal

The client and project portal for Poetry Designs. This repository currently holds the **UI/UX demo**: a clickable walkthrough with sample data and no back end.

## Run it

Requires Node.js 20.9 or later.

```sh
npm install
npm run dev
```

Open http://localhost:3000 and sign in with one of the demo accounts below.

## Tests

```sh
npm test
```

Runs the tests in `tests/` with Node's own test runner, with no browser and no server: the store's checks (what a full tab keeps, who a write may be recorded as, a record saved by an older build), the words people read (the 5-second bar, stage names, days and hours), and two long proofs in `tests/proofs/` (the sample checked fact by fact, and a clean start walked end to end). The portal's code is loaded straight from `src/` through jiti, which comes with the project's Tailwind and ESLint packages.

## Demo accounts

Each role's screens open by signing in on the first screen. These accounts are for the demo only. Passwords are checked on the server against salted keys in `src/lib/server/demo-passwords.ts`, so the browser never downloads them, but the session is only a flag kept in the browser tab, so this is not real security. IDs are not case-sensitive and may be typed with `@poetrydesigns.in` after them; passwords are case-sensitive.

| ID | Password | Person | Role | Opens |
|---|---|---|---|---|
| `meera.iyer` | `Meera@2026` | Meera Iyer | Client (homeowner) | `/client` |
| `rohan.menon` | `Rohan@2026` | Rohan Menon | Business Head | `/staff/bd/projects` |
| `kavya.reddy` | `Kavya@2026` | Kavya Reddy | Business executive | `/staff/bd/projects` |
| `vikram.desai` | `Vikram@2026` | Vikram Desai | Senior architect, Project Head | `/staff/architect/projects` |
| `ananya.rao` | `Ananya@2026` | Ananya Rao | Junior architect | `/staff/architect/projects` |
| `suresh.gowda` | `Suresh@2026` | Suresh Gowda | Project Manager | `/staff/site/projects` |
| `manjunath.k` | `Manjunath@2026` | Manjunath K | Project Manager | `/staff/site/projects` |
| `ravi.kumar` | `Ravi@2026` | Ravi Kumar | Site engineer (Bhat Residence) | `/staff/site/projects` |
| `harish.naik` | `Harish@2026` | Harish Naik | Site engineer (Iyer Residence) | `/staff/site/projects` |
| `prakash.hegde` | `Prakash@2026` | Prakash Hegde | Procurement lead | `/staff/finance/projects` |
| `divya.shenoy` | `Divya@2026` | Divya Shenoy | Accountant | `/staff/finance/projects` |
| `shalini.murthy` | `Shalini@2026` | Shalini Murthy | Operations head and admin | `/staff/admin/projects` |

Every staff member opens on a Projects page: the projects they hold, as picture cards with a progress bar and a count of what waits on them. Picking a card opens their Today for that project.

Every client and staff screen needs a signed-in session; without one it returns to the sign-in screen. "Sign out" is in each person's menu. The session lasts for the browser tab, and signing out keeps what was done in the demo.

## What the demo shows

| Person | Screens |
|---|---|
| Homeowner | Home (what is agreed, what is next, what a change costs), designs with a view-only viewer and approvals, payment instalments with demand letters, changes with price and delay, consultation hours |
| Project Managers and Site engineers | Projects, Today and Tasks. One project screen (spec line, materials, stages, site team) and a stage screen with Drawings, Order material (the stage's Regular and Add-on items, checked by the house's Project Manager before procurement sees them) and Work; no money, vendors or client chat shown; built for a phone |
| Architect | Personal task sheet with hours logged |

The sample data holds six houses: Iyer Residence and Meera's second house (Iyer Farm Cottage), Bhat Residence, Sharma Villa (invited, not yet signed in), Fernandes Villa (handed over) and Kulkarni Eco Home (being onboarded).

Every name, address and amount is sample data. Decisions made in the demo are kept only for the browser tab; closing the tab clears them.

## Starting with no sample data

The portal can also start clean, the way Poetry would begin on its first day: no clients, projects or leads, with the ten staff accounts above, Poetry's settings and today's real date in Bengaluru.

The sample data runs on the real day in Bengaluru too. It is written around 11 November 2026, and a new tab moves every sample date by the days since then, so the story stays the same relative to today: Meera's next payment is five days away, Iyer Residence is 42% complete and stage 4 is at 55%. The weekly site photos move by whole weeks, so they stay on Saturdays. The day moves on at midnight while the tab stays open.

- **For one tab:** sign in as `shalini.murthy`, open Setup and press **Clear sample data**. **Load sample data** brings it back.
- **For every tab:** set `NEXT_PUBLIC_SAMPLE_DATA=off` before `npm run dev` or `npm run build`.

On a clean start:

1. The admin's Projects page shows a **Get Poetry ready** checklist: people and posts, project types, spec sheets, rack rates, stage materials, vendors, the hourly fee, running projects and the first new client.
2. **People** sets who holds each post (Business Head, Project Manager and the rest) and adds new staff, each with an invite link.
3. **Add a running project** (admin, and the Business Head on BD Projects) brings in a house already being built, with its earlier instalments marked "Before the portal".
4. Business development presses **New client**, or records a lead's sign-up, which starts the draft already filled in from the enquiry and the sign-up ("From the enquiry"). The team step is optional: the workspace opens after the Agreement, with a suggested team (the senior architect, Project Manager and Site engineer with the fewest projects, the procurement lead and the usual hours) that the Head Architect confirms or changes from Today. **Open and invite** gives each owner with an email an invite link to copy or send by WhatsApp or email.
5. The client opens the link, sets a password and signs in with the ID shown there. A forgotten password is set again from the same invite link, which Poetry's office sends again. In this build a link works more than once; the real portal will make each link single use and expiring, and send a fresh one for a forgotten password. A client who has not signed in two days after the invite shows on the point of contact's and the admin's Today, with **Remind on WhatsApp**.
6. A new client's welcome leads to **Getting started**: check your details, book the first design meeting (the Project Head confirms it or picks another time from Today) and send the documents Poetry needs. Staff see the meeting, the documents and any detail changes on the project's Overview.

On a clean start the day follows the real date in Bengaluru, also while a tab stays open, so reminders come due.

Accounts made from invite links are kept in the browser tab only, like everything else entered there. Clearing or loading the sample data removes them and signs out anyone using one.

## A client change at a stage

1. The client presses **Request change** on a stage. The stage goes on hold for the Site engineers (who see only "On hold"; the Project Manager sees why), and the architect and BD are told.
2. The architect posts a summary and the revised cost, or BD or the architect closes it with no change. The client can withdraw it.
3. The client approves. Procurement or accounts record the payment link sent, the client marks it paid and procurement confirms the payment. Only then does the hold clear.
4. The architect uploads the revised drawings and the stage turns green for site. A customer delay counter shows the days the stage was held at the client's request, and the stage's due date moves by those days.

Only admin, BD, architects and the client see the client chat. Site staff see photo and video updates only, and never see money.

## Notes

- Stage names, instalment percentages and stage lengths are placeholders until the real list for each project category is confirmed.
- "Download letter" opens the browser's print dialog. The real portal will generate the PDF on the server.
- Built with Next.js, React, TypeScript and Tailwind CSS.
- Ids in this build are made in the tab from counters (events `e1`, `e2`, chat posts `p-live-1`, invite links), which is enough for one tab. The back end must make every id itself (random, never reused), and make invite links single use and expiring.
- Everything is kept in the browser tab (sessionStorage). A full tab says "Not being saved" along the bottom; work done after that is lost on reload. The back end removes this limit.
