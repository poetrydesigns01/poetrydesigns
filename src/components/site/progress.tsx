/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { Lightbox, PhotoArt, type ChatPhoto } from "@/components/thread/photos";
import "@/components/thread/chat.css";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { datePart, dayCount, shortWeekdayDate } from "@/lib/format";
import { PROJECT_HREF } from "@/lib/project-routes";
import type { ProgressVideo } from "@/lib/site-data";
import type { WeekRow, WeeklyEntryView } from "@/lib/site-stages";
import { WeeklyUploadForm, clipLength, liveVideoUrl } from "./progress-form";
import { Icon, PanelHead } from "./site-kit";

// Progress: the latest photos from site, the weekly upload due every Saturday (and when the
// next one is due, or how late it is), and the weeks before. The client sees the same photos,
// the percent and the remarks in her portal. On a stage's own screen (Poetry, 12 Dec) the panel
// is that stage's photos only, the newest one large, and the form posts for that stage.

function photosOf(entry: WeeklyEntryView): ChatPhoto[] {
  return [
    ...entry.images.map((image): ChatPhoto => ({ type: "image", image })),
    ...entry.photos.map((kind): ChatPhoto => ({ type: "sample", kind })),
  ];
}

/** The day an upload was posted, "Wed 11 Nov": the client's portal names it by the same day. */
function postedOn(entry: WeeklyEntryView): string {
  return shortWeekdayDate(datePart(entry.at));
}

type Opened = { photos: ChatPhoto[]; index: number; caption: string } | null;

/** A video over the page. It plays while this tab still holds the file. */
function VideoDialog({ url, name, onClose }: { url: string | null; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (url && !dialog.open) dialog.showModal();
    if (!url && dialog.open) dialog.close();
  }, [url]);
  return (
    <dialog
      ref={ref}
      className="site-video"
      aria-label={name || "Video"}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {url && (
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-15">{name}</p>
            <button type="button" className="chat-dark-btn" onClick={onClose} aria-label="Close video" autoFocus>
              <Icon name="close" />
            </button>
          </div>
          <video src={url} controls autoPlay playsInline />
        </div>
      )}
    </dialog>
  );
}

/** One video of a week: its frame and its length; a play button while the tab still holds the file. */
function VideoTile({ projectId, video, onPlay }: { projectId: ProjectId; video: ProgressVideo; onPlay: (url: string, name: string) => void }) {
  const url = liveVideoUrl(projectId, video);
  const picture = video.poster ? (
    // A small frame kept with the upload: nothing for the image optimiser to fetch.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={video.poster.src} alt="" decoding="async" />
  ) : (
    <span className="grid h-full place-items-center text-ink-soft">
      <Icon name="video" className="size-6" />
    </span>
  );
  const length = (
    <span aria-hidden="true" className="absolute bottom-1 left-1 flex items-center gap-1 rounded-full bg-rosewood/80 px-1.5 text-13 tabular-nums text-lime">
      <Icon name={url ? "play" : "video"} className="size-3.5" />
      {clipLength(video.seconds)}
    </span>
  );
  if (!url)
    return (
      <span className="site-shot" role="img" aria-label={`Video, ${clipLength(video.seconds)}, ${video.name}`} title={video.name}>
        {picture}
        {length}
      </span>
    );
  return (
    <button type="button" className="site-shot" onClick={() => onPlay(url, video.name)} aria-label={`Play video, ${clipLength(video.seconds)}, ${video.name}`}>
      {picture}
      {length}
    </button>
  );
}

