"use client";

import { useSyncExternalStore } from "react";

/**
 * Pictures fetched ahead, with how far each one has got.
 *
 * The gallery and the gift QR are not on the first screen, so they are not
 * fetched with it; they are fetched as soon as the guest opens the letter
 * (`preloadImages`), a few at a time, before the guest has scrolled to them.
 * Each picture is downloaded once, read as it arrives so its percentage can
 * be shown (`useImage`), and kept as a local `blob:` address, so the grid and
 * the lightbox show it at once and never fetch it again.
 *
 * A picture that cannot be fetched this way (another site that does not allow
 * it) is handed back as its own address: the <img> then loads it as usual,
 * without a percentage.
 */

export type ImageState = {
  /** what to put in <img src>: the local copy when it is in, or null while loading */
  url: string | null;
  /** 0–1 */
  progress: number;
  done: boolean;
};

type Entry = ImageState & { started: boolean; listeners: Set<() => void> };

const entries = new Map<string, Entry>();
const queue: string[] = [];
const SIDE_BY_SIDE = 3;
let running = 0;

function entry(src: string): Entry {
  let e = entries.get(src);
  if (!e) {
    e = { url: null, progress: 0, done: false, started: false, listeners: new Set() };
    entries.set(src, e);
  }
  return e;
}

function update(src: string, next: Partial<ImageState>) {
  const e = entry(src);
  Object.assign(e, next);
  // a new snapshot object, so useSyncExternalStore sees the change
  snapshots.set(src, { url: e.url, progress: e.progress, done: e.done });
  e.listeners.forEach((l) => l());
}

async function fetchOne(src: string) {
  try {
    const r = await fetch(src);
    if (!r.ok) throw new Error(String(r.status));
    const total = Number(r.headers.get("content-length")) || 0;
    const type = r.headers.get("content-type") || "image/webp";
    let blob: Blob;
    if (r.body) {
      const reader = r.body.getReader();
      const parts: BlobPart[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        // without a length, creep towards the end rather than stand still
        const p = total ? got / total : 1 - 1 / (1 + got / 250000);
        update(src, { progress: Math.min(0.99, p) });
      }
      blob = new Blob(parts, { type });
    } else {
      blob = await r.blob();
    }
    update(src, { url: URL.createObjectURL(blob), progress: 1, done: true });
  } catch {
    // let the <img> load it the ordinary way
    update(src, { url: src, progress: 1, done: true });
  }
}

function pump() {
  while (running < SIDE_BY_SIDE && queue.length) {
    const src = queue.shift()!;
    running += 1;
    void fetchOne(src).finally(() => {
      running -= 1;
      pump();
    });
  }
}

/** Starts fetching `src` (once). `now`: ahead of the queue, e.g. a photo just opened. */
export function loadImage(src: string, now = false) {
  if (!src || typeof window === "undefined") return;
  if (src.startsWith("data:") || src.startsWith("blob:")) {
    if (!entry(src).done) update(src, { url: src, progress: 1, done: true });
    return;
  }
  const e = entry(src);
  if (e.started) {
    // already waiting in the queue: move it to the front
    const i = queue.indexOf(src);
    if (now && i > 0) {
      queue.splice(i, 1);
      queue.unshift(src);
    }
    return;
  }
  e.started = true;
  if (now) queue.unshift(src);
  else queue.push(src);
  pump();
}

/** Fetches each picture in turn (a few side by side), in the order given. */
export function preloadImages(srcs: string[]) {
  [...new Set(srcs.filter(Boolean))].forEach((src) => loadImage(src));
}

const snapshots = new Map<string, ImageState>();
const EMPTY: ImageState = { url: null, progress: 0, done: false };

/**
 * How far `src` has got. Only watches: fetching is started by
 * `preloadImages` (or with `start`), so a picture that is not needed yet does
 * not compete with the first screen.
 */
export function useImage(src: string, start = false): ImageState {
  const state = useSyncExternalStore(
    (cb) => {
      if (!src) return () => undefined;
      const e = entry(src);
      e.listeners.add(cb);
      if (start) loadImage(src, true);
      return () => {
        e.listeners.delete(cb);
      };
    },
    () => (src ? snapshots.get(src) ?? EMPTY : EMPTY),
    () => EMPTY,
  );
  return state;
}
