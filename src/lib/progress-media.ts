/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ChatImage, FirmEvent } from "./firm-data";
import { PROGRESS_MAX_PHOTOS, PROGRESS_MIN_PHOTOS, type ProgressVideo } from "./site-data";

// Photos and videos in a site's weekly upload. The tab keeps its record in sessionStorage
// (2.5 to 5 million characters, by browser), and the project chat already keeps photos there
// (chat-images.ts: up to 1.2 million characters, never past a record of 2 million). So a
// week's photos are made much smaller than chat photos: at most PROGRESS_PHOTO_MAX_SIDE pixels
// as a JPEG of at most PROGRESS_PHOTO_MAX_CHARS characters, so that every site's Saturday (four
// sites, six photos each) and the weeks after fit one sitting. A week may take at most half of
// what is left of PROGRESS_MEDIA_BUDGET, so as the room runs down the photos are made smaller
// still instead of being refused, and the record never passes PROGRESS_RECORD_LIMIT. A video
// is never kept: only its name, its length and one small frame are. When a week would not fit
// at all, it is refused in plain words before anything is recorded.
//
// prepareProgressPhoto, prepareProgressPhotos and prepareProgressVideo are browser only: call
// them from a handler, never during render. The rest is pure.

/** Longest side of a weekly photo, in pixels, before any further shrinking. */
const PROGRESS_PHOTO_MAX_SIDE = 720;
/** The most characters one weekly photo's data URL may take (about 27 KB of JPEG). */
const PROGRESS_PHOTO_MAX_CHARS = 36_000;
/** The fewest characters worth keeping a photo in: under this it is refused for want of room. */
const PROGRESS_PHOTO_MIN_CHARS = 8_000;
/** The most characters a video's frame may take. */
const PROGRESS_POSTER_MAX_CHARS = 20_000;
/** The most characters one week's photos and frames may take together: eight full photos and two frames. */
const PROGRESS_UPLOAD_MAX_CHARS = 340_000;
/** The most characters all the weekly photos in the tab may take together: six full weeks of six photos, and smaller ones after. */
const PROGRESS_MEDIA_BUDGET = 1_400_000;
/**
 * The most characters the tab's whole record may take once a week is added. Under the 2.5
 * million the smallest browser keeps, and above the chat's own 2 million so a tab full of chat
 * photos can still take a small week.
 */
const PROGRESS_RECORD_LIMIT = 2_300_000;
/** Photo files above this are refused before they are read. */
const PROGRESS_PHOTO_MAX_BYTES = 20 * 1024 * 1024;
/** Video files above this are refused before they are opened. */
const PROGRESS_VIDEO_MAX_BYTES = 500 * 1024 * 1024;

/** Sizes and qualities tried in turn until a photo fits. */
const TRIES: { side: number; quality: number }[] = [
  { side: PROGRESS_PHOTO_MAX_SIDE, quality: 0.62 },
  { side: 640, quality: 0.58 },
  { side: 560, quality: 0.54 },
  { side: 480, quality: 0.5 },
  { side: 400, quality: 0.46 },
  { side: 320, quality: 0.42 },
  { side: 240, quality: 0.4 },
];

type ProgressMediaProblem = "not-image" | "not-video" | "too-large" | "unreadable" | "too-many" | "no-room";

/** The words for a refusal, for the form. */
export const PROGRESS_MEDIA_ERROR_WORDS: Record<ProgressMediaProblem, string> = {
  "not-image": "Choose a photo",
  "not-video": "Choose a video",
  "too-large": "The file is too big",
  unreadable: "Could not read it",
  "too-many": `${PROGRESS_MAX_PHOTOS} photos at most`,
  "no-room": "No room left on this device",
};

/** What to do when a photo is refused for want of room, for the line under the refusals. */
export const PROGRESS_NO_ROOM_HELP = "Post with fewer photos. Earlier weeks' photos stay on this device.";

type ProgressPhotoResult = { ok: true; image: ChatImage } | { ok: false; reason: ProgressMediaProblem; name: string };
type ProgressVideoResult = { ok: true; video: ProgressVideo } | { ok: false; reason: ProgressMediaProblem; name: string };

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("unreadable"));
    img.src = url;
  });
}

