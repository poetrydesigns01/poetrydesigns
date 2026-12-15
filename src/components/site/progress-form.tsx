/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { getDemoSnapshot, useDemo, useFirm } from "@/lib/demo-store";
import type { ChatImage, PersonId, ProjectId } from "@/lib/firm-data";
import {
  PROGRESS_MEDIA_ERROR_WORDS,
  PROGRESS_NO_ROOM_HELP,
  prepareProgressPhotos,
  prepareProgressVideo,
  progressFits,
  progressRoom,
  progressUploadChars,
} from "@/lib/progress-media";
import { PROGRESS_MAX_VIDEOS, PROGRESS_REMARKS_MAX, STAGE_LABELS, type ProgressInput, type ProgressVideo } from "@/lib/site-data";
import { PROGRESS_PROBLEM_WORDS, type ProgressProblem } from "@/lib/site-stages";
import { Icon } from "./site-kit";
import { stageFigure, stageName } from "@/lib/words";

// The weekly upload, due every Saturday: at least five photos taken or chosen on the phone, a
// video if there is one, the stage, how far it has got and a line of remarks. The percent is
// what every progress bar then shows, and the client sees the photos and the remarks. Photos
// are made small in the browser before they are kept; a video is not kept at all, only its
// name, its length and one frame, so it plays only until the tab is loaded again.

// ---- Videos this tab can still play ----

const liveVideos = new Map<string, string>();

function videoKey(projectId: ProjectId, video: Pick<ProgressVideo, "name" | "seconds">): string {
  return `${projectId}:${video.name}:${video.seconds}`;
}

/** Lets go of a video's file: one taken out of the form again, or never posted. */
function dropVideo(key: string): void {
  const url = liveVideos.get(key);
  if (url) URL.revokeObjectURL(url);
  liveVideos.delete(key);
}

/** The address of a video picked in this tab, while the tab still holds the file; undefined after a reload. */
export function liveVideoUrl(projectId: ProjectId, video: Pick<ProgressVideo, "name" | "seconds">): string | undefined {
  return liveVideos.get(videoKey(projectId, video));
}

