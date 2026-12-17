/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */

// The staff frame's line icons: the rail, the phone's tab bar, its More sheet and the person
// menu draw the same picture for the same place.

/** The tab bar's line icons (20 px grid, drawn in the tab's colour). */
export type TabIcon =
  | "home"
  | "today"
  | "tasks"
  | "drawings"
  | "requests"
  | "team"
  | "talk"
  | "onboard"
  | "alert"
  | "box"
  | "rupee"
  | "truck"
  | "users"
  | "phone"
  | "setup"
  | "log"
  | "chart"
  | "more"
  | "signout"
  | "privacy"
  | "shut"
  | "open";

const TAB_PATHS: Record<TabIcon, string> = {
  home: "M3 9 10 3.5 17 9v8H3zM8 17v-5h4v5",
  today: "M3.5 5h13v12h-13zM3.5 8.5h13M7 3v4M13 3v4",
  tasks: "M9 5.5h8M9 10h8M9 14.5h8M3 5.5l1.2 1.2L6.5 4.5M3 10l1.2 1.2L6.5 9M3 14.5l1.2 1.2 2.3-2.2",
  drawings: "M3.5 16.5V3.5l13 13zM7 13v-3l3 3z",
  requests: "M4 7h11.5M12.5 4l3 3-3 3M16 13H4.5M7.5 10l-3 3 3 3",
  team: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 3.5a3 3 0 0 1 0 5.5M15 12c2 .6 3 2.4 3 5",
  talk: "M3.5 4.5h13v9H8l-4.5 3.5z",
  onboard: "M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15M10 9v5M7.5 11.5h5",
  alert: "M10 3 18 17H2zM10 8v4M10 14.5v.01",
  box: "M3 7.5 10 4l7 3.5v7L10 18l-7-3.5zM3 7.5l7 3.5 7-3.5M10 11v7",
  rupee: "M6 4h8M6 7.5h8M6 4h2.5a3.5 3.5 0 0 1 0 7H6l6 6",
  truck: "M2 5h10v8H2zM12 8h3.5L18 10.5V13h-6M5 15.5a1.5 1.5 0 1 0 0-.01M14.5 15.5a1.5 1.5 0 1 0 0-.01",
  users: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 3.5a3 3 0 0 1 0 5.5M15 12c2 .6 3 2.4 3 5",
  phone: "M5 3h3l1.5 4-2 1.2a9 9 0 0 0 4.3 4.3L13 10.5l4 1.5v3a2 2 0 0 1-2 2A12 12 0 0 1 3 5a2 2 0 0 1 2-2z",
  setup: "M4 6h12M4 14h12M8 4v4M13 12v4",
  log: "M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15M7.5 10h5M7.5 13h5",
  chart: "M3 17h14M5.5 14V9M10 14V5M14.5 14v-6",
  more: "M5 10h.01M10 10h.01M15 10h.01",
  signout: "M8 3.5H4.5v13H8M12.5 6.5 16 10l-3.5 3.5M16 10H7.5",
  privacy: "M10 2.5 16 5v5c0 4-2.7 6.5-6 7.5-3.3-1-6-3.5-6-7.5V5zM7.5 10l1.8 1.8 3.2-3.3",
  shut: "M3.5 3.5h13v13h-13zM8 3.5v13M13.5 8l-2 2 2 2",
  open: "M3.5 3.5h13v13h-13zM8 3.5v13M11.5 8l2 2-2 2",
};

/** A place's icon, the same drawing in the rail and on the phone's tab bar. */
export function PlaceIcon({ icon }: { icon: TabIcon }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={icon === "more" ? 2.6 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TAB_PATHS[icon]} />
    </svg>
  );
}
