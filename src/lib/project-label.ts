/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ProjectSeed, StaffRole } from "./firm-data";

// What a project is called on screen. Business development (the Business Head and the
// executives) know a project by its code (Poetry, 4 Dec): on the project page they see
// "NDN_31A_RS" wherever "Sharma Villa" would show. A project with no code yet (a draft) keeps
// its name. Everyone else, and the client, sees the name.

type Named = Pick<ProjectSeed, "name" | "code">;

/** Whether a viewer knows projects by their code: business development. */
export function knowsProjectsByCode(role: StaffRole | "client" | null | undefined): boolean {
  return role === "bd";
}

/** "NDN_31A_RS" for business development when the project has a code, else "Sharma Villa". */
export function projectTitle(project: Named, role: StaffRole | "client" | null | undefined): string {
  return knowsProjectsByCode(role) && project.code ? project.code : project.name;
}

/**
 * Words written with project names ("Saved revised pricing for Sharma Villa.", a thread note, a
 * log line) as business development reads them: each project's name replaced by its code. The
 * longest names go first, so "Iyer Farm Cottage" is never read as part of another name. Other
 * roles get the words unchanged.
 */
export function withProjectCodes(text: string, projects: Named[], role: StaffRole | "client" | null | undefined): string {
  if (!knowsProjectsByCode(role) || !text) return text;
  let out = text;
  const named = projects.filter((p) => p.code && p.name).sort((a, b) => b.name.length - a.name.length);
  for (const p of named) out = out.split(p.name).join(p.code);
  return out;
}
