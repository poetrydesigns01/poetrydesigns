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
      { source: "/staff/requests", destination: "/staff/site/request", permanent: false },
      { source: "/staff/tasks", destination: "/staff/architect/tasks", permanent: false },
      // Each client project stays separate: the cottage has no place on the residence's portal.
      { source: "/client/farm-cottage", destination: "/client", permanent: false },
      { source: "/client/farm-cottage/estimate", destination: "/client", permanent: false },
      // Poetry's 4 Dec changes to the project record (src/lib/project-routes.ts): Programme is
      // Stages, the client's requests sit inside each stage, revised pricing is on the Estimate
      // tab. A link's #anchor is kept by the browser.
      { source: "/staff/projects/:id/programme", destination: "/staff/projects/:id/stages", permanent: false },
      { source: "/staff/projects/:id/hours", destination: "/staff/projects/:id/stages", permanent: false },
      { source: "/staff/projects/:id/pricing", destination: "/staff/projects/:id/estimate", permanent: false },
      // Poetry's 12 Dec changes: the client's design sheets joined the construction drawings on
      // one Drawings tab, organised by stage, so the old Designs tab lands there.
      { source: "/staff/projects/:id/designs", destination: "/staff/projects/:id/drawings", permanent: false },
    ];
  },
};

export default nextConfig;
