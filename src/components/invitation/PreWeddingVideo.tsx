"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { VideoSource } from "@/lib/video";
import { holdMusic } from "./MusicPlayer";

/**
 * The pre-wedding film, played once between the envelope and the curtains.
 *
 * It stands in the one place in the visit where a guest is *watching* rather
 * than reading: the envelope has just come apart, the invitation has not been
 * revealed, and there is nothing on screen competing for attention. Anywhere
 * later and it interrupts something; anywhere earlier and it plays to a guest
 * who has not been greeted yet.
 *
 * **It is muted, and that is not a compromise.** Every mobile browser refuses
 * to start a video with sound without a gesture; a player told to autoplay and
 * then refused shows a paused frame with a play triangle in the middle of it,
 * which is the exact opposite of the effect this beat exists for. Muted, it
 * actually plays — and a guest opening an invitation on a bus is not ambushed.
 * The film's own audio is offered on a button, so anyone who wants it can have
 * it with one tap, which is the same tap the browser was asking for anyway.
 *
 * **It is always skippable, and the skip is visible from the first frame.**
 * This is somebody else's four minutes standing between a guest and the thing
 * they followed a link to read.
 *
 * **It hands over the same way everything else here does** — it is mounted and
 * fully opaque behind the envelope's veil before that veil dissolves, so the
 * arrival is a dissolve and never a cut. The one thing that must not happen is
 * the film appearing *as* the envelope leaves.
 */
export function PreWeddingVideo({
  source: given,
  skipLabel,
  gone,
  onDone,
  frame = "portrait",
  sound = false,
}: {
  source: VideoSource;
  skipLabel: string;
  /** "portrait": the size of the invitation, filled · "original": the film's own shape */
  frame?: string;
  /** start with the film's sound on, when the browser allows it */
  sound?: boolean;
  /** Finished: fade out, and be unmounted a moment later. */
  gone: boolean;
  /** Called once, when the film has finished or the guest has said carry on. */
  onDone: () => void;
}) {
  /* the source it opened with: the preloaded copy arriving mid-film must not restart it */
  const [source] = useState(given);
  const video = useRef<HTMLVideoElement>(null);
  const done = useRef(false);
  const [muted, setMuted] = useState(!sound);

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onDone();
  }, [onDone]);

  /*
   * Ask to play, and do not assume the answer.
   *
   * `autoPlay` on the element is not enough on its own: it is honoured only
   * when the element is muted *at the moment the source is attached*, and a
   * browser can still refuse — a data-saver mode, a locked-down enterprise
   * profile — silently, with no error and no event, just a first frame that
   * never becomes a second. The rejection is swallowed rather than acted on:
   * the way out of the film is the same button either way, so there is nothing
   * left for the answer to change.
   */
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (!sound) {
      el.muted = true;
      void el.play().catch(() => undefined);
      return;
    }
    /*
     * Sound on by default (the couple's choice). The guest has tapped to open
     * the invitation, which is what a browser asks for before it plays sound,
     * so this is usually allowed; a browser that still refuses (iPhone Safari
     * may) gets the film muted rather than a stopped frame, and the sound
     * button is there as always.
     */
    el.muted = false;
    el.play().catch(() => {
      if (!video.current) return;
      el.muted = true;
      setMuted(true);
      void el.play().catch(() => undefined);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * An embed cannot tell us when it has ended.
   *
   * It is a cross-origin iframe, and asking it would mean loading YouTube's or
   * Vimeo's own JavaScript into the invitation. So the guest leaves it when
   * they are ready, by the same button a file offers — one exit, worded one
   * way, whatever the source is and whether or not it ever started playing.
   */
  const embed = source.kind === "embed";

  /*
   * One sound at a time: while the film is heard, the background music waits
   * (it fades out, and back in when the film's sound is off or the film is
   * over). An embed's sound cannot be seen from here, so it holds the music
   * for as long as it is on screen. A tap on the music button meanwhile means
   * the guest chose the music: the film mutes.
   */
  const heard = !gone && (embed || !muted);
  /* finished: silent at once, not through its fade-out over the music */
  useEffect(() => {
    if (gone) video.current?.pause();
  }, [gone]);
  useEffect(() => {
    if (!heard) return;
    return holdMusic(() => {
      const el = video.current;
      if (el) el.muted = true;
      setMuted(true);
    });
  }, [heard]);

  return (
    <div
      className={`film ${gone ? "film-gone" : ""}`}
      data-frame={frame === "original" ? "original" : "portrait"}
      aria-label="Pre-wedding film"
      data-music-quiet=""
      role="dialog"
      aria-modal="true"
    >
      <span className="film-air" aria-hidden="true" />

      <div className="film-frame">
        {embed ? (
          <iframe
            className="film-media"
            src={source.src}
            title="Pre-wedding film"
            /*
             * Everything the player needs and nothing else. Without
             * `allow-scripts` and `allow-same-origin` no embed plays at all;
             * `allow-popups` is what lets "watch on YouTube" work for a guest
             * who wants the full thing. Forms, downloads and top-level
             * navigation are not on the list, so the film cannot take the
             * guest off the invitation.
             */
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <video
            ref={video}
            className="film-media"
            src={source.src}
            poster={source.poster || undefined}
            autoPlay={!sound}
            muted={muted}
            playsInline
            preload="auto"
            onEnded={finish}
            /*
             * A film that cannot be fetched must not become a wall. If the
             * source 404s or the codec is unsupported, the sequence carries
             * straight on to the curtains rather than holding a black frame
             * until somebody thinks to press skip.
             */
            onError={finish}
          />
        )}
      </div>

      <div className="film-controls" aria-hidden={gone}>
        {!embed && (
          <button
            type="button"
            className="film-sound"
            onClick={() => {
              const el = video.current;
              if (!el) return;
              el.muted = !el.muted;
              setMuted(el.muted);
              /* Unmuting is a gesture, so this is also the moment a browser
                 that refused to autoplay will finally agree to. */
              void el.play().catch(() => undefined);
            }}
            aria-pressed={!muted}
          >
            {muted ? <SpeakerOff /> : <SpeakerOn />}
            <span>{muted ? "បើកសំឡេង" : "បិទសំឡេង"}</span>
          </button>
        )}

        <button type="button" className="film-skip" onClick={finish}>
          {skipLabel}
        </button>
      </div>
    </div>
  );
}

function SpeakerOff() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5Z" strokeLinejoin="round" />
      <path d="M16.5 9.5 21 14M21 9.5 16.5 14" strokeLinecap="round" />
    </svg>
  );
}

function SpeakerOn() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5Z" strokeLinejoin="round" />
      <path d="M15.8 9.2a4 4 0 0 1 0 5.6M18.4 6.6a7.6 7.6 0 0 1 0 10.8" strokeLinecap="round" />
    </svg>
  );
}
