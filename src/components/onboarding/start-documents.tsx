/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type MouseEvent } from "react";
import { usePause } from "@/components/register/recording-pause";
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_PROBLEM_WORDS,
  documentProblemWords,
  PHOTO_ACCEPT,
  prepareDocumentFile,
  type DocumentFileInput,
  type DocumentProblem,
} from "@/lib/client-start";
import { useDemo } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import type { ClientDocumentView, DocumentItemView, ProjectDocumentsView } from "@/lib/onboard";

// "Send your documents": the list Poetry needs (DOCUMENTS_WE_NEED), one row each. "Add" opens the
// file picker (PDFs or photos; site photos take photos only). Each file is read in the browser:
// a photo keeps a small picture so it fits in the tab, a PDF keeps its name and size. Sending and
// taking a file back both wait five seconds (Cancel drops it). Done once every required one has a
// file; the two optional ones say so.

export function StartDocuments({ projectId, documents }: { projectId: ProjectId; documents: ProjectDocumentsView }) {
  return (
    <ul className="grid gap-2">
      {documents.items.map((row) => (
        <DocumentRow key={row.item.id} projectId={projectId} row={row} />
      ))}
    </ul>
  );
}

function DocumentRow({ projectId, row }: { projectId: ProjectId; row: DocumentItemView }) {
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [note, setNote] = useState<{ words: string; late: boolean } | null>(null);
  const { item, files } = row;
  const room = item.max - files.length;
  const busy = pause.pending !== null;
  const photos = item.accepts === "image";
  const addWords = preparing ? "Preparing…" : files.length > 0 ? "Add more" : photos ? "Add photos" : "Add";

  async function choose(list: FileList | null) {
    const chosen = Array.from(list ?? []);
    if (input.current) input.current.value = "";
    if (chosen.length === 0) return;
    setNote(null);
    setPreparing(true);
    const ready: DocumentFileInput[] = [];
    let problem: DocumentProblem | null = chosen.length > room ? "too-many" : null;
    for (const file of chosen.slice(0, Math.max(0, room))) {
      const result = await prepareDocumentFile(file, item);
      if (result.ok) ready.push(result.file);
      else problem ??= result.reason;
    }
    setPreparing(false);
    if (problem) setNote({ words: documentProblemWords(problem, item), late: true });
    if (ready.length === 0) return;
    const { uploadDocument } = demo;
    pause.start({
      verb: "Sending",
      what: `${item.name}, ${ready.length === 1 ? ready[0].name : `${ready.length} files`}`,
      origin: addRef.current,
      commit: () => {
        let refused: DocumentProblem | null = null;
        let pictureDropped = false;
        for (const file of ready) {
          const result = uploadDocument(projectId, item.id, file);
          if (!result.ok) refused ??= result.reason;
          else if (file.thumb && !result.thumbKept) pictureDropped = true;
        }
        if (refused) setNote({ words: documentProblemWords(refused, item), late: true });
        else if (pictureDropped) setNote({ words: `Sent. ${DOCUMENT_PROBLEM_WORDS["no-room"]} for its picture.`, late: false });
      },
    });
  }

  const takeBack = (file: ClientDocumentView, event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    setNote(null);
    const { removeDocument } = demo;
    pause.start({ what: `${file.name} taken back`, origin: event.currentTarget, commit: () => removeDocument(projectId, file.id) });
  };

  return (
    <li className="glass-inner grid gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="min-w-0 flex-1 text-17 font-semibold text-ink">{item.name}</h3>
        {row.received ? (
          <span className="glass-chip chip-done">Sent</span>
        ) : !item.required ? (
          <span className="glass-chip">Optional</span>
        ) : null}
      </div>

      {files.length > 0 && (
        <ul className="grid gap-1.5" aria-label={`${item.name}: files sent`}>
          {files.map((file) => (
            <li key={file.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3">
              <FilePicture file={file} />
              <span className="grid min-w-0">
                <span className="truncate text-15 text-ink">{file.name}</span>
                <span className="text-13 text-ink-soft">{[file.sizeWords, file.dayWords].filter(Boolean).join(" · ")}</span>
              </span>
              <button
                type="button"
                className="btn-glass grid size-11 place-items-center rounded-xl text-ink-soft"
                aria-label={`Take back ${file.name}`}
                aria-disabled={busy ? true : undefined}
                onClick={(event) => takeBack(file, event)}
              >
                <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true" focusable="false">
                  <path d="m5.5 5.5 9 9m0-9-9 9" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      {(!row.full || note) && (
        <div>
          {!row.full && (
            <>
              <input
                ref={input}
                id={id}
                type="file"
                accept={photos ? PHOTO_ACCEPT : DOCUMENT_ACCEPT}
                multiple={room > 1}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => void choose(e.currentTarget.files)}
              />
              <button
                ref={addRef}
                type="button"
                className={`btn ${row.received || !item.required ? "btn-glass" : "btn-primary"}`}
                disabled={preparing}
                aria-disabled={busy ? true : undefined}
                aria-label={preparing ? `Preparing ${item.name}` : files.length > 0 ? `Add more to ${item.name}` : `Add ${item.name}`}
                aria-describedby={note ? `${id}-note` : undefined}
                onClick={() => {
                  if (!busy) input.current?.click();
                }}
              >
                {addWords}
              </button>
            </>
          )}
          <p id={`${id}-note`} role="status" aria-live="polite" className="text-15">
            {note && <span className={`block ${row.full ? "" : "mt-2"} ${note.late ? "late-text" : "text-ink-soft"}`}>{note.words}</span>}
          </p>
        </div>
      )}
    </li>
  );
}

/** A photo's small picture, or a plain tile naming the kind of file. */
function FilePicture({ file }: { file: ClientDocumentView }) {
  if (file.thumb) {
    return (
      // A data URL made in the browser: next/image has nothing to optimise.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={file.thumb} alt="" className="size-12 rounded-lg object-cover" decoding="async" />
    );
  }
  return (
    <span className="lettering grid size-12 place-items-center rounded-lg bg-white/70 text-laterite" aria-hidden="true">
      {file.isImage ? "Photo" : "PDF"}
    </span>
  );
}
