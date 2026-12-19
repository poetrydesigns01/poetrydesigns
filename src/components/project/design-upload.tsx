/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState } from "react";
import { dayTime, IconChat, IconEye, IconUpload } from "@/components/architect/glass-ui";
import { field } from "@/components/register/chips";
import { DropZone } from "@/components/register/drop-zone";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import type { DesignItemView } from "@/lib/portal";

// Uploading a client design sheet's next version, and its versions with their dates (Poetry, 19
// Dec: moved from the architect's design shelf into the Design group of the project's Drawings
// tab, where the house's architects and the Head Architect upload). The writer is unchanged:
// design.uploaded, through the pause.

export function UploadForm({ item, by, onDone }: { item: DesignItemView; by: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const pause = usePause();
  const noteId = useId();
  const version = (item.version ?? 0) + 1;
  const [files, setFiles] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const stem = `${item.sheet} v${version}`;

  const send = (origin: HTMLElement) => {
    if (pause.pending !== null) return;
    if (files.length === 0) return setError("Choose the file");
    if (version > 1 && note.trim().length < 3) return setError("Say what changed");
    setError("");
    const { record } = demo;
    const chosen = [...files];
    const words = note.trim();
    pause.start({
      what: `${item.title} v${version}, sent to the client`,
      origin,
      commit: () => {
        record({
          kind: "design.uploaded",
          projectId: item.projectId,
          designId: item.id,
          version,
          note: words,
          files: chosen,
          ...(item.neededBy ? { neededBefore: item.neededBy } : {}),
          by,
        });
        onDone();
      },
    });
  };

  return (
    <div className="glass-inner mt-2 grid gap-3 p-3 sm:grid-cols-2">
      <DropZone
        label={`${item.sheet}, version ${version}`}
        samples={[`${stem}.pdf`, `${stem} render.png`]}
        accept="pdf-or-images"
        chosen={files}
        onChoose={(next) => {
          setFiles(next);
          setError("");
        }}
      />
      <div className="grid content-start gap-1.5">
        <label htmlFor={noteId} className="text-15 font-semibold">
          {version > 1 ? "What changed" : "Note"}
        </label>
        <textarea id={noteId} className={`${field} min-h-20 py-2`} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick sm:col-span-2" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="button"
          className="btn btn-primary min-h-11 gap-1.5 px-4 text-15"
          aria-disabled={pause.pending !== null}
          onClick={(e) => send(e.currentTarget)}
        >
          <IconUpload /> Send v{version}
        </button>
        <button
          type="button"
          className="btn btn-glass min-h-11 px-4 text-15"
          onClick={() => {
            if (pause.pending !== null) pause.cancel();
            onDone();
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Every version with its dates: the proof of what the client saw and decided. */
export function History({ item }: { item: DesignItemView }) {
  return (
    <ol className="glass-inner mt-2 grid gap-1 p-2" aria-label={`${item.title}, versions`}>
      {[...item.versions].reverse().map((v) => (
        <li key={v.version} className="grid gap-1 rounded-xl px-2 py-1.5 sm:grid-cols-[3rem_minmax(0,1fr)]">
          <span className="figure text-15 text-ink">v{v.version}</span>
          <div className="grid gap-1">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-13 text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <IconUpload label="Uploaded" /> {dayTime(v.uploadedAt)}
              </span>
              {v.viewedAt && (
                <span className="inline-flex items-center gap-1.5">
                  <IconEye label="Viewed" /> {dayTime(v.viewedAt)}
                </span>
              )}
              {v.decidedAt && v.status !== "waiting" && (
                <StatusChip tone={v.status === "approved" ? "done" : "progress"}>
                  {v.status === "approved" ? "Approved" : "Modify"} {dayTime(v.decidedAt)}
                </StatusChip>
              )}
            </p>
            {v.comment && (
              <p className="flex items-start gap-1.5 text-15 text-ink">
                <IconChat className="mt-1 text-ink-soft" />
                <q>{v.comment}</q>
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
