/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { CHAT_IMAGE_ERROR_WORDS, CHAT_IMAGES_PER_POST, prepareChatImage } from "@/lib/chat-images";
import { CHAT_POST_ERROR_WORDS, useDemo } from "@/lib/demo-store";
import type { ChatImage, PersonId, PhotoKind, ProjectId } from "@/lib/firm-data";
import { AttachIcon, CameraIcon, CheckIcon, CloseIcon, SendIcon } from "./icons";
import { PhotoArt, photoWords, SAMPLE_KINDS, type ChatPhoto } from "./photos";

// The message box at the foot of the chat: attach photos, write, send. Sending is immediate.
// A photo from the device is made small in the browser first (chat-images.ts) and kept with the
// post, so the team and the client both see it.

const MAX_PHOTOS = 6;

export function ChatComposer({ projectId, by, onSent }: { projectId: ProjectId; by: PersonId; onSent: () => void }) {
  const demo = useDemo();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<ChatPhoto[]>([]);
  const [tray, setTray] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const attachRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const firstPickRef = useRef<HTMLButtonElement>(null);
  const trayId = useId();
  const inputId = useId();

  // Opening the tray takes the focus into it, so the keyboard reaches the photos first.
  useEffect(() => {
    if (tray) firstPickRef.current?.focus();
  }, [tray]);

  const ready = !busy && (text.trim().length > 0 || chosen.length > 0);
  const isChosen = (kind: PhotoKind) => chosen.some((p) => p.type === "sample" && p.kind === kind);
  const imageCount = (list: ChatPhoto[]) => list.filter((p) => p.type === "image").length;

  const toggleSample = (kind: PhotoKind) => {
    setProblem(null);
    setChosen((list) =>
      list.some((p) => p.type === "sample" && p.kind === kind)
        ? list.filter((p) => !(p.type === "sample" && p.kind === kind))
        : list.length >= MAX_PHOTOS
          ? list
          : [...list, { type: "sample", kind }],
    );
  };

  const fromDevice = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    setTray(false);
    if (files.length === 0) return;
    const room = Math.max(0, Math.min(MAX_PHOTOS - chosen.length, CHAT_IMAGES_PER_POST - imageCount(chosen)));
    const taken = files.slice(0, room);
    let trouble: string | null = files.length > taken.length ? CHAT_POST_ERROR_WORDS["too-many"] : null;
    setProblem(null);
    setBusy(true);
    const images: ChatImage[] = [];
    for (const file of taken) {
      const result = await prepareChatImage(file);
      if (result.ok) images.push(result.image);
      else trouble = CHAT_IMAGE_ERROR_WORDS[result.reason];
    }
    setChosen((list) => {
      const fits = Math.max(0, Math.min(MAX_PHOTOS - list.length, CHAT_IMAGES_PER_POST - imageCount(list)));
      return [...list, ...images.slice(0, fits).map((image): ChatPhoto => ({ type: "image", image }))];
    });
    setBusy(false);
    setProblem(trouble);
    inputRef.current?.focus();
  };

  const send = () => {
    if (!ready) return;
    const result = demo.addChatPost(
      projectId,
      {
        text,
        photos: chosen.flatMap((p) => (p.type === "sample" ? [p.kind] : [])),
        images: chosen.flatMap((p) => (p.type === "image" ? [p.image] : [])),
      },
      by,
    );
    if (!result.ok) {
      setProblem(CHAT_POST_ERROR_WORDS[result.reason]);
      return;
    }
    setText("");
    setChosen([]);
    setTray(false);
    setProblem(null);
    onSent();
    inputRef.current?.focus();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send();
  };

  // Enter sends on a keyboard; on a touch screen Enter is a new line and the button sends.
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    send();
  };

  const closeTray = () => {
    setTray(false);
    attachRef.current?.focus();
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && tray) {
          event.stopPropagation();
          closeTray();
        }
      }}
      className="relative border-t border-ink/10 px-2 pt-2 pb-2 sm:px-3 sm:pb-3"
      noValidate
    >
      {tray && (
        <div
          id={trayId}
          role="group"
          aria-label="Add photos"
          className="chat-tray glass-pop absolute inset-x-2 bottom-full z-10 mb-2 grid gap-3 p-3 sm:inset-x-3 sm:right-auto sm:w-[min(26rem,calc(100%-1.5rem))]"
        >
          <div className="flex items-center gap-2">
            <button
              ref={firstPickRef}
              type="button"
              className="btn btn-primary min-h-11 flex-1 justify-center gap-2"
              onClick={() => fileRef.current?.click()}
            >
              <CameraIcon size={18} />
              From device
            </button>
            <button type="button" className="chat-round btn btn-glass" onClick={closeTray} aria-label="Close photos">
              <CloseIcon size={18} />
            </button>
          </div>
          <p className="lettering text-ink-soft">Site photos</p>
          <div className="grid grid-cols-4 gap-2">
            {SAMPLE_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className="chat-pick"
                aria-pressed={isChosen(kind)}
                onClick={() => toggleSample(kind)}
                aria-label={photoWords({ type: "sample", kind })}
              >
                <span className="chat-photo">
                  <PhotoArt photo={{ type: "sample", kind }} />
                </span>
                {isChosen(kind) && (
                  <span className="chat-pick-mark" aria-hidden>
                    <CheckIcon size={14} />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Outside the tray, so a photo still being read is not lost when the tray closes. */}
      <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={fromDevice} />

      {(chosen.length > 0 || busy) && (
        <ul className="mb-2 flex gap-2 overflow-x-auto px-1 pt-1 pb-1" aria-label="Photos to send">
          {chosen.map((photo, i) => (
            <li key={`${photo.type}-${photoWords(photo)}-${i}`} className="relative w-20 flex-none">
              <span className="chat-photo">
                <PhotoArt photo={photo} from={photo.type === "image" ? `Your photo ${i + 1}` : undefined} />
              </span>
              <button
                type="button"
                className="absolute -top-1 -right-1 grid size-11 place-items-start justify-end p-0.5"
                onClick={() => setChosen((list) => list.filter((_, j) => j !== i))}
                aria-label={`Remove ${photo.type === "image" ? `photo ${i + 1}` : photoWords(photo)}`}
              >
                <span className="grid size-6 place-items-center rounded-full bg-rosewood text-lime">
                  <CloseIcon size={14} />
                </span>
              </button>
            </li>
          ))}
          {busy && (
            <li className="w-20 flex-none">
              <span className="chat-photo chat-photo-busy grid place-items-center text-ink-soft">
                <CameraIcon size={20} />
              </span>
            </li>
          )}
        </ul>
      )}

      <p className="sr-only" role="status">
        {busy ? "Adding photo" : ""}
      </p>
      {problem && (
        <p className="late-text px-2 pb-2 text-13" role="alert">
          {problem}
        </p>
      )}

      <div className="flex items-end gap-2">
        <button
          ref={attachRef}
          type="button"
          className="chat-round btn btn-glass"
          aria-label="Attach photos"
          aria-expanded={tray}
          aria-controls={tray ? trayId : undefined}
          aria-disabled={busy}
          onClick={() => {
            if (busy) return;
            if (tray) closeTray();
            else setTray(true);
          }}
        >
          <AttachIcon />
        </button>
        <label htmlFor={inputId} className="sr-only">
          Message
        </label>
        <textarea
          ref={inputRef}
          id={inputId}
          rows={1}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (problem) setProblem(null);
          }}
          onKeyDown={onKey}
          placeholder="Message"
          className="glass-field chat-input min-w-0 flex-1 text-17 text-ink lg:text-15 placeholder:text-ink-soft"
        />
        <button type="submit" className="chat-round btn btn-primary" aria-label="Send" aria-disabled={!ready}>
          <SendIcon />
        </button>
      </div>
    </form>
  );
}