/** Draws a picture (an image, or a video's current frame) small enough to fit `maxChars`, as a JPEG data URL. */
function shrink(source: CanvasImageSource, w: number, h: number, maxChars: number, name: string): ChatImage | null {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx || !w || !h) return null;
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
    ctx.drawImage(source, 0, 0, width, height);
    const src = canvas.toDataURL("image/jpeg", t.quality);
    if (src.length <= maxChars) return { name, src, width, height };
  }
  return null;
}

/**
 * Reads a photo file and returns it small enough for a weekly upload, as a JPEG data URL of at
 * most `maxChars` characters (PROGRESS_PHOTO_MAX_CHARS unless a smaller share is given).
 */
async function prepareProgressPhoto(file: File, maxChars: number = PROGRESS_PHOTO_MAX_CHARS): Promise<ProgressPhotoResult> {
  const name = file.name || "photo.jpg";
  if (!file.type.startsWith("image/")) return { ok: false, reason: "not-image", name };
  if (file.size > PROGRESS_PHOTO_MAX_BYTES) return { ok: false, reason: "too-large", name };
  if (maxChars < PROGRESS_PHOTO_MIN_CHARS) return { ok: false, reason: "no-room", name };
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const cap = Math.min(maxChars, PROGRESS_PHOTO_MAX_CHARS);
    const image = shrink(img, img.naturalWidth, img.naturalHeight, cap, name);
    if (image) return { ok: true, image };
    if (!img.naturalWidth) return { ok: false, reason: "unreadable", name };
    // It would not go small enough: the room left is what stopped it, unless it had a whole photo's worth.
    return { ok: false, reason: cap < PROGRESS_PHOTO_MAX_CHARS ? "no-room" : "too-large", name };
  } catch {
    return { ok: false, reason: "unreadable", name };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Reads several photo files for one week, each given an equal share of `room` characters (see
 * progressRoom) so the week fits together, the least a week needs included. Files past
 * PROGRESS_MAX_PHOTOS, counting the `already` chosen, are refused as "too-many"; with no room
 * every file is refused as "no-room".
 */
export async function prepareProgressPhotos(
  files: File[],
  room: number,
  already = 0,
): Promise<{ images: ChatImage[]; problems: { name: string; reason: ProgressMediaProblem }[] }> {
  const images: ChatImage[] = [];
  const problems: { name: string; reason: ProgressMediaProblem }[] = [];
  const taken = files.slice(0, Math.max(0, PROGRESS_MAX_PHOTOS - already));
  for (const extra of files.slice(taken.length)) problems.push({ name: extra.name || "photo.jpg", reason: "too-many" });
  let left = room;
  for (let i = 0; i < taken.length; i++) {
    // The room is shared with the photos still to come: these files, or as many as a week needs
    // at the least, so the first ones picked never leave too little for the rest.
    const sharers = Math.max(taken.length - i, PROGRESS_MIN_PHOTOS - already - i, 1);
    const share = Math.floor(left / sharers);
    const result = await prepareProgressPhoto(taken[i], Math.min(PROGRESS_PHOTO_MAX_CHARS, share));
    if (result.ok) {
      images.push(result.image);
      left -= mediaCost(result.image.src);
    } else problems.push({ name: result.name, reason: result.reason });
  }
  return { images, problems };
}

/**
 * Reads a video file for a weekly upload. The video is not kept: its name, its length in
 * seconds and one small frame are. A browser that cannot draw the frame still gives the name
 * and the length (0 when it cannot read that either).
 */
export async function prepareProgressVideo(file: File): Promise<ProgressVideoResult> {
  const name = file.name || "video.mp4";
  if (!file.type.startsWith("video/")) return { ok: false, reason: "not-video", name };
  if (file.size > PROGRESS_VIDEO_MAX_BYTES) return { ok: false, reason: "too-large", name };
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";
  const wait = (event: string, ms: number) =>
    new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), ms);
      video.addEventListener(
        event,
        () => {
          window.clearTimeout(timer);
          resolve(true);
        },
        { once: true },
      );
      video.addEventListener(
        "error",
        () => {
          window.clearTimeout(timer);
          resolve(false);
        },
        { once: true },
      );
    });
  try {
    const loaded = wait("loadedmetadata", 8000);
    video.src = url;
    if (!(await loaded)) return { ok: true, video: { name, seconds: 0 } };
    const seconds = Number.isFinite(video.duration) ? Math.max(0, Math.round(video.duration)) : 0;
    // A frame a little way in, where the picture has usually settled.
    const seeked = wait("seeked", 6000);
    video.currentTime = Math.min(1, (Number.isFinite(video.duration) ? video.duration : 0) / 2);
    const poster = (await seeked) ? shrink(video, video.videoWidth, video.videoHeight, PROGRESS_POSTER_MAX_CHARS, `${name}.jpg`) : null;
    return { ok: true, video: poster ? { name, seconds, poster } : { name, seconds } };
  } catch {
    return { ok: true, video: { name, seconds: 0 } };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

// ---- Pure: what may be kept, and whether it fits ----

const DATA_JPEG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const PUBLIC_PATH = /^\/[A-Za-z0-9/_.-]+\.(jpe?g|png|webp)$/i;

function validPicture(image: unknown, maxChars: number): image is ChatImage {
  if (typeof image !== "object" || image === null) return false;
  const x = image as Partial<ChatImage>;
  if (typeof x.name !== "string" || typeof x.src !== "string") return false;
  if (!(typeof x.width === "number" && x.width > 0 && typeof x.height === "number" && x.height > 0)) return false;
  return (DATA_JPEG.test(x.src) && x.src.length <= maxChars) || PUBLIC_PATH.test(x.src);
}

/** A photo a weekly upload may keep: a small JPEG, PNG or WebP data URL, or a path from /public. */
export function validProgressImage(image: unknown): image is ChatImage {
  return validPicture(image, PROGRESS_PHOTO_MAX_CHARS);
}

/** A video a weekly upload may name: a file name, a length in whole seconds, and at most one small frame. */
export function validProgressVideo(video: unknown): video is ProgressVideo {
  if (typeof video !== "object" || video === null) return false;
  const x = video as Partial<ProgressVideo>;
  if (typeof x.name !== "string" || !x.name.trim() || x.name.length > 160) return false;
  if (typeof x.seconds !== "number" || !Number.isFinite(x.seconds) || x.seconds < 0) return false;
  return x.poster === undefined || validPicture(x.poster, PROGRESS_POSTER_MAX_CHARS);
}

/** What a picture costs the record: its data URL and a little for its name and size (a /public path costs next to nothing). */
function mediaCost(src: string): number {
  return (src.startsWith("data:") ? src.length : 0) + 120;
}

/** Characters a week's photos and frames would take in the record. */
export function progressUploadChars(images: ChatImage[], videos: ProgressVideo[] = []): number {
  return (
    images.reduce((sum, image) => sum + mediaCost(image.src), 0) +
    videos.reduce((sum, video) => sum + (video.poster ? mediaCost(video.poster.src) : 0) + video.name.length + 40, 0)
  );
}

/** Characters the tab's weekly photos and frames take now. */
function progressMediaChars(events: FirmEvent[]): number {
  let total = 0;
  for (const e of events) if (e.kind === "progress.posted") total += progressUploadChars(e.images ?? [], e.videos ?? []);
  return total;
}

/**
 * Characters free for one more week's photos: never more than one week may take, never more
 * than half of what is left of the weekly budget (so the weeks after still have room, with
 * smaller photos), and never past the record's limit (`recordChars` long now).
 */
export function progressRoom(events: FirmEvent[], recordChars: number): number {
  const left = PROGRESS_MEDIA_BUDGET - progressMediaChars(events);
  return Math.max(0, Math.min(PROGRESS_UPLOAD_MAX_CHARS, Math.floor(left / 2), PROGRESS_RECORD_LIMIT - recordChars - 2_000));
}

/** Whether a week's photos and frames still fit the tab: its own limit, the weekly budget and the whole record. */
export function progressFits(events: FirmEvent[], recordChars: number, images: ChatImage[], videos: ProgressVideo[] = []): boolean {
  const adding = progressUploadChars(images, videos);
  // Drawn tiles and /public paths cost almost nothing: a week of them always fits.
  if (adding <= 4_000) return true;
  return adding <= progressRoom(events, recordChars);
}
