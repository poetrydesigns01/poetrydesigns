/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { isAccounts, isProcurementLead, type Person, type PersonId, type StaffRole } from "./firm-data";
import { postHolder, type Post, type PostHolderView } from "./posts";
import { roleWordsFor } from "./words";

// What an empty screen says (step 1, D11): one card that says who sends the work, read from
// the post holders (never a hard-coded name), and at most one button. For a person with no
// projects on a Projects page or Today, and for a list place with nothing in it. Never "All on
// track", "All paid" or "All received" when there is nothing at all. Screens render the result
// with components/shared/empty-card.tsx.

export type EmptyIcon = "alert" | "box" | "truck" | "clock" | "rupee" | "users" | "file" | "check" | "hammer" | "chart" | "pin" | "pencil" | "plus";

export type EmptyWork = {
  /** One sentence: "Your first drawings come from Vikram". */
  words: string;
  /** Who sends the work, when someone does (shown as a name and title), else null. */
  from: { personId: PersonId; first: string; name: string; title: string } | null;
  /** At most one button. */
  action: { label: string; href: string } | null;
  icon: EmptyIcon;
};

type FirmLike = { people: Person[]; person: (id: PersonId) => Person | undefined };

const TITLE: Record<Post, string> = {
  businessHead: "Business Head",
  headArchitect: "Head Architect",
  projectManager: "Project Manager",
  procurementLead: "Procurement lead",
  accountant: "Accountant",
  admin: "Admin",
};

function fromOf(h: PostHolderView | null): EmptyWork["from"] {
  return h ? { personId: h.personId, first: h.first, name: h.name, title: TITLE[h.post] } : null;
}

/** "Vikram", or "the Head Architect" when nobody holds the post. */
function firstOf(firm: FirmLike, post: Post): string {
  return postHolder(firm, post)?.first ?? roleWordsFor(post);
}

/** The Projects page (and Today) of a person who holds no project yet. */
export function emptyProjects(firm: FirmLike, role: StaffRole, person: PersonId): EmptyWork {
  const me = firm.person(person);
  switch (role) {
    case "bd":
      return {
        words: "Your clients appear here once their project opens",
        from: null,
        action: { label: "Add an enquiry", href: "/staff/bd/prospects/new" },
        icon: "users",
      };
    case "architect": {
      const head = postHolder(firm, "headArchitect");
      if (head?.personId === person)
        return { words: "Projects appear here once business development opens them", from: fromOf(postHolder(firm, "businessHead")), action: null, icon: "file" };
      return { words: `Your first drawings come from ${firstOf(firm, "headArchitect")}`, from: fromOf(head), action: null, icon: "file" };
    }
    case "site": {
      const pm = postHolder(firm, "projectManager");
      if (pm?.personId === person)
        return { words: "Sites appear here once a client's house is ready to build", from: null, action: null, icon: "hammer" };
      return { words: `${firstOf(firm, "projectManager")} assigns your first site`, from: fromOf(pm), action: null, icon: "hammer" };
    }
    case "finance": {
      if (me && isAccounts(me)) return { words: "Instalments appear here once the first client signs up", from: null, action: null, icon: "rupee" };
      if (isProcurementLead(person)) return { words: "Requests from site appear here", from: null, action: null, icon: "box" };
      return { words: "Requests from site appear here", from: fromOf(postHolder(firm, "procurementLead")), action: null, icon: "box" };
    }
    case "admin":
      return {
        words: "Projects appear here once the first client signs up",
        from: null,
        // The "Get Poetry ready" checklist above the cards carries the setup buttons.
        action: null,
        icon: "check",
      };
  }
}

/**
 * A list place with nothing in it, by its address (the rail's places). Falls back to a plain
 * "Nothing here yet" for an address it does not know.
 */
export function emptyPlace(firm: FirmLike, href: string): EmptyWork {
  const none = (words: string, icon: EmptyIcon, action: EmptyWork["action"] = null, from: EmptyWork["from"] = null): EmptyWork => ({ words, icon, action, from });
  switch (href.split(/[?#]/)[0]) {
    case "/staff/bd/prospects":
      return none("Leads under discussion appear here", "users", { label: "Add an enquiry", href: "/staff/bd/prospects/new" });
    case "/staff/bd/onboard":
      return none("Clients appear here once their sign-up is paid", "file");
    case "/staff/bd/hours":
      return none("Requests a Project Head sends you appear here", "alert");
    case "/staff/architect/designs":
      return none("Design drawings appear here once a project opens", "pencil");
    case "/staff/architect/drawings":
      return none("Drawings to upload and the site's flags appear here", "file");
    case "/staff/architect/requests":
      return none("Client changes and the site's questions appear here", "alert");
    case "/staff/architect/tasks":
      return none(`${firstOf(firm, "headArchitect")} sets your tasks`, "check", null, fromOf(postHolder(firm, "headArchitect")));
    case "/staff/architect/team":
      return none("Your team's drawings appear here", "users");
    case "/staff/site/tasks":
      return none(`${firstOf(firm, "projectManager")} sets your tasks`, "check", null, fromOf(postHolder(firm, "projectManager")));
    case "/staff/site/drawings":
      return none("No drawings yet", "file");
    case "/staff/site/requests":
      return none("Requests you send appear here", "box");
    case "/staff/finance/requests":
      return none("Requests from site appear here", "box");
    case "/staff/finance/money":
      return none("Payment schedule coming", "rupee");
    case "/staff/finance/costs":
      return none("Nothing billed yet", "rupee");
    case "/staff/finance/vendors":
      return none("No vendors yet", "truck");
    case "/staff/finance/team":
      return none("Your team appears here", "users");
    case "/staff/admin/people":
      return none("Add the first person to the team", "users");
    case "/staff/admin/leads":
      return none("Leads appear here once business development adds them", "users");
    case "/staff/admin/log":
      return none("Nothing recorded yet", "clock");
    case "/staff/admin/performance":
      return none("Figures appear here once work is recorded", "chart");
    case "/staff/admin/setup":
      return none("Finish setup", "check", { label: "Finish setup", href: "/staff/admin/setup" });
    default:
      return none("Nothing here yet", "box");
  }
}