/** "0:42", "12:05". */
export function clipLength(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type FileProblem = { name: string; words: string; noRoom?: boolean };

export function WeeklyUploadForm({
  projectId,
  person,
  onPosted,
  stage: fixedStage,
}: {
  projectId: ProjectId;
  person: PersonId;
  /** Called once the week is recorded. */
  onPosted?: () => void;
  /** Posted from one stage's screen: the stage is that one, and the form does not ask. */
  stage?: number;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const weekly = firm.weeklyProgress(projectId);
  const [images, setImages] = useState<ChatImage[]>([]);
  const [videos, setVideos] = useState<ProgressVideo[]>([]);
  const [pickedStage, setStage] = useState<number | null>(null);
  const [pickedPercent, setPercent] = useState<number | null>(null);
  const [remarks, setRemarks] = useState("");
  const [problem, setProblem] = useState<ProgressProblem | null>(null);
  const [fileProblems, setFileProblems] = useState<FileProblem[]>([]);
  const [preparing, setPreparing] = useState(false);
  // A figure lower than the one posted before is asked about once (a slip of the slider).
  const [lowerAsked, setLowerAsked] = useState("");
  // Videos in the form and not posted: their files are let go of when the form goes away.
  const unposted = useRef(new Set<string>());
  useEffect(() => {
    const keys = unposted.current;
    return () => {
      keys.forEach(dropVideo);
      keys.clear();
    };
  }, []);

  const fixed = fixedStage !== undefined && weekly.stages.includes(fixedStage) ? fixedStage : null;
  const stage =
    fixed ?? (pickedStage !== null && weekly.stages.includes(pickedStage) ? pickedStage : (weekly.suggest?.stage ?? weekly.stages[0] ?? 0));
  // A stage already complete stays at 100: its photos may still be posted, its figure may not go back.
  const complete = firm.stageOf(projectId, stage)?.state === "complete";
  // The open stage starts from its figure so far.
  const percent = complete ? 100 : (pickedPercent ?? (weekly.suggest && weekly.suggest.stage === stage ? weekly.suggest.percent : 100));
  // The figure last posted for the stage (none yet: nothing to compare with).
  const shown = firm.stageOf(projectId, stage);
  const before = !complete && shown?.reported ? shown.percent : null;
  const busy = pause.pending !== null;
  const need = Math.max(0, weekly.minPhotos - images.length);
  const full = images.length >= weekly.maxPhotos;

  const pickPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // The same file may be picked again after it is removed.
    event.target.value = "";
    if (files.length === 0 || preparing) return;
    setPreparing(true);
    setProblem(null);
    const snapshot = getDemoSnapshot();
    const room = progressRoom(snapshot.events, JSON.stringify(snapshot).length) - progressUploadChars(images, videos);
    const result = await prepareProgressPhotos(files, Math.max(0, room), images.length);
    setImages((current) => [...current, ...result.images].slice(0, weekly.maxPhotos));
    setFileProblems(result.problems.map((p) => ({ name: p.name, words: PROGRESS_MEDIA_ERROR_WORDS[p.reason], noRoom: p.reason === "no-room" })));
    setPreparing(false);
  };

  const pickVideo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || preparing) return;
    if (videos.length >= PROGRESS_MAX_VIDEOS) return setProblem("videos-many");
    setPreparing(true);
    setProblem(null);
    const result = await prepareProgressVideo(file);
    if (result.ok) {
      const key = videoKey(projectId, result.video);
      // The same video picked twice is one video.
      if (!unposted.current.has(key)) {
        // The file stays with this tab only, so the video can be played until the tab is loaded
        // again. An older file under the same name and length is let go of first.
        dropVideo(key);
        liveVideos.set(key, URL.createObjectURL(file));
        unposted.current.add(key);
        setVideos((current) => [...current, result.video].slice(0, PROGRESS_MAX_VIDEOS));
      }
      setFileProblems([]);
    } else setFileProblems([{ name: result.name, words: PROGRESS_MEDIA_ERROR_WORDS[result.reason] }]);
    setPreparing(false);
  };

  const removeVideo = (index: number) => {
    const video = videos[index];
    if (!video) return;
    const key = videoKey(projectId, video);
    unposted.current.delete(key);
    dropVideo(key);
    setVideos((current) => current.filter((_, j) => j !== index));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || preparing) return;
    const input: ProgressInput = { stage, percent, remarks: remarks.trim(), images, videos };
    const wrong = firm.checkProgress(projectId, input, person);
    if (wrong) return setProblem(wrong);
    if (before !== null && percent < before && lowerAsked !== `${stage}:${percent}`) return setLowerAsked(`${stage}:${percent}`);
    const snapshot = getDemoSnapshot();
    if (!progressFits(snapshot.events, JSON.stringify(snapshot).length, images, videos)) return setProblem("full");
    setProblem(null);
    const { postWeeklyProgress } = demo;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    pause.start({
      verb: "Sending",
      what: `The week's photos for ${weekly.projectName}, ${stageFigure(stage, percent)}`,
      origin: submitter instanceof HTMLElement ? submitter : null,
      commit: () => {
        const result = postWeeklyProgress(projectId, input, person);
        if (!result.ok) return setProblem(result.reason);
        // Posted: the tab keeps these videos' files, so they still play until it is loaded again.
        unposted.current.clear();
        setImages([]);
        setVideos([]);
        setRemarks("");
        setStage(null);
        setPercent(null);
        setFileProblems([]);
        onPosted?.();
      },
    });
  };

  const photoProblem = problem === "photos-few" || problem === "photos-many" || problem === "bad-image" || problem === "full";

  return (
    <form onSubmit={submit} noValidate className="glass-inner grid gap-4 p-3" aria-label="The week's photos">
      <div className="grid gap-2" role="group" aria-labelledby={`${ids}-photos`}>
        <p id={`${ids}-photos`} className="flex items-center justify-between gap-2 text-15 font-semibold text-ink">
          Photos
          <span className={`text-15 font-normal tabular-nums ${need > 0 ? "text-ink-soft" : "text-kota"}`}>
            {need > 0 ? `${images.length} of ${weekly.minPhotos}` : `${images.length} photos · ${weekly.maxPhotos} at most`}
          </span>
        </p>
        {(images.length > 0 || videos.length > 0) && (
          <ul className="grid grid-cols-4 gap-1.5">
            {images.map((image, i) => (
              <li key={`${image.name}-${i}`} className="site-shot">
                {/* A small data URL made in this tab: nothing for the image optimiser to fetch. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.src} alt={`Photo ${i + 1}`} decoding="async" />
                <button
                  type="button"
                  className="site-shot-btn"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setImages((current) => current.filter((_, j) => j !== i))}
                >
                  <span>
                    <Icon name="close" className="size-4" />
                  </span>
                </button>
              </li>
            ))}
            {videos.map((video, i) => (
              <li key={`${video.name}-${i}`} className="site-shot">
                {video.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={video.poster.src} alt={`Video, ${clipLength(video.seconds)}`} decoding="async" />
                ) : (
                  <span className="grid h-full place-items-center text-ink-soft">
                    <Icon name="video" className="size-6" />
                    <span className="sr-only">Video, {clipLength(video.seconds)}</span>
                  </span>
                )}
                <span aria-hidden="true" className="absolute bottom-1 left-1 rounded-full bg-rosewood/80 px-1.5 text-13 tabular-nums text-lime">
                  {clipLength(video.seconds)}
                </span>
                <button
                  type="button"
                  className="site-shot-btn"
                  aria-label={`Remove video ${video.name}`}
                  onClick={() => removeVideo(i)}
                >
                  <span>
                    <Icon name="close" className="size-4" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          {/* On a phone the first opens the camera; the second opens the gallery, several at once. */}
          <span className={`btn btn-glass btn-sm site-file gap-1.5 lg:hidden ${full || preparing ? "opacity-55" : ""}`}>
            <Icon name="camera" className="size-4.5" />
            Camera
            <input type="file" accept="image/*" capture="environment" aria-label="Take a photo" disabled={full || preparing} onChange={pickPhotos} />
          </span>
          <span className={`btn btn-glass btn-sm site-file gap-1.5 max-lg:col-start-2 lg:col-span-1 ${full || preparing ? "opacity-55" : ""}`}>
            <Icon name="image" className="size-4.5" />
            <span className="lg:hidden">Gallery</span>
            <span className="max-lg:hidden">Choose photos</span>
            <input type="file" accept="image/*" multiple aria-label="Choose photos" disabled={full || preparing} onChange={pickPhotos} />
          </span>
          <span
            className={`btn btn-glass btn-sm site-file gap-1.5 max-lg:col-span-2 ${videos.length >= PROGRESS_MAX_VIDEOS || preparing ? "opacity-55" : ""}`}
          >
            <Icon name="video" className="size-4.5" />
            Add video
            <input
              type="file"
              accept="video/*"
              aria-label="Add a video"
              disabled={videos.length >= PROGRESS_MAX_VIDEOS || preparing}
              onChange={pickVideo}
            />
          </span>
        </div>
        <p className="text-13 text-ink-soft" aria-live="polite">
          {preparing ? "Making the photos small…" : videos.length > 0 ? "A video plays here until this page is loaded again." : ""}
        </p>
        {fileProblems.length > 0 && (
          <div className="grid gap-1" role="alert">
            <ul className="grid gap-0.5">
              {fileProblems.map((p, i) => (
                <li key={`${p.name}-${i}`} className="late-text truncate text-13">
                  {p.words} · {p.name}
                </li>
              ))}
            </ul>
            {fileProblems.some((p) => p.noRoom) && <p className="text-13 text-ink">{PROGRESS_NO_ROOM_HELP}</p>}
          </div>
        )}
        {photoProblem && problem && (
          <p className="late-text text-15" role="alert">
            {PROGRESS_PROBLEM_WORDS[problem]}
          </p>
        )}
      </div>

      {fixed === null && (
        <div>
          <label htmlFor={`${ids}-stage`} className="lettering text-ink-soft">
            Stage
          </label>
          <select
            id={`${ids}-stage`}
            value={stage}
            onChange={(event) => {
              setStage(Number(event.target.value));
              setPercent(null);
              setProblem(null);
            }}
            className={`${field} mt-1`}
            aria-invalid={problem === "stage" ? true : undefined}
          >
            {weekly.stages.map((n) => (
              <option key={n} value={n}>
                Stage {n} · {STAGE_LABELS[n] ?? ""}
              </option>
            ))}
          </select>
          {problem === "stage" && (
            <p className="late-text mt-1.5 text-15" role="alert">
              {PROGRESS_PROBLEM_WORDS.stage}
            </p>
          )}
        </div>
      )}

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${ids}-percent`} className="lettering text-ink-soft">
            {/* The stage's own figure, never the whole project's "complete" word (D2). */}
            {complete ? `${stageName(stage)} complete` : `${stageName(stage)} done`}
          </label>
          <output htmlFor={`${ids}-percent`} className="figure text-32 leading-none text-ink">
            {percent}
            <span className="text-17">%</span>
          </output>
        </div>
        <input
          id={`${ids}-percent`}
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          disabled={complete}
          onChange={(event) => {
            setPercent(Number(event.target.value));
            setProblem(null);
          }}
          className={`site-range ${complete ? "opacity-60" : ""}`}
          style={{ "--fill": `${percent}%` } as CSSProperties}
          aria-valuetext={stageFigure(stage, percent)}
        />
      </div>

      <div>
        <label htmlFor={`${ids}-remarks`} className="flex items-baseline justify-between gap-3">
          <span className="lettering text-ink-soft">Remarks</span>
          <span className="text-13 text-ink-soft">The client reads this</span>
        </label>
        <textarea
          id={`${ids}-remarks`}
          rows={3}
          maxLength={PROGRESS_REMARKS_MAX}
          value={remarks}
          onChange={(event) => {
            setRemarks(event.target.value);
            setProblem(null);
          }}
          className={`${field} mt-1 min-h-24 resize-y py-2.5`}
          aria-invalid={problem === "remarks" || problem === "remarks-long" ? true : undefined}
          aria-describedby={problem === "remarks" || problem === "remarks-long" ? `${ids}-remarks-error` : undefined}
        />
        {(problem === "remarks" || problem === "remarks-long") && (
          <p id={`${ids}-remarks-error`} className="late-text mt-1.5 text-15" role="alert">
            {PROGRESS_PROBLEM_WORDS[problem]}
          </p>
        )}
      </div>

      {problem && !photoProblem && problem !== "stage" && problem !== "remarks" && problem !== "remarks-long" && (
        <p className="late-text text-15" role="alert">
          {PROGRESS_PROBLEM_WORDS[problem]}
        </p>
      )}

      {before !== null && lowerAsked === `${stage}:${percent}` && (
        <p className="late-text text-15" role="alert">
          {percent}% is lower than the {before}% posted before. Press Post again if it is right.
        </p>
      )}

      <button type="submit" className="btn btn-primary w-full gap-2" aria-disabled={busy || preparing ? true : undefined}>
        <Icon name="send" />
        {images.length > 0 ? `Post ${images.length} ${images.length === 1 ? "photo" : "photos"} · ${stageFigure(stage, percent)}` : "Post"}
      </button>
    </form>
  );
}
