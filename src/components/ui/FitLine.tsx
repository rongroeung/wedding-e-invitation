"use client";

import { useEffect, useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Lines that must stay on one line — a guest's name, a date, the parents'
 * names — set a little smaller on a narrow phone instead of breaking.
 *
 * `FitGroup` measures every `Fit` inside it and gives them all ONE scale, the
 * one the tightest needs, so lines that belong together (the four parents'
 * names, say) keep the same size. Nothing grows past its designed size, and a
 * line is never squeezed below `min` of it: past that it wraps after all,
 * which beats unreadable type.
 *
 * Groups may nest: a line inside an inner group is that group's business
 * only. (The cover is zoomed as one to fit the screen, but a long guest name
 * shrinks on its own, in its own group, and does not make the whole cover —
 * crest, names, date — smaller with it.)
 */
export function FitGroup({
  as: Tag = "div",
  className,
  min = 0.6,
  zoom = false,
  fitHeight = 0,
  grow = 1,
  children,
}: {
  as?: ElementType;
  className?: string;
  min?: number;
  /**
   * Scale everything in the group — every line, gap and margin — by the one
   * factor, not just the `Fit` lines (CSS `zoom`). For a block of text whose
   * lines must keep their proportions to each other, like the letter: shrink
   * only the long lines and they end up smaller than the short ones.
   */
  zoom?: boolean;
  /**
   * With `zoom`: also keep the whole block within this share (0–1) of its
   * parent's height, so a block sized against a tall box (the cover on a
   * frameless desktop card) never runs off the top and bottom of it, and
   * keeps a margin above and below. 0 = width only.
   */
  fitHeight?: number;
  /**
   * With `fitHeight`: the most the block may grow (CSS zoom above 1) when its
   * box has room to spare — the cover in a short framed card, whose parts are
   * sized against that short box and would otherwise stand small in the middle
   * of empty paper. Never past what its one-line rows have room for. 1 = never grow.
   */
  grow?: number;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);

  useIso(() => {
    const el = box.current;
    if (!el) return;
    let frame = 0;
    const fit = () => {
      // this group's own lines, not those of a group nested inside it
      const cells = Array.from(el.querySelectorAll<HTMLElement>("[data-fit]")).filter(
        (c) => c.parentElement?.closest(".fit-group") === el,
      );
      if (!cells.length && !(zoom && fitHeight > 0)) return;
      // measure on one line and at full size, whatever the last pass decided
      el.removeAttribute("data-fit-wrap");
      if (zoom) {
        el.style.removeProperty("zoom");
        el.style.removeProperty("--fit-zoom");
      }
      const current = zoom ? 1 : parseFloat(el.style.getPropertyValue("--fit")) || 1;
      let scale = 1;
      let roomW = Infinity; // how much the one-line rows could grow
      for (const cell of cells) {
        const inner = cell.firstElementChild as HTMLElement | null;
        if (!inner) continue;
        // layout widths, like `room`: unaffected by a zoom on an outer group
        const natural = inner.offsetWidth / current;
        const room = cell.clientWidth;
        if (natural > 0 && room > 0) {
          scale = Math.min(scale, room / natural);
          roomW = Math.min(roomW, room / natural);
        }
      }
      const wraps = scale < min;
      let fit = scale >= 1 ? 1 : Math.max(min, scale * 0.995);
      const parent = el.parentElement;
      if (zoom && fitHeight > 0 && parent) {
        const cs = getComputedStyle(parent);
        const room = (parent.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) * fitHeight;
        const natural = el.getBoundingClientRect().height;
        if (room > 0 && natural > room) fit = Math.min(fit, Math.max(0.4, (room / natural) * 0.995));
        else if (room > 0 && natural > 0 && grow > 1 && fit >= 1) {
          // room to spare: grow, as far as the height, the rows and `grow` allow
          fit = Math.max(1, Math.min(grow, room / natural, roomW) * 0.995);
        }
      }
      // a hair under the exact fit, so rounding never tips a line over
      const fitted = fit === 1 ? "1" : fit.toFixed(3);
      if (zoom) {
        // the whole block at one scale; the lines themselves stay at full size
        if (Number(fitted) !== 1) {
          el.style.setProperty("zoom", fitted);
          // for a block whose width is set in container units, which a zoom
          // would shrink along with the text (see .cv in globals.css)
          el.style.setProperty("--fit-zoom", fitted);
        }
        el.setAttribute("data-fit-zoom", fitted);
      } else {
        el.style.setProperty("--fit", fitted);
      }
      el.toggleAttribute("data-fit-wrap", wraps);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    // only a change of width can change the fit (the zoom itself changes the
    // height, and must not set off another round)
    /*
     * A zoomed group watches the width it is drawn at (its own zoom changes its
     * layout width, and must not set off another round). Any other group
     * watches its layout width: inside a zoomed group (the guest's name in the
     * cover) that changes when the outer zoom does, though the width on screen
     * may not, and the line must be fitted again — or it overflows.
     */
    const measureW = () => (zoom ? el.getBoundingClientRect().width : el.clientWidth);
    let width = measureW();
    const ro = new ResizeObserver(() => {
      const w = measureW();
      if (Math.abs(w - width) < 0.5) return;
      width = w;
      schedule();
    });
    ro.observe(el);
    // the room it must fit: a change of the parent's height matters too
    let roomH = el.parentElement?.clientHeight ?? 0;
    const roParent = new ResizeObserver(() => {
      const h = el.parentElement?.clientHeight ?? 0;
      if (Math.abs(h - roomH) < 0.5) return;
      roomH = h;
      schedule();
    });
    if (fitHeight > 0 && el.parentElement) roParent.observe(el.parentElement);
    document.fonts?.ready.then(schedule).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      roParent.disconnect();
    };
  }, [min, zoom, fitHeight, grow]);

  return (
    <Tag ref={box} className={`fit-group ${className ?? ""}`}>
      {children}
    </Tag>
  );
}

/** One line in a `FitGroup`. */
export function Fit({
  as: Tag = "p",
  className,
  children,
}: {
  as?: ElementType;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag data-fit="" className={`fit-cell ${className ?? ""}`}>
      <span className="fit-inner">{children}</span>
    </Tag>
  );
}