/** A week's photos as square tiles: the first `max`, with "+n" on the last when there are more. `big` makes the first one large. */
function Shots({
  entry,
  max,
  cols,
  onOpen,
  onPlay,
  big = false,
}: {
  entry: WeeklyEntryView;
  max: number;
  cols: string;
  onOpen: (opened: Opened) => void;
  onPlay: (url: string, name: string) => void;
  big?: boolean;
}) {
  const photos = photosOf(entry);
  const room = Math.max(1, max - entry.videos.length);
  const shown = photos.slice(0, room);
  const more = photos.length - shown.length;
  const day = postedOn(entry);
  const caption = `${day} · ${entry.stageName} · ${entry.percent}%`;
  return (
    <ul className={`grid gap-1.5 ${cols}`}>
      {shown.map((photo, i) => (
        <li key={`${photo.type}-${i}`} className={big && i === 0 ? "col-span-2 row-span-2" : undefined}>
          <button
            type="button"
            className="site-shot"
            onClick={() => onOpen({ photos, index: i, caption })}
            aria-label={`Open photo ${i + 1} of ${photos.length}, ${day}`}
          >
            <PhotoArt photo={photo} from={`Photo ${i + 1}, ${day}`} />
            {i === shown.length - 1 && more > 0 && (
              <span className="site-shot-more" aria-hidden="true">
                +{more}
              </span>
            )}
          </button>
        </li>
      ))}
      {entry.videos.map((video, i) => (
        <li key={`${video.name}-${i}`}>
          <VideoTile projectId={entry.projectId} video={video} onPlay={onPlay} />
        </li>
      ))}
    </ul>
  );
}

/** Whether the week's upload came on its Saturday. Only the upload that answers a Saturday says so: one more in the same week is extra. */
function WeekChip({ entry, weeks }: { entry: WeeklyEntryView; weeks: WeekRow[] }) {
  if (!weeks.some((w) => w.entryId === entry.id)) return null;
  return (
    <p>
      {entry.onTime ? <StatusChip tone="done">On Saturday</StatusChip> : <StatusChip tone="waiting">{dayCount(entry.daysLate)} after Saturday</StatusChip>}
    </p>
  );
}

