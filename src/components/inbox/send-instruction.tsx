/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { INSTRUCTION_KIND_WORDS, SENT_INSTRUCTION_KINDS, type SentInstructionKind } from "@/lib/change-data";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectView } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { INSTRUCTION_PROBLEM_WORDS, INSTRUCTION_TEXT_MAX, ORDERS } from "@/lib/instructions";
import { milestoneStage } from "@/lib/workflow-template";
import { stageTitle } from "@/lib/words";
import { InboxIcon } from "./inbox-kit";

// Sending an instruction to site (Poetry, 12 Dec, D13): the house, the stage, what it is
// (an instruction, a stop / pause / hold order, a material change), a few words, and who it is
// for (the house's project engineers and its Project Manager, all by default). The architect's
// "Send to site" and the Project Manager's "Send to engineers" are this one form. The material
// list is the firm's one list (firm.materialsList), so Poetry's own list replaces it later.

const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** What the form opens with: a house and a stage, from the address (?send=1&project=&stage=) or a button. */
export type SendAsk = { projectId?: ProjectId; n?: number };

export function SendInstruction({
  by,
  houses,
  ask,
  title,
  onClose,
}: {
  by: PersonId;
  /** The houses `by` may send to, in the order to offer them. */
  houses: ProjectView[];
  ask: SendAsk | null;
  /** "Send to site", "Send to engineers". */
  title: string;
  onClose: () => void;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const busy = pause.pending !== null;

  const startHouse = houses.find((p) => p.id === ask?.projectId) ?? houses[0];
  const openStage = (id: ProjectId | undefined) => (id ? (firm.stageBoard(id)?.open?.n ?? 1) : 1);
  const [projectId, setProjectId] = useState<ProjectId | undefined>(startHouse?.id);
  const [n, setN] = useState<number>(ask?.n && ask.projectId === startHouse?.id ? ask.n : openStage(startHouse?.id));
  const [kind, setKind] = useState<SentInstructionKind>("do");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  // The materials, one entry each with its sizes.
  const materials = useMemo(() => {
    const out: { material: string; name: string; subs: string[] }[] = [];
    for (const line of firm.materialsList) if (!out.some((m) => m.material === line.material)) out.push({ material: line.material, name: line.name, subs: line.subs });
    return out;
  }, [firm.materialsList]);
  const [material, setMaterial] = useState(materials[0]?.material ?? "");
  const subs = materials.find((m) => m.material === material)?.subs ?? [];
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // An order (stop, pause, hold) is for work that may still move (audit F57): only on a house
  // being built, never on a stage already complete.
  const building = !!projectId && firm.project(projectId)?.phase === "building";
  const kinds = SENT_INSTRUCTION_KINDS.filter((k) => building || !ORDERS.has(k));
  const complete = (s: number) => !!projectId && firm.stageOf(projectId, s)?.state === "complete";
  const order = ORDERS.has(kind);

  const recipients = projectId ? firm.instructionRecipients(projectId, by) : [];
  const [left, setLeft] = useState<PersonId[]>([]);
  const chosen = recipients.filter((id) => !left.includes(id));

  if (houses.length === 0) return null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setSent("");
    const words = text.trim();
    if (!projectId) return setError(INSTRUCTION_PROBLEM_WORDS.stage);
    if (!words) return setError(INSTRUCTION_PROBLEM_WORDS.text);
    if (order && !building) return setError(INSTRUCTION_PROBLEM_WORDS["not-building"]);
    if (order && complete(n)) return setError(INSTRUCTION_PROBLEM_WORDS.finished);
    if (kind === "material" && (!material || !to)) return setError(INSTRUCTION_PROBLEM_WORDS.material);
    if (chosen.length === 0) return setError(INSTRUCTION_PROBLEM_WORDS.people);
    setError("");
    const house = houses.find((p) => p.id === projectId);
    const { sendInstruction } = demo;
    const input = {
      kind,
      text: words,
      to: chosen,
      ...(kind === "material" ? { material: { material, ...(from ? { from } : {}), to } } : {}),
    };
    pause.start({
      verb: "Sending",
      what: `${INSTRUCTION_KIND_WORDS[kind]} for stage ${n}, ${house?.name ?? ""}`,
      origin: (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null,
      commit: () => {
        const r = sendInstruction(projectId, n, input, by);
        if (!r.ok) {
          setError(INSTRUCTION_PROBLEM_WORDS[r.reason]);
          return;
        }
        setText("");
        setSent(`Sent to ${chosen.map((id) => firm.person(id)?.first ?? id).join(", ")}`);
      },
    });
  };

  return (
    <section aria-labelledby={`${ids}-title`} className="glass-strong grid gap-4 p-3 sm:p-5">
      <header className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={`${ids}-title`} className="flex items-center gap-2 text-17 font-semibold text-ink">
          <InboxIcon name="send" className="size-5 text-laterite" />
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-glass min-h-11 px-4 text-15"
          onClick={() => {
            if (busy) pause.cancel();
            onClose();
          }}
        >
          Close
        </button>
      </header>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          {houses.length > 1 && (
            <label className="grid gap-1.5">
              <span className="text-15 font-semibold text-ink">House</span>
              <select
                className={field}
                value={projectId}
                onChange={(event) => {
                  const id = event.target.value as ProjectId;
                  setProjectId(id);
                  setN(openStage(id));
                  setLeft([]);
                }}
              >
                {houses.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1.5">
            <span className="text-15 font-semibold text-ink">Stage</span>
            <select className={field} value={n} onChange={(event) => setN(Number(event.target.value))}>
              {STAGES.map((s) => (
                <option key={s} value={s} disabled={order && complete(s)}>
                  {stageTitle(s, milestoneStage(s)?.short)}
                  {complete(s) ? " (complete)" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>

        <ChipGroup label="What is it?" columns={3}>
          {kinds.map((k) => (
            <Chip key={k} size="site" pressed={kind === k} onClick={() => setKind(k)}>
              {INSTRUCTION_KIND_WORDS[k]}
            </Chip>
          ))}
        </ChipGroup>

        {kind === "material" && (
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1.5">
              <span className="text-15 font-semibold text-ink">Material</span>
              <select
                className={field}
                value={material}
                onChange={(event) => {
                  setMaterial(event.target.value);
                  setFrom("");
                  setTo("");
                }}
              >
                {materials.map((m) => (
                  <option key={m.material} value={m.material}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className="text-15 font-semibold text-ink">Now</span>
              <select className={field} value={from} onChange={(event) => setFrom(event.target.value)}>
                <option value="">Not set</option>
                {subs.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className="text-15 font-semibold text-ink">Change to</span>
              <select className={field} value={to} onChange={(event) => setTo(event.target.value)}>
                <option value="">Choose</option>
                {subs.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <label className="grid gap-1.5">
          <span className="text-15 font-semibold text-ink">Instruction</span>
          <textarea
            className={`${field} min-h-24 py-2.5`}
            value={text}
            maxLength={INSTRUCTION_TEXT_MAX}
            onChange={(event) => {
              setText(event.target.value);
              setError("");
            }}
            placeholder="What to do, in a few words"
          />
        </label>

        {recipients.length > 0 ? (
          <ChipGroup label="For" columns={2}>
            {recipients.map((id) => {
              const p = firm.person(id);
              return (
                <Chip
                  key={id}
                  size="site"
                  pressed={!left.includes(id)}
                  detail={p?.title}
                  onClick={() => setLeft((was) => (was.includes(id) ? was.filter((x) => x !== id) : [...was, id]))}
                >
                  {p?.first ?? id}
                </Chip>
              );
            })}
          </ChipGroup>
        ) : (
          <p className="late-text text-15">Nobody is on this site yet</p>
        )}

        {error && (
          <p role="alert" className="late-text text-15 font-semibold">
            {error}
          </p>
        )}
        <div role="status" aria-live="polite">
          {sent && <p className="text-15 text-kota">{sent}</p>}
        </div>
        <button type="submit" className="btn btn-primary min-h-12 gap-2 justify-self-start px-5 text-17" aria-disabled={busy ? true : undefined}>
          <InboxIcon name="send" className="size-5" />
          Send
        </button>
      </form>
    </section>
  );
}
