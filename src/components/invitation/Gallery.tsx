"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GalleryImage } from "@/lib/db/schema";
import { PHOTO_W, photoSrc } from "@/lib/media";
import { useImage } from "@/lib/imageLoader";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { CARD_SCROLL_ID } from "./CardShell";

/** រូបភាពអនុស្សាវរីយ៍ — magazine-style masonry gallery with a swipe lightbox. */
export function Gallery({ images }: { images: GalleryImage[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  /* which photos are landscape, learnt as each arrives (a phone shows two
     portraits side by side, a landscape photo across the row) */
  const [wide, setWide] = useState<Record<string, boolean>>({});
  const onShape = useCallback((id: string, landscape: boolean) => {
    setWide((w) => (w[id] === landscape ? w : { ...w, [id]: landscape }));
  }, []);
  const [mounted, setMounted] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => setMounted(true), []);

  const close = useCallback(() => setOpenIndex(null), []);
  const next = useCallback(
    () => setOpenIndex((i) => (i === null ? null : (i + 1) % images.length)),
    [images.length],
  );
  const prev = useCallback(
    () => setOpenIndex((i) => (i === null ? null : (i - 1 + images.length) % images.length)),
    [images.length],
  );

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") prev();
    };
    document.addEventListener("keydown", onKey);
    // Freeze whichever element is actually scrolling behind the lightbox: the
    // card's region when the frame is fixed, otherwise the page.
    const region = document.getElementById(CARD_SCROLL_ID);
    const scroller =
      region && region.scrollHeight > region.clientHeight ? region : document.body;
    const previous = scroller.style.overflowY;
    scroller.style.overflowY = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      scroller.style.overflowY = previous;
    };
  }, [openIndex, close, next, prev]);

  if (images.length === 0) return null;
  const current = openIndex === null ? null : images[openIndex];

  /*
   * The lightbox is portalled into <body> rather than rendered in place.
   *
   * `position: fixed` escapes an ancestor's overflow, but not its containing
   * block — and the card's scroll region carries a mask, which establishes one.
   * Left in place, a photo opened clipped to the card and picked up the mask's
   * edge fade instead of filling the screen.
   */
  const lightbox = current && (
    <div
      className="tappable fixed inset-0 z-[70] flex animate-fadeIn items-center justify-center bg-brown/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={close}
      onTouchStart={(e) => {
        touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!touchStart.current) return;
        const dx = e.changedTouches[0].clientX - touchStart.current.x;
        const dy = e.changedTouches[0].clientY - touchStart.current.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next : prev)();
        touchStart.current = null;
      }}
    >
      <button
        type="button"
        onClick={close}
        className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-champagne/40 text-2xl text-champagne"
        aria-label="បិទ"
      >
        ×
      </button>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            className="absolute left-2 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-champagne/30 text-2xl text-champagne sm:left-6"
            aria-label="រូបភាពមុន"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            className="absolute right-2 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-champagne/30 text-2xl text-champagne sm:right-6"
            aria-label="រូបភាពបន្ទាប់"
          >
            ›
          </button>
        </>
      )}

      {/* `tappable` here is not decoration: without a pointer cursor iOS never
          dispatches this click, the stop-propagation never runs, and tapping
          the photo itself closes the lightbox. */}
      <figure
        className="tappable flex max-h-[92vh] w-full max-w-[94vw] flex-col items-center px-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <LightboxPhoto key={current.id} image={current} />
        <figcaption className="mt-4 text-sm text-champagne/85 khmer-wrap">
          {current.caption}
          <span className="ml-3 font-latin text-xs text-champagne/50">
            {openIndex! + 1} / {images.length}
          </span>
        </figcaption>
      </figure>
    </div>
  );

  return (
    <section id="gallery" className="section-pad relative">
      {/* a reading measure, not the card's width: on a wide sheet two columns
          made every photograph half a screen tall */}
      <div className="mx-auto max-w-3xl">
        <SectionTitle title="រូបភាពអនុស្សាវរីយ៍" />

        {/* a phone: two columns, a portrait photo in each, a landscape one
            across both (`dense` fills a gap a landscape photo would leave);
            a wider screen: the three-column masonry */}
        <div className="reveal grid grid-cols-2 gap-3 [grid-auto-flow:row_dense] sm:block sm:columns-3 sm:gap-4">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setOpenIndex(index)}
              className={`group block w-full overflow-hidden rounded-2xl bg-cream shadow-card sm:mb-4 sm:break-inside-avoid ${
                wide[image.id] ? "col-span-2" : "col-span-1"
              }`}
              aria-label={image.caption || `រូបភាពទី ${index + 1}`}
            >
              <span className="relative block overflow-hidden rounded-2xl bg-gold-sheen p-[1.5px]">
                <span className="block overflow-hidden rounded-[14px] bg-cream">
                  <Tile image={image} landscape={Boolean(wide[image.id])} onShape={onShape} />
                </span>
                {image.caption && (
                  <span className="gallery-caption khmer-wrap">
                    {image.caption}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      </div>

      {mounted && lightbox ? createPortal(lightbox, document.body) : null}
    </section>
  );
}

