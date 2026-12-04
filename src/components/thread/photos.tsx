/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useRef } from "react";
import { SamplePhoto } from "@/components/instruments/sample-photo";
import { imagesOf } from "@/lib/chat-images";
import type { ChatImage, PhotoKind, Post } from "@/lib/firm-data";
import { CloseIcon, ImageIcon, NextIcon, PrevIcon } from "./icons";

// Photos in the chat. A site photo is one of the drawn site kinds; a photo from the device is
// kept with the post itself (made small first, chat-images.ts), so the team and the client both
// see it after a reload. Older posts kept a device photo by its file name only: those show as a
// named tile.

export type ChatPhoto =
  | { type: "sample"; kind: PhotoKind }
  | { type: "image"; image: ChatImage }
  | { type: "file"; name: string };

export const SAMPLE_KINDS: PhotoKind[] = ["slab-pour", "shuttering", "curing", "columns", "blocks", "tiles", "steel", "sand"];

const SAMPLE_WORDS: Record<PhotoKind, string> = {
  "slab-pour": "Slab pour",
  shuttering: "Shuttering",
  curing: "Curing",
  columns: "Column steel",
  blocks: "Block wall",
  tiles: "Tiling",
  steel: "Steel bars",
  sand: "Sand",
};

export function photosOf(post: Pick<Post, "photos" | "files" | "images">): ChatPhoto[] {
  return [
    ...imagesOf(post).map((image): ChatPhoto => ({ type: "image", image })),
    ...post.photos.map((kind): ChatPhoto => ({ type: "sample", kind })),
    ...(post.files ?? []).map((name): ChatPhoto => ({ type: "file", name })),
  ];
}

export function photoWords(photo: ChatPhoto): string {
  if (photo.type === "sample") return SAMPLE_WORDS[photo.kind];
  return photo.type === "image" ? photo.image.name : photo.name;
}

/** A photo from a device says nothing by its file name: it reads as whose it is and when. */
function spokenAs(photo: ChatPhoto, from: string | undefined): string {
  return photo.type !== "sample" && from ? from : photoWords(photo);
}

/** Width over height for one photo shown alone: its own shape, kept between 3 by 4 and 16 by 10. */
function shapeOf(photo: ChatPhoto): number {
  if (photo.type !== "image") return 4 / 3;
  return Math.min(1.6, Math.max(0.75, photo.image.width / photo.image.height));
}

/**
 * One photo filling its box (4 by 3 unless the box says otherwise). `from` says whose post it
 * came in and when ("Photo from Suresh Gowda, Today 10:05 am"). A drawn site photo is described
 * by its drawing.
 */
export function PhotoArt({ photo, from }: { photo: ChatPhoto; from?: string }) {
  if (photo.type === "sample") return <SamplePhoto kind={photo.kind} tag={false} />;
  if (photo.type === "image") {
    // A small data URL kept with the post: nothing for the image optimiser to fetch.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo.image.src} alt={from ?? photo.image.name} decoding="async" />;
  }
  return (
    <span
      className="grid h-full w-full place-items-center content-center gap-1 bg-sand px-2 text-center"
      role="img"
      aria-label={from ? `${from}, ${photo.name}` : photo.name}
    >
      <ImageIcon className="text-laterite" />
      <span className="max-w-full truncate text-13 text-ink-soft">{photo.name}</span>
    </span>
  );
}

/**
 * The photos in a bubble: one photo as wide as the bubble in its own shape, or a grid of two
 * columns with "+n" on the fourth.
 */
export function PhotoGrid({
  photos,
  from,
  onOpen,
}: {
  photos: ChatPhoto[];
  /** Whose post and when, for the photos' text: "Photo from Suresh Gowda, Today 10:05 am". */
  from?: string;
  onOpen: (index: number) => void;
}) {
  const shown = photos.slice(0, 4);
  const more = photos.length - shown.length;
  const alone = shown.length === 1;
  return (
    <div className={`chat-photos grid gap-1 ${alone ? "grid-cols-1" : "grid-cols-2"}`}>
      {shown.map((photo, i) => {
        const wide = shown.length === 3 && i === 0;
        return (
          <button
            key={`${photo.type}-${i}`}
            type="button"
            className={`chat-photo ${wide ? "col-span-2" : ""}`}
            style={wide ? { aspectRatio: "8 / 3" } : alone ? { aspectRatio: String(shapeOf(photo)) } : undefined}
            onClick={() => onOpen(i)}
            aria-label={`Open photo ${i + 1} of ${photos.length}: ${spokenAs(photo, from)}`}
          >
            <PhotoArt photo={photo} from={from} />
            {i === 3 && more > 0 && (
              <span className="chat-photo-more" aria-hidden>
                +{more}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** A photo enlarged over the chat. Escape, the close button or a tap outside closes it. */
export function Lightbox({
  open,
  photos,
  index,
  caption,
  from,
  onIndex,
  onClose,
}: {
  open: boolean;
  photos: ChatPhoto[];
  index: number;
  caption: string;
  /** Whose post and when, for the photo's text: "Photo from Suresh Gowda, Today 10:05 am". */
  from?: string;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const photo = photos[index];
  const many = photos.length > 1;
  const step = (by: number) => onIndex((index + by + photos.length) % photos.length);

  return (
    <dialog
      ref={ref}
      className="chat-lightbox"
      aria-label={photo ? spokenAs(photo, from) : "Photo"}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (!many) return;
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
    >
      {open && photo && (
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-15">
              {caption}
              {many && <span className="text-lime/75"> · {index + 1}/{photos.length}</span>}
            </p>
            <button type="button" className="chat-dark-btn" onClick={onClose} aria-label="Close photo" autoFocus>
              <CloseIcon />
            </button>
          </div>
          <div className="relative">
            {/* A photo from a device keeps its own shape, so a phone's upright photo fills the screen. */}
            <div
              className="chat-photo"
              style={photo.type === "image" ? { aspectRatio: String(photo.image.width / photo.image.height) } : undefined}
            >
              <PhotoArt photo={photo} from={from} />
            </div>
            {many && (
              <>
                <button
                  type="button"
                  className="chat-dark-btn chat-on-photo absolute top-1/2 left-2 -translate-y-1/2"
                  onClick={() => step(-1)}
                  aria-label="Previous photo"
                >
                  <PrevIcon />
                </button>
                <button
                  type="button"
                  className="chat-dark-btn chat-on-photo absolute top-1/2 right-2 -translate-y-1/2"
                  onClick={() => step(1)}
                  aria-label="Next photo"
                >
                  <NextIcon />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
