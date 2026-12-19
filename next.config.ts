/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { NextConfig } from "next";

// Every response: no other site may show the portal in a frame (the sign-in card takes a
// password), files are taken as the type they are sent as, and a link out names only the site.
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  poweredByHeader: false,
  headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
  partialPrefetching: true,
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The first staff screens were retired when each role got its own place. Old links land
  // on the screen that does the same job now.
  redirects() {
    return [
      { source: "/staff/requests", destination: "/staff/site/tasks", permanent: false },
      { source: "/staff/tasks", destination: "/staff/architect/tasks", permanent: false },
      // Each client project stays separate: the cottage has no place on the residence's portal.
      { source: "/client/farm-cottage", destination: "/client", permanent: false },
      { source: "/client/farm-cottage/estimate", destination: "/client", permanent: false },
      // Poetry's 4 Dec changes to the project record (src/lib/project-routes.ts): Programme is
      // Stages, the client's requests sit inside each stage, revised pricing is on the Estimate
      // tab. A link's #anchor is kept by the browser.
      // Repointed on 19 Dec, when the Stages tab went: the stages stand on the project's own page.
      { source: "/staff/projects/:id/programme", destination: "/staff/projects/:id", permanent: false },
      { source: "/staff/projects/:id/hours", destination: "/staff/projects/:id", permanent: false },
      { source: "/staff/projects/:id/pricing", destination: "/staff/projects/:id/estimate", permanent: false },
      // Poetry's 12 Dec changes: the client's design sheets joined the construction drawings on
      // one Drawings tab, organised by stage, so the old Designs tab lands there.
      { source: "/staff/projects/:id/designs", destination: "/staff/projects/:id/drawings", permanent: false },
      // Poetry's 19 Dec changes. The site's rail is Projects, Today and Tasks: a material request
      // lives in its stage's Order material tab and is listed on Tasks (the "Other material" form
      // and My requests are gone), and drawings are taken in on the stage and the project's
      // Drawings tab (the site's Drawings page is gone). One request's old address,
      // /staff/site/requests/<no>, stays a page that points to its stage.
      { source: "/staff/site/request", destination: "/staff/site/tasks", permanent: false },
      { source: "/staff/site/requests", destination: "/staff/site/tasks", permanent: false },
      { source: "/staff/site/drawings", destination: "/staff/site", permanent: false },
      // One project structure for every role: the stages run down the project's own page (its
      // first tab, Project), so the Stages tab lands there; "#stage-m4" opens stage 4 on it. The
      // architect's rail is Projects, Today, Tasks (and Team for a lead): the drawings to do and
      // the client requests are sections of Tasks, and design sheets are uploaded in the
      // project's Drawings tab. A redirect's destination carries no #part, so these land on Tasks.
      { source: "/staff/projects/:id/stages", destination: "/staff/projects/:id", permanent: false },
      { source: "/staff/architect/drawings", destination: "/staff/architect/tasks", permanent: false },
      { source: "/staff/architect/requests", destination: "/staff/architect/tasks", permanent: false },
      { source: "/staff/architect/designs", destination: "/staff/architect/tasks", permanent: false },
      // Procurement and accounts work inside each project, by stage: a stage's Money tab holds its
      // instalment, green signal and bills, and its Requests tab the checked requests. Their rail
      // is Projects, Today and Vendors, so the old lists land on Today (Team on Projects). One
      // request's page, /staff/finance/requests/<no>, stays as an unlisted page.
      { source: "/staff/finance/requests", destination: "/staff/finance", permanent: false },
      { source: "/staff/finance/money", destination: "/staff/finance", permanent: false },
      { source: "/staff/finance/costs", destination: "/staff/finance", permanent: false },
      { source: "/staff/finance/team", destination: "/staff/finance/projects", permanent: false },
    ];
  },
};

export default nextConfig;
