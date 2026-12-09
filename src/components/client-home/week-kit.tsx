/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { Lightbox, PhotoArt, type ChatPhoto } from "@/components/thread/photos";
import "@/components/thread/chat.css";
import type { ChatImage, PhotoKind } from "@/lib/firm-data";
import { shortWeekdayDate } from "@/lib/format";
import type { ProgressVideo } from "@/lib/site-data";
import "./week.css";

// The parts every screen that shows a week's site photos shares: the photos as a mosaic (one
// large, four small) or as a strip of small tiles, each opening full size on a tap; the
// videos named in the week; and the bar that says how far the stage has got. The client's
// home, her timeline and the staff's project record all draw a week with these.

type WeekMedia = { photos: PhotoKind[]; images: ChatImage[]; videos: ProgressVideo[] };

/**
 * The day a week's photos were posted, as its name on screen: "Sat 7 Nov". The day itself, not
 * the Saturday it counts for: a second upload in the same week then reads "Wed 11 Nov".
 */
export function postedWords(week: { at: string }): string {
  return shortWeekdayDate(week.at);
}

/** A week's photos in the order they show: the device's own first, then the drawn site tiles. */
function weekPhotos(week: Pick<WeekMedia, "photos" | "images">): ChatPhoto[] {
  return [
    ...week.images.map((image): ChatPhoto => ({ type: "image", image })),
    ...week.photos.map((kind): ChatPhoto => ({ type: "sample", kind })),
  ];
}

/** "0:42", "12:05": a video's length. "" when the browser could not read it. */
function lengthWords(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * A week's photos. `lead`: one large photo with four small ones (the fifth tile counts the
 * rest). `strip`: up to six small tiles in a row. Any tile opens the photo full size, with
 * the arrows to the others.
 */
export function WeekPhotos({
  week,
  caption,
  layout = "lead",
}: {
  week: Pick<WeekMedia, "photos" | "images">;
  /** What the enlarged photo says above it: "Sat 7 Nov · First floor block work". */
  caption: string;
  layout?: "lead" | "strip";
}) {
  const photos = weekPhotos(week);
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return null;
  const room = layout === "lead" ? 5 : 6;
  const shown = photos.slice(0, room);
  const more = photos.length - shown.length;

  return (
    <>
      <div className={layout === "lead" ? "week-mosaic" : "week-strip"}>
        {shown.map((photo, i) => (
          <button
            key={`${photo.type}-${i}`}
            type="button"
            className="chat-photo"
            data-lead={layout === "lead" && i === 0 ? "" : undefined}
            onClick={() => setOpen(i)}
            aria-label={`Open photo ${i + 1} of ${photos.length}, ${caption}`}
          >
            <PhotoArt photo={photo} from={`Site photo ${i + 1}, ${caption}`} />
            {i === shown.length - 1 && more > 0 && (
              <span className="week-more" aria-hidden="true">
                +{more}
              </span>
            )}
          </button>
        ))}
      </div>
      <Lightbox
        open={open !== null}
        photos={photos}
        index={open ?? 0}
        caption={caption}
        from={`Site photo, ${caption}`}
        onIndex={setOpen}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** The videos a week names. Only the name, the length and one frame are kept, so they are listed, not played. */
export function WeekVideos({ videos }: { videos: ProgressVideo[] }) {
  if (videos.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Videos">
      {videos.map((video, i) => {
        const length = lengthWords(video.seconds);
        return (
          <li key={`${video.name}-${i}`} className="glass-chip gap-1.5" title={video.name}>
            <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M3 5.5h9.5v9H3zM12.5 8.8 17 6.2v7.6l-4.5-2.6" />
            </svg>
            Video
            {length && <span className="figure font-normal">{length}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** How far the stage has got: a bar from the left. */
export function WeekBar({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <span className="week-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span style={{ transform: `scaleX(${value / 100})` }} />
    </span>
  );
}
