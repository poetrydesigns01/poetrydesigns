/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ChatImage, FirmEvent, Post } from "./firm-data";

// Photos in a project's chat, from the team or the client. The tab keeps its record in
// sessionStorage (a few MB), so a photo is made small in the browser before it is posted: at
// most CHAT_IMAGE_MAX_SIDE pixels on the long side as a JPEG, smaller again until it fits
// CHAT_IMAGE_MAX_CHARS, and the tab's photos together stay under CHAT_IMAGE_BUDGET. Big enough
// to read on a phone and in the lightbox. prepareChatImage is browser only: call it from a
// handler, never during render. The rest is pure.

/** Longest side of a chat photo, in pixels, before any further shrinking. */
export const CHAT_IMAGE_MAX_SIDE = 1280;
/** The most characters one photo's data URL may take (about 135 KB of JPEG). */
export const CHAT_IMAGE_MAX_CHARS = 180_000;
/** The most characters all the chat photos in the tab may take together. */
export const CHAT_IMAGE_BUDGET = 1_200_000;
/**
 * The most characters the tab's whole record may take once a post with photos is added. The
 * browser keeps about 2.5 million (Safari) to 5 million characters per tab; this leaves room
 * for every other event after it.
 */
export const CHAT_RECORD_LIMIT = 2_000_000;
/** Photos in one post. */
export const CHAT_IMAGES_PER_POST = 4;
/** Files above this are refused before they are read. */
export const CHAT_IMAGE_MAX_BYTES = 15 * 1024 * 1024;

/** Sizes and qualities tried in turn until the photo fits CHAT_IMAGE_MAX_CHARS. */
const TRIES: { side: number; quality: number }[] = [
  { side: CHAT_IMAGE_MAX_SIDE, quality: 0.78 },
  { side: CHAT_IMAGE_MAX_SIDE, quality: 0.66 },
  { side: 1024, quality: 0.66 },
  { side: 880, quality: 0.6 },
  { side: 720, quality: 0.56 },
  { side: 560, quality: 0.5 },
];

export type ChatImageResult =
  | { ok: true; image: ChatImage }
  | { ok: false; reason: "not-image" | "too-large" | "unreadable" };

/** The words for a refusal, for the composer. */
export const CHAT_IMAGE_ERROR_WORDS: Record<Exclude<ChatImageResult, { ok: true }>["reason"], string> = {
  "not-image": "Choose a photo",
  "too-large": "Over 15 MB",
  unreadable: "Could not read it",
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("unreadable"));
    img.src = url;
  });
}

/** Reads a photo file and returns it small enough to keep in the chat, as a JPEG data URL. */
export async function prepareChatImage(file: File): Promise<ChatImageResult> {
  if (!file.type.startsWith("image/")) return { ok: false, reason: "not-image" };
  if (file.size > CHAT_IMAGE_MAX_BYTES) return { ok: false, reason: "too-large" };
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return { ok: false, reason: "unreadable" };
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: false, reason: "unreadable" };
    let last: ChatImage | null = null;
    for (const t of TRIES) {
      const scale = Math.min(1, t.side / Math.max(w, h));
      const width = Math.max(1, Math.round(w * scale));
      const height = Math.max(1, Math.round(h * scale));
      canvas.width = width;
      canvas.height = height;
      // JPEG has no transparency: a PNG's clear parts become white, not black.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);
      last = { name: file.name || "photo.jpg", src: canvas.toDataURL("image/jpeg", t.quality), width, height };
      if (last.src.length <= CHAT_IMAGE_MAX_CHARS) return { ok: true, image: last };
    }
    return last && last.src.length <= CHAT_IMAGE_MAX_CHARS ? { ok: true, image: last } : { ok: false, reason: "too-large" };
  } catch {
    return { ok: false, reason: "unreadable" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A photo the chat may keep: a JPEG, PNG or WebP data URL within the size, or a path from /public. */
export function validChatImage(image: unknown): image is ChatImage {
  if (typeof image !== "object" || image === null) return false;
  const x = image as Partial<ChatImage>;
  if (typeof x.name !== "string" || typeof x.src !== "string") return false;
  if (!(typeof x.width === "number" && x.width > 0 && typeof x.height === "number" && x.height > 0)) return false;
  const data = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.src) && x.src.length <= CHAT_IMAGE_MAX_CHARS;
  const path = /^\/[A-Za-z0-9/_.-]+\.(jpe?g|png|webp)$/i.test(x.src);
  return data || path;
}

/** Characters the tab's chat photos take now (data URLs only; a /public path costs nothing). */
export function chatImageChars(events: FirmEvent[]): number {
  let total = 0;
  for (const e of events)
    if (e.kind === "post.added") for (const image of e.post.images ?? []) if (image.src.startsWith("data:")) total += image.src.length;
  return total;
}

/** Whether these photos still fit the tab's room for chat photos. */
export function chatImagesFit(events: FirmEvent[], images: ChatImage[]): boolean {
  const adding = images.reduce((sum, image) => sum + (image.src.startsWith("data:") ? image.src.length : 0), 0);
  return chatImageChars(events) + adding <= CHAT_IMAGE_BUDGET;
}

/** Whether the tab's whole record (`recordChars` long now) still fits once these photos are added. */
export function chatRecordFits(recordChars: number, images: ChatImage[]): boolean {
  if (images.length === 0) return true;
  return recordChars + images.reduce((sum, image) => sum + image.src.length + 120, 0) <= CHAT_RECORD_LIMIT;
}

/** A post's photos shared from a device (not the drawn site samples). */
export function imagesOf(post: Pick<Post, "images">): ChatImage[] {
  return post.images ?? [];
}
