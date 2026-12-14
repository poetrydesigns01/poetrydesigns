/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState } from "react";
import { Chip, ChipGroup } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import { POST_IDS, type PersonId } from "@/lib/firm-data";
import { listWords } from "@/lib/format";
import { POST_MANY, POST_ROLE, POST_TITLES, postHoldersOf, type Post } from "@/lib/posts";
import { useIsAdmin } from "./get-ready";
import { Icon, Panel, ROW_ACTION } from "./glass-kit";

// People > Posts (S3): who holds each of the firm's six posts. Every screen, email, letter and
// empty card that names the Business Head, the Head Architect, the Project Manager, the
// procurement lead, the accountant or the admin reads it from here. One picker a post: the
// people of the post's role, one of them (the Project Manager's post may have several). A
// change waits five seconds and goes in the record.

/** What a post means, in a few words, under its title. */
const POST_HINTS: Record<Post, string> = {
  businessHead: "Approves rates below the sheet and revised pricing",
  headArchitect: "Hands out drawings and checks them",
  projectManager: "Runs the sites and opens each stage",
  procurementLead: "Orders materials and raises POs",
  accountant: "Records payments and raises letters",
  admin: "Sets up the firm and its people",
};

export function PostsPanel() {
  const [open, setOpen] = useState<Post | null>(null);
  return (
    <Panel title="Posts" strong>
      <p className="px-1 pb-3 text-15 text-ink-soft">The portal names these people wherever the post is meant.</p>
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {POST_IDS.map((post) => (
          <PostTile key={post} post={post} open={open === post} onOpen={(on) => setOpen(on ? post : null)} />
        ))}
      </ul>
    </Panel>
  );
}

function PostTile({ post, open, onOpen }: { post: Post; open: boolean; onOpen: (open: boolean) => void }) {
  const firm = useFirm();
  const admin = useIsAdmin();
  const holders = postHoldersOf(firm, post);
  const editorId = useId();
  return (
    <li className={`glass-row grid content-start gap-2 px-3 py-3 ${open ? "md:col-span-2 xl:col-span-3" : ""}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
        <div className="grid min-w-0 gap-0.5">
          <h3 className="lettering text-ink-soft">{POST_TITLES[post]}</h3>
          {holders.length > 0 ? (
            <p className="text-17 font-semibold text-ink">{listWords(holders.map((h) => h.name))}</p>
          ) : (
            <p className="flex items-center gap-1.5 text-17 font-semibold text-brick">
              <Icon name="alert" />
              Nobody holds it
            </p>
          )}
          <p className="text-13 text-ink-soft">{POST_HINTS[post]}</p>
        </div>
        {admin && (
          <button
            type="button"
            className={ROW_ACTION}
            aria-expanded={open}
            aria-controls={open ? editorId : undefined}
            aria-label={open ? `Close ${POST_TITLES[post]}` : `Change ${POST_TITLES[post]}`}
            onClick={() => onOpen(!open)}
          >
            <Icon name="pencil" />
            {open ? "Close" : "Change"}
          </button>
        )}
      </div>
      {open && <PostPicker id={editorId} post={post} start={holders.map((h) => h.personId)} onDone={() => onOpen(false)} />}
    </li>
  );
}

function PostPicker({ id, post, start, onDone }: { id: string; post: Post; start: PersonId[]; onDone: () => void }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const save = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState<PersonId[]>(start);
  const [error, setError] = useState("");
  const many = POST_MANY[post];
  const title = POST_TITLES[post];
  const eligible = firm.people.filter((p) => p.active && p.role === POST_ROLE[post]);

  const pick = (person: PersonId) => {
    setError("");
    setChosen((list) => (many ? (list.includes(person) ? list.filter((x) => x !== person) : [...list, person]) : [person]));
  };

  const submit = () => {
    if (pause.pending) return;
    if (chosen.length === 0) {
      setError(`Choose who holds the ${title} post.`);
      return;
    }
    if (chosen.length === start.length && chosen.every((x, i) => x === start[i])) {
      setError("Nothing has changed yet.");
      return;
    }
    const names = listWords(chosen.map((x) => firm.person(x)?.name ?? x));
    pause.start({
      what: `${title}: ${names}`,
      origin: save.current,
      commit: () => {
        if (demo.setPost(post, chosen)) onDone();
        else setError(`Could not save. Only the admin can change posts, and the ${title} must be active.`);
      },
    });
  };

  return (
    <div id={id} className="glass-inner grid gap-4 p-4">
      {eligible.length === 0 ? (
        <p className="text-15 text-ink-soft">Nobody active has the role this post needs yet. Add them with Add person first.</p>
      ) : (
        <ChipGroup label={many ? `${title}s (one or more)` : `Who is the ${title}`}>
          {eligible.map((p) => (
            <Chip key={p.id} pressed={chosen.includes(p.id)} onClick={() => pick(p.id)} detail={p.title}>
              {p.name}
            </Chip>
          ))}
        </ChipGroup>
      )}
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          ref={save}
          type="button"
          className="btn btn-primary min-h-12 px-5"
          onClick={submit}
          aria-disabled={pause.pending || eligible.length === 0 ? true : undefined}
        >
          Save {title}
        </button>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}
