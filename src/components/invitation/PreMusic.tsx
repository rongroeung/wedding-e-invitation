"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useOpeningReadyState } from "./openingReady";

/**
 * The opening sound: plays on the first page, before the guest opens the
 * invitation, and fades away as they do (then the background music takes
 * over, as before).
 *
 * Browsers only let sound start from a guest's gesture. So it tries to start
 * at once (allowed on a site the browser already trusts), and if that is
 * refused it starts on the guest's first touch, click or key anywhere on the
 * page — including a tap on the open button while the invitation is still
 * loading. A tap that actually opens the invitation does not start it, so
 * the guest never hears a blip of it cut short.
 *
 * No page can play sound on arrival on a first visit: every browser refuses
 * until the guest has tapped once (tested: NotAllowedError on phone and
 * desktop alike). So a small sound button sits in the corner of the first
 * page. While the browser is refusing it asks for the tap (“ចុចដើម្បីបើកសំឡេង”);
 * once the sound plays it is a quiet speaker the guest can mute.
 */
export function PreMusic({ src, loop, playing }: { src: string; loop: boolean; playing: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const { ready } = useOpeningReadyState();
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  /* "waiting": the browser has not allowed it yet · "on" · "off": the guest muted it */
  const [sound, setSound] = useState<"waiting" | "on" | "off">("waiting");
  const offRef = useRef(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!src) return;
    const a = new Audio(src);
    a.loop = loop;
    a.preload = "auto";
    a.setAttribute("playsinline", "");
    audio.current = a;
    const onPlay = () => setSound("on");
    const onPause = () => setSound(offRef.current ? "off" : "waiting");
    a.addEventListener("playing", onPlay);
    a.addEventListener("pause", onPause);
    const tryPlay = () => {
      if (!playingRef.current || !a.paused || offRef.current) return;
      a.play().catch(() => {
        /* not yet allowed: the next gesture starts it */
      });
    };
    tryPlay();

    const onGesture = (e: Event) => {
      if (!playingRef.current) return;
      const t = e.target as Element | null;
      // this tap opens the invitation: let the opening's own music take over
      if (readyRef.current && t && typeof t.closest === "function" && t.closest("[data-open-control]")) return;
      // the sound button handles its own tap
      if (t && typeof t.closest === "function" && t.closest("[data-premusic-toggle]")) return;
      tryPlay();
    };
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    const types = ["pointerdown", "touchend", "keydown"];
    types.forEach((type) => document.addEventListener(type, onGesture, opts));

    // a phone put away: be quiet, and carry on when the guest comes back
    const onVisibility = () => {
      if (document.hidden) a.pause();
      else if (playingRef.current && !a.ended) tryPlay();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      types.forEach((type) => document.removeEventListener(type, onGesture, opts));
      document.removeEventListener("visibilitychange", onVisibility);
      a.removeEventListener("playing", onPlay);
      a.removeEventListener("pause", onPause);
      a.pause();
      a.removeAttribute("src");
      a.load();
      audio.current = null;
    };
  }, [src, loop]);

  /* the guest opened: fade out over ~0.7 s, then stop */
  useEffect(() => {
    const a = audio.current;
    if (playing || !a || a.paused) return;
    const from = a.volume;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      // a frame's timestamp can be a little before t0: keep k within 0–1
      const k = Math.min(1, Math.max(0, (now - t0) / 700));
      a.volume = Math.min(1, Math.max(0, from * (1 - k)));
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        a.pause();
        a.volume = from;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  if (!src || !mounted || !playing) return null;
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      offRef.current = false;
      a.play().catch(() => setSound("waiting"));
    } else {
      offRef.current = true;
      a.pause();
    }
  };
  return createPortal(
    <button
      type="button"
      data-premusic-toggle=""
      onClick={toggle}
      className={`premusic-toggle ${sound === "waiting" ? "premusic-toggle-ask" : ""}`}
      aria-label={sound === "on" ? "បិទសំឡេង" : "បើកសំឡេង"}
      aria-pressed={sound === "on"}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5Z" strokeLinejoin="round" />
        {sound === "on" ? (
          <path d="M16 9c1.4 1.6 1.4 4.4 0 6m2.7-8.6c2.6 2.8 2.6 8.4 0 11.2" strokeLinecap="round" />
        ) : (
          <path d="m16 9.5 4.5 5m0-5-4.5 5" strokeLinecap="round" />
        )}
      </svg>
      {sound === "waiting" && <span className="premusic-toggle-label">ចុចដើម្បីបើកសំឡេង</span>}
    </button>,
    document.body,
  );
}
