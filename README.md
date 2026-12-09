# Poetry Designs portal

The client and project portal for Poetry Designs. This repository currently holds the **UI/UX demo**: a clickable walkthrough with sample data and no back end.

## Run it

Requires Node.js 20.9 or later.

```sh
npm install
npm run dev
```

Open http://localhost:3000 and sign in with one of the demo accounts below.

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
| `manjunath.k` | `Manjunath@2026` | Manjunath K | Site engineer | `/staff/site/projects` |
| `prakash.hegde` | `Prakash@2026` | Prakash Hegde | Procurement lead | `/staff/finance/projects` |
| `divya.shenoy` | `Divya@2026` | Divya Shenoy | Accountant | `/staff/finance/projects` |
| `shalini.murthy` | `Shalini@2026` | Shalini Murthy | Operations head and admin | `/staff/admin/projects` |

Every staff member opens on a Projects page: the projects they hold, as picture cards with a progress bar and a count of what waits on them. Picking a card opens their Today for that project.

Every client and staff screen needs a signed-in session; without one it returns to the sign-in screen. "Sign out" is in each person's menu. The session lasts for the browser tab, and signing out keeps what was done in the demo.

## What the demo shows

| Person | Screens |
|---|---|
| Homeowner | Home (what is agreed, what is next, what a change costs), designs with a view-only viewer and approvals, payment instalments with demand letters, changes with price and delay, consultation hours |
| Project Manager and site engineers | Payment-locked stages, material orders from each stage's list and weekly progress photos, built for a phone |
| Architect | Personal task sheet with hours logged |

The sample data holds six houses: Iyer Residence and Meera's second house (Iyer Farm Cottage), Bhat Residence, Sharma Villa (invited, not yet signed in), Fernandes Villa (handed over) and Kulkarni Eco Home (being onboarded).

Every name, address and amount is sample data. Decisions made in the demo are kept only for the browser tab; closing the tab clears them.

## Notes

- Stage names, instalment percentages and stage lengths are placeholders until the real list for each project category is confirmed.
- "Download letter" opens the browser's print dialog. The real portal will generate the PDF on the server.
- Built with Next.js, React, TypeScript and Tailwind CSS.
