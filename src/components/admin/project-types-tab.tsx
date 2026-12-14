/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, type ReactNode } from "react";
import { projectTypes, projectTypeView } from "@/lib/clean-start";
import { useFirm } from "@/lib/demo-store";
import type { CategoryId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import type { SpecId } from "@/lib/spec-sheets";

// Setup > Project types (S9): one card per project type (City villa, Farmhouse, Eco, Cement
// blocks, as the templates have them) holding what a new project of that type starts with: its
// stages and instalments, its drawing list, its stage materials and its spec. Each part opens
// the tab that changes it, on that type. A change reaches new projects only, and the card says so.

export type TypeTarget =
  | { tab: "instalments" | "drawings" | "stage-materials"; category: CategoryId }
  | { tab: "specs"; spec: SpecId };

export function ProjectTypesTab({ onOpen }: { onOpen: (target: TypeTarget) => void }) {
  const firm = useFirm();
  return (
    <div className="grid gap-5">
      <div className="grid gap-5 xl:grid-cols-2">
        {projectTypes(firm).map((t) => (
          <TypeCard key={t.id} category={t.id} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function TypeCard({ category, onOpen }: { category: CategoryId; onOpen: (target: TypeTarget) => void }) {
  const firm = useFirm();
  const headId = useId();
  const view = projectTypeView(firm, category);
  const opened = firm.projects.filter((p) => p.category === category && p.phase !== "draft").length;
  const list = firm.drawingTemplate(category);
  const materialLines = view.materials.reduce((sum, s) => sum + s.lines.length, 0);
  const bare = view.materials.filter((s) => s.lines.length === 0).map((s) => s.n);
  const percentTotal = view.instalments.reduce((sum, i) => sum + i.percent, 0);

  return (
    <article aria-labelledby={headId} className="glass-strong grid content-start gap-4 p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 id={headId} className="text-22 font-semibold text-ink">
          {view.name}
        </h2>
        <span className="glass-chip">{opened === 0 ? "No projects yet" : `${opened} ${opened === 1 ? "project" : "projects"}`}</span>
      </header>

      <div className="grid gap-2 sm:grid-cols-2">
        <Part
          title="Stages and instalments"
          summary={`Sign-up, then ${view.instalments.length - 1} instalments`}
          detail={percentTotal === 100 ? "Adds to 100%." : `Adds to ${percentTotal}%.`}
          action="Change instalments"
          onAction={() => onOpen({ tab: "instalments", category })}
        >
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer items-center text-15 text-ink underline decoration-ink/30 underline-offset-4">
              See the instalments
            </summary>
            <ol className="grid gap-1 pt-1 text-15">
              {view.instalments.map((i) => (
                <li key={i.n} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">{i.n === 0 ? i.name : `${i.n}. ${i.name}`}</span>
                  <span className="figure shrink-0 text-ink-soft">{i.percent}%</span>
                </li>
              ))}
            </ol>
          </details>
        </Part>
        <Part
          title="Drawing list"
          summary={`${view.drawings.length} ${view.drawings.length === 1 ? "drawing" : "drawings"}`}
          detail={`Site is warned ${list.leadDays} days ahead.`}
          action="Change drawings"
          onAction={() => onOpen({ tab: "drawings", category })}
        />
        <Part
          title="Stage materials"
          summary={`${materialLines} ${materialLines === 1 ? "material" : "materials"} over 10 stages`}
          detail={bare.length === 0 ? "Every stage has a list." : `Nothing listed for stage ${bare.join(", ")}.`}
          action="Change materials"
          onAction={() => onOpen({ tab: "stage-materials", category })}
        />
        <Part
          title="Spec"
          summary={`${view.spec.code}, ${inr(view.spec.rate)} per sq ft`}
          detail={view.spec.name}
          action="Change spec"
          onAction={() => onOpen({ tab: "specs", spec: view.spec.id })}
        />
      </div>

      <p className="px-1 text-13 text-ink-soft">{view.note}</p>
    </article>
  );
}

function Part({
  title,
  summary,
  detail,
  action,
  onAction,
  children,
}: {
  title: string;
  summary: string;
  detail: string;
  action: string;
  onAction: () => void;
  children?: ReactNode;
}) {
  return (
    <section aria-label={title} className="glass-inner grid content-start gap-1 p-3">
      <h3 className="lettering text-ink-soft">{title}</h3>
      <p className="text-17 font-semibold text-ink">{summary}</p>
      <p className="text-13 text-ink-soft">{detail}</p>
      {children}
      <div className="pt-2">
        <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={onAction}>
          {action}
        </button>
      </div>
    </section>
  );
}