/** A gallery tile: its percentage until it has arrived (lib/imageLoader), then the photo. */
function Tile({
  image,
  landscape,
  onShape,
}: {
  image: GalleryImage;
  landscape: boolean;
  onShape: (id: string, landscape: boolean) => void;
}) {
  const { url, progress, done } = useImage(photoSrc(image.mediaId, image.url, PHOTO_W.tile));
  if (!done || !url)
    return (
      <span className="gallery-loading">
        <LoadingRing progress={progress} />
      </span>
    );
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={url}
      alt={image.caption || "អនុស្សាវរីយ៍"}
      decoding="async"
      onLoad={(e) => onShape(image.id, e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 1.05)}
      /* side by side on a phone, the two portraits share one shape so the row
         lines up; a landscape photo and every photo on a wider screen keep their own */
      className={`w-full animate-fadeIn transition-transform duration-[900ms] ease-out group-hover:scale-[1.05] ${
        landscape ? "" : "aspect-[3/4] object-cover sm:aspect-auto"
      }`}
    />
  );
}

/**
 * The opened photo, at full size. Until it has arrived the tile's smaller copy
 * stands in for it (already fetched, so never an empty dark screen), with the
 * full size's percentage over it. Opening a photo moves it to the front of
 * the queue.
 */
function LightboxPhoto({ image }: { image: GalleryImage }) {
  const big = useImage(photoSrc(image.mediaId, image.url, PHOTO_W.wide), true);
  const small = useImage(photoSrc(image.mediaId, image.url, PHOTO_W.tile), true);
  const alt = image.caption || "អនុស្សាវរីយ៍";
  const shown = big.done ? big.url : small.done ? small.url : null;
  return (
    <span className="relative flex min-h-[40vh] w-full items-center justify-center">
      {shown && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={shown}
          alt={alt}
          className={`max-h-[84vh] w-auto max-w-full animate-scaleIn rounded-xl object-contain shadow-2xl transition-[filter] duration-500 ${
            big.done ? "" : "blur-[2px] brightness-75"
          }`}
        />
      )}
      {!big.done && (
        <span className="absolute inset-0 flex items-center justify-center">
          <LoadingRing progress={big.progress} light />
        </span>
      )}
    </span>
  );
}

/** A thin gold ring filling up, with the percentage in the middle. */
export function LoadingRing({ progress, light = false }: { progress: number; light?: boolean }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <span
      className={`loading-ring ${light ? "loading-ring-light" : ""}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label="កំពុងផ្ទុក"
    >
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r={r} className="loading-ring-track" />
        <circle
          cx="24"
          cy="24"
          r={r}
          className="loading-ring-fill"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </svg>
      <span className="loading-ring-pct">{pct}%</span>
    </span>
  );
}
