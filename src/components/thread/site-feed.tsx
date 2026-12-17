/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import "./chat.css";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { WeekVideos } from "@/components/client-home/week-kit";
import { today } from "@/lib/clock";
import { useFirm } from "@/lib/demo-store";
import type { SiteFeedItem } from "@/lib/firm";
import type { ProjectId, StaffRole } from "@/lib/firm-data";
import { addDays, datePart, formatDate, formatTime, shortWeekdayDate } from "@/lib/format";
import { PROJECT_HREF, STAGE_SECTION } from "@/lib/project-routes";
import { CameraIcon, PrevIcon } from "./icons";
import { colourOf, roleWords } from "./people";
import { Lightbox, PhotoGrid, type ChatPhoto } from "./photos";

// The site's side of a house's updates (Poetry, 12 Dec, D10): the photos and videos the site
// team posted (the weekly and stage uploads, and their own photo posts), each with the poster's
// caption, newest first. No text box and nothing from the client: the client chat is for the
// client, the architects, business development and the office. The site people read it beside
// the project from 1280 px and as its own screen below that; the architects and the admin can
// read it too. Photos are posted from the stage screen, which "Add photos" opens.

function dayWords(date: string): string {
  if (date === today()) return "Today";
  if (date === addDays(today(), -1)) return "Yesterday";
  return date.slice(0, 4) === today().slice(0, 4) ? shortWeekdayDate(date) : formatDate(date);
}

function photosOfItem(item: SiteFeedItem): ChatPhoto[] {
  return [
    ...item.images.map((image): ChatPhoto => ({ type: "image", image })),
    ...item.photos.map((kind): ChatPhoto => ({ type: "sample", kind })),
  ];
}

/** How the feed takes its height: the panel beside the project, or its own screen. */
type FeedFill = "panel" | "screen";

export function SiteFeed({
  projectId,
  role,
  title = "Site updates",
  heading = "h2",
  fill,
  back,
  aside,
}: {
  projectId: ProjectId;
  /** Whose screen: the site gets "Add photos" (to the open stage's photos). */
  role: StaffRole;
  title?: string;
  heading?: "h1" | "h2";
  fill: FeedFill;
  back?: { href: string; label: string };
  /** Under the title: the switch to the client chat, for those who read both. */
  aside?: ReactNode;
}) {
  const firm = useFirm();
  const items = firm.siteFeed(projectId);
  const open = firm.stageBoard(projectId)?.open ?? null;
  const [lightbox, setLightbox] = useState<{ photos: ChatPhoto[]; index: number; caption: string } | null>(null);
  const Heading = heading;

  return (
    <section className={`glass flex flex-col overflow-hidden chat-fill-${fill}`} aria-label={title}>
      <header className={`flex flex-wrap items-center gap-3 border-b border-ink/10 py-3 ${back ? "pr-4 pl-2" : "px-4"}`}>
        {back && (
          <Link href={back.href} className="chat-round btn btn-glass" aria-label={back.label}>
            <PrevIcon size={22} />
          </Link>
        )}
        <span className="grid size-11 flex-none place-items-center rounded-full bg-kota text-lime" aria-hidden>
          <CameraIcon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <Heading className="truncate text-17 font-semibold text-ink">{title}</Heading>
          <p className="truncate text-13 text-ink-soft">Photos and videos from the site team</p>
        </div>
        {aside && <div className="basis-full">{aside}</div>}
      </header>

      <div className={`chat-scroll min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4 ${fill === "panel" ? "chat-scroll-tight" : "sm:px-5"}`} tabIndex={0} aria-label="Updates, newest first">
        {items.length === 0 ? (
          <div className="grid h-full content-center justify-items-center gap-2 px-4 py-8 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-ink/8 text-ink-soft" aria-hidden>
              <CameraIcon size={24} />
            </span>
            <p className="text-17 font-semibold text-ink">No photos yet</p>
            <p className="max-w-[16rem] text-15 text-ink-soft">
              {role === "site" && open
                ? "Post the first photos from the open stage."
                : "Photos and videos from the site show here as the site team posts them."}
            </p>
          </div>

        ) : (
          // One track that cannot grow past the panel, so a post's photos shrink to it instead of
          // pushing the card out under the scrollbar.
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-3">

            {items.map((item) => {
              const photos = photosOfItem(item);
              const person = firm.person(item.by);
              const when = `${dayWords(datePart(item.at))} ${formatTime(item.at)}`;
              const caption = `${item.byName}, ${when}${item.stage ? ` · Stage ${item.stage}` : ""}`;
              return (
                <li key={item.id}>
                  <article className="glass-inner grid grid-cols-[minmax(0,1fr)] gap-2 p-2.5">
                    <p className="flex flex-wrap items-baseline gap-x-2 px-1 text-13">
                      <span className="font-semibold" style={{ color: colourOf(item.by) }}>
                        {item.byName}
                      </span>
                      {person && <span className="text-ink-soft">{roleWords(person)}</span>}
                      <span className="ml-auto flex items-baseline gap-2 text-ink-soft">
                        {item.stage !== null && <span className="glass-chip">Stage {item.stage}</span>}
                        <time dateTime={item.at}>{when}</time>
                      </span>
                    </p>
                    {photos.length > 0 && (
                      <PhotoGrid photos={photos} from={`Site photo from ${caption}`} onOpen={(index) => setLightbox({ photos, index, caption })} />
                    )}
                    <WeekVideos videos={item.videos} />
                    {item.caption && <p className="px-1 text-15 whitespace-pre-wrap text-ink">{item.caption}</p>}
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {role === "site" && open && (
        <div className="border-t border-ink/10 px-3 py-2.5">
          <Link href={PROJECT_HREF.stage(projectId, open.n, STAGE_SECTION.photos)} className="btn btn-primary min-h-11 w-full gap-2">
            <CameraIcon size={18} />
            Add photos
          </Link>
        </div>
      )}

      <Lightbox
        open={lightbox !== null}
        photos={lightbox?.photos ?? []}
        index={lightbox?.index ?? 0}
        caption={lightbox?.caption ?? ""}
        from={lightbox ? `Site photo from ${lightbox.caption}` : undefined}
        onIndex={(index) => setLightbox((box) => (box ? { ...box, index } : box))}
        onClose={() => setLightbox(null)}
      />
    </section>
  );
}