/** An earlier upload: one row that opens to its photos and remarks. */
function EarlierWeek({
  entry,
  weeks,
  onOpen,
  onPlay,
}: {
  entry: WeeklyEntryView;
  weeks: WeekRow[];
  onOpen: (opened: Opened) => void;
  onPlay: (url: string, name: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <li className={`glass-row ${open ? "bg-white/40" : ""}`}>
      <button type="button" className="site-row-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="flex items-center justify-between gap-3">
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate text-15 font-semibold text-ink">{postedOn(entry)}</span>
            <span className="truncate text-13 text-ink-soft">
              {entry.stageName} · {entry.byName.split(" ")[0]} · {entry.photoCount} photos
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="figure text-17 text-ink">
              {entry.percent}
              <span className="text-13">%</span>
            </span>
            <Icon name="chevron" className="site-chevron size-5 text-ink-soft" />
          </span>
        </span>
      </button>
      {open && (
        <div id={id} className="grid gap-2 px-3 pb-3">
          <Shots entry={entry} max={8} cols="grid-cols-4" onOpen={onOpen} onPlay={onPlay} />
          <p className="text-15 text-ink">{entry.remarks}</p>
          <WeekChip entry={entry} weeks={weeks} />
        </div>
      )}
    </li>
  );
}

export function ProgressPanel({
  projectId,
  person,
  id,
  n,
  bare = false,
}: {
  projectId: ProjectId;
  person: PersonId;
  id?: string;
  /** One stage's photos only, on its own screen; the form posts for it. */
  n?: number;
  /** Under a row that already says "Photos" and when they are due (the stage screen): no head of its own. */
  bare?: boolean;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const headId = useId();
  const formId = useId();
  const weekly = firm.weeklyProgress(projectId);
  const staged = n !== undefined;
  // The open stage owes the week's photos; a stage done or still to open does not.
  const openHere = !staged || firm.stageOf(projectId, n)?.state === "open";
  const entries = staged ? weekly.entries.filter((e) => e.stage === n) : weekly.entries;
  const may = weekly.applies && weekly.stages.length > 0 && (!staged || weekly.stages.includes(n)) && demo.mayActOnSite(projectId, person);
  const owed = openHere && (weekly.state === "due" || weekly.state === "late");
  // Open while the week is owed; otherwise behind its button. Once chosen, the choice stays.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const posting = may && (chosen ?? owed);
  const [opened, setOpened] = useState<Opened>(null);
  const [playing, setPlaying] = useState<{ url: string; name: string } | null>(null);

  if (!staged && !weekly.applies && weekly.entries.length === 0) return null;

  const latest = staged ? (entries[0] ?? null) : weekly.latest;
  const earlier = entries.slice(1);
  // Saturdays with nothing posted, the newest first: owed by the open stage only.
  const missing = openHere ? weekly.weeks.filter((w) => w.entryId === null && w.state !== "due") : [];
  const play = (url: string, name: string) => setPlaying({ url, name });

  return (
    <section
      id={id}
      className="site-jump glass grid gap-3 p-2 sm:p-3"
      aria-labelledby={bare ? undefined : headId}
      aria-label={bare ? (staged ? "Photos" : "Progress") : undefined}
    >
      {!bare && (
        <PanelHead id={headId} title={staged ? "Photos" : "Progress"} icon="camera">
          {weekly.applies && openHere && weekly.dueWords && (
            <StatusChip tone={weekly.tone}>{weekly.state === "late" ? `Photos ${weekly.dueWords}` : weekly.dueWords}</StatusChip>
          )}
        </PanelHead>
      )}


      {latest ? (
        <div className="grid gap-2 px-1">
          <Shots entry={latest} max={6} cols="grid-cols-3" onOpen={setOpened} onPlay={play} big={staged} />
          <div className="flex items-start justify-between gap-3">
            <div className="grid min-w-0 gap-0.5">
              <p className="text-15 font-semibold text-ink">
                {postedOn(latest)} · {latest.stageName}
              </p>
              <p className="text-13 text-ink-soft">
                {latest.byName.split(" ")[0]} · {latest.photoCount} photos
                {latest.videos.length > 0 && ` · ${latest.videos.length} ${latest.videos.length === 1 ? "video" : "videos"}`}
              </p>
            </div>
            <p className="figure shrink-0 text-22 leading-none text-ink">
              {latest.percent}
              <span className="text-15">%</span>
            </p>
          </div>
          <p className="text-15 text-ink">{latest.remarks}</p>
        </div>
      ) : (
        <p className="px-2 text-15 text-ink-soft">{staged ? "No photos for this stage yet" : "No photos yet"}</p>
      )}

      {may && (
        <div className="grid gap-2 px-1">
          <button
            type="button"
            className={`btn ${owed && !posting ? "btn-primary" : "btn-glass"} w-full gap-2`}
            aria-expanded={posting}
            aria-controls={formId}
            onClick={() => setChosen(!posting)}
          >
            <Icon name={posting ? "chevron" : "camera"} className={posting ? "size-5 rotate-180" : "size-5"} />
            {posting ? "Close" : staged ? "Add photos or video" : "Post the week's photos"}
          </button>
          {posting && (
            <div id={formId}>
              <WeeklyUploadForm projectId={projectId} person={person} stage={n} onPosted={() => setChosen(false)} />
            </div>
          )}
          {weekly.applies && openHere && !posting && (
            <p className="flex items-center gap-2 px-1 text-13 text-ink-soft">
              <Icon name="calendar" className="size-4" />
              Every Saturday · {weekly.minPhotos} photos or more
            </p>
          )}
        </div>
      )}

      {(missing.length > 0 || earlier.length > 0) && (
        <div className="grid gap-1">
          <p className="lettering px-2 text-ink-soft">Earlier weeks</p>
          <ul className="grid gap-0.5">
            {missing.map((w) => (
              <li key={w.week} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2">
                <span className="text-15 font-semibold text-ink">{shortWeekdayDate(w.week)}</span>
                <StatusChip tone="late">{w.state === "late" ? `Not posted · ${dayCount(w.daysLate)} late` : "Not posted"}</StatusChip>
              </li>
            ))}
            {earlier.map((entry) => (
              <EarlierWeek key={entry.id} entry={entry} weeks={weekly.weeks} onOpen={setOpened} onPlay={play} />
            ))}
          </ul>
        </div>
      )}

      {!staged && (
        <Link href={PROJECT_HREF.chat(projectId)} className="link inline-flex min-h-11 items-center justify-self-start px-2 text-15 text-ink">
          Site updates
        </Link>
      )}

      <Lightbox
        open={opened !== null}
        photos={opened?.photos ?? []}
        index={opened?.index ?? 0}
        caption={opened?.caption ?? ""}
        onIndex={(index) => setOpened((current) => (current ? { ...current, index } : current))}
        onClose={() => setOpened(null)}
      />
      <VideoDialog url={playing?.url ?? null} name={playing?.name ?? ""} onClose={() => setPlaying(null)} />
    </section>
  );
}
