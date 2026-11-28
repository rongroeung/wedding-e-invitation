"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Guest } from "@/lib/db/schema";
import type { InvitationData } from "@/lib/queries";
import { PHOTO_W, mediaSrc, photoSrc } from "@/lib/media";
import { Blessing } from "./Blessing";
import { envelopeConfig } from "@/lib/envelope";
import { frameConfig } from "@/lib/frame";
import { CARD_SCROLL_ID, CardShell } from "./CardShell";
import { ControlsRail, EventDetailsRail } from "./Rails";
import { Contact } from "./Contact";
import { Couple } from "./Couple";
import { Cover } from "./Cover";
import { DateSection } from "./DateSection";
import { DressColors } from "./DressColors";
import { ImagePreload, afterOpenImages, invitationImages } from "./ImagePreload";
import { preloadImages } from "@/lib/imageLoader";
import { OpeningReadyProvider, useOpeningReady } from "./openingReady";
import { PreMusic } from "./PreMusic";
import { LivePaper } from "./LivePaper";
import { SystemOwner } from "./SystemOwner";
import { FitGroup } from "@/components/ui/FitLine";
import { SceneOpening } from "./envelope/SceneOpening";
import { sceneOf, themeKeyOf, type InvitationThemeKey } from "@/lib/invitationTheme";
import { InvitationOpening } from "./envelope/InvitationOpening";
import { Gallery } from "./Gallery";
import { Gift } from "./Gift";
import { InvitationMessage } from "./InvitationMessage";
import { LoveStory } from "./LoveStory";
import { MusicPlayer } from "./MusicPlayer";
import { PreWeddingVideo } from "./PreWeddingVideo";
import { useFilmPreload } from "./useFilmPreload";
import { Program } from "./Program";
import { Rsvp, type RsvpReply } from "./Rsvp";
import { ShareBar } from "./ShareBar";
import { cardBackdrop, curtainSkin } from "@/lib/artwork";
import { appearanceDefaults } from "@/lib/appearance";
import { AppearancePanel } from "./appearance/AppearancePanel";
import { CardFx } from "./appearance/CardFx";

import { CURTAIN_OPEN_MS } from "./Drape";
import { VelvetCurtains } from "./VelvetCurtains";
import { WeddingStage } from "./WeddingStage";
import { Venue } from "./Venue";
import { useRichDevice } from "./envelope/usePointerTilt";
import { videoSource } from "@/lib/video";

/**
 * Orchestrates the whole guest-facing experience: the envelope cover, the
 * scroll-reveal animations, view tracking and the ordered sections.
 */
export function InvitationPage({
  data,
  guest,
  rsvpStatus: initialRsvpStatus = "pending",
  rsvpReply = null,
  skipEnvelope = false,
}: {
  data: InvitationData;
  guest: Guest | null;
  rsvpStatus?: "attending" | "declined" | "pending";
  /** The guest's stored reply, so a returning guest is thanked, not re-asked. */
  rsvpReply?: RsvpReply | null;
  /**
   * `?envelope=skip`: go straight to the invitation.
   *
   * Read on the server, so it works with no JavaScript at all — which is the
   * point of it. It is what the skip link falls back to, and it means no guest
   * can ever be trapped behind the envelope by a script that did not run.
   */
  skipEnvelope?: boolean;
}) {
  const { wedding, events, story, gallery } = data;
  const [opened, setOpened] = useState(false);
  /*
   * The envelope has been opened and has left the screen.
   *
   * It is deliberately *not* the same thing as the invitation being opened.
   * The envelope hands the guest the card; it does not read the card for them.
   * What the envelope's own card morphs onto is the home page — the same
   * monogram, the same names, the same gold frame — so the guest arrives on a
   * cover that is whole and still closed, and opens it themselves.
   */
  const [envelopeDone, setEnvelopeDone] = useState(skipEnvelope);
  /*
   * The velvet is across the invitation until this is true.
   *
   * It is a separate state from `envelopeDone` and not derived from it, because
   * the two have to be a beat apart. The envelope's veil takes a moment to
   * dissolve, and curtains that start moving in the middle of that dissolve
   * read as two things happening at once rather than as one shot carrying on.
   */
  const [curtainsOpen, setCurtainsOpen] = useState(skipEnvelope);
  const [curtainsStruck, setCurtainsStruck] = useState(skipEnvelope);
  const [curtainsGone, setCurtainsGone] = useState(skipEnvelope);
  /*
   * The envelope's veil has actually left the screen.
   *
   * Distinct from `envelopeDone`, which fires a step early so the music can be
   * running by the time the veil clears. Hanging the curtains off that earlier
   * cue opened them *behind* the veil: by the time the guest could see the
   * stage the velvet was already a quarter drawn, so the one movement the whole
   * second half of the sequence is built around happened off screen.
   */
  /*
   * Every one of these starts *finished* when the envelope was skipped
   * server-side, and that is not a shortcut — it is the only correct state.
   *
   * `?envelope=skip` and `?envelope=open` mean the overlay is never rendered at
   * all, so nothing is ever going to call `onOpen` or `onFinished`. Left at
   * `false`, the curtains hung closed across the invitation and waited forever
   * for a cue from a component that does not exist on this page: a guest who
   * used either escape landed on a wall of velvet with the invitation sealed
   * behind it. The escape hatch had its own trap door.
   *
   * Starting them at `skipEnvelope` makes the skipped page identical to a page
   * where the envelope has already played and left — which is exactly what the
   * guest asked for — and it needs no JavaScript to get there, since the
   * curtains are simply not rendered.
   */
  const [veilGone, setVeilGone] = useState(skipEnvelope);
  /*
   * The pre-wedding film has finished, or the guest has carried on past it.
   *
   * When there is no film this starts true, so nothing anywhere below has to
   * ask whether one was configured — the curtains simply wait on a condition
   * that is already met. A beat that costs nothing when it is switched off is
   * the only kind worth adding to a sequence this tightly timed.
   */
  const film = videoSource(wedding);
  /* fetched ahead while the guest is on the opening page (useFilmPreload) */
  const filmPreload = useFilmPreload(film);
  const filmSource = filmPreload.source;
  const [filmDone, setFilmDone] = useState(!film);
  /* Fade the film out on its own beat, then unmount it, exactly as the
     curtains are struck: something that has finished should be seen leaving. */
  const [filmGone, setFilmGone] = useState(!film);
  const [rsvpStatus, setRsvpStatus] = useState(initialRsvpStatus);
  const giftQr = mediaSrc(wedding.giftQrMediaId, wedding.giftQrUrl);
  const frame = frameConfig(wedding);
  const envelope = envelopeConfig(wedding);
  const envelopeShown = envelope.enabled && !skipEnvelope;
  /* the opening page lets the guest in once what is seen right after it —
     the first-screen pictures and the pre-wedding film — has arrived
     (openingReady). The rest (portraits, gallery, map) keeps loading behind,
     long before the guest scrolls down to it. */
  const images = invitationImages(data, envelopeShown, film?.poster ?? "");
  const openingReady = useOpeningReady(
    images.first,
    filmPreload,
    film?.kind === "file",
    envelopeShown,
  );
  /* the opening sound, on the first page until the guest opens (PreMusic) */
  const preMusicSrc = wedding.preMusicEnabled ? mediaSrc(wedding.preMusicMediaId, wedding.preMusicUrl) : "";
  /*
   * The opening page under the invitation's theme: the envelope (Theme 1), the
   * couple's photograph (Theme 2, and only once one is uploaded — until then
   * the envelope stands in) or the garden (Theme 3).
   */
  const theme = themeKeyOf(wedding.invitationTheme);
  /* a film theme's spec: its living paper (LivePaper) */
  const sceneSpec = sceneOf(theme);
  const openingPhoto = photoSrc(wedding.openingPhotoId, wedding.openingPhotoUrl, PHOTO_W.full);
  const scene: "photo" | InvitationThemeKey | null = sceneOf(theme)
    ? theme
    : theme === "photo" && openingPhoto
      ? "photo"
      : null;
  /*
   * Whether the velvet has been hung yet.
   *
   * It used to be in the page from the very first paint, and the note that put
   * it there is still right: a curtain faded in on a cue from the envelope was
   * a race between a CSS transition and a React render, and on a desktop the
   * render lost. But "not animated in" and "rasterised before anything else"
   * are two different claims, and only the first was ever needed.
   *
   * The cost of the second was paid on phones. A pair of these panels carries
   * five `feTurbulence` filters between them, and a phone was made to raster
   * all of it *behind an opaque veil, where none of it could be seen*, in the
   * same seconds the guest was looking at the envelope and deciding to tap.
   * Measured on a throttled device, the first eight seconds after load were
   * five seconds of blocked main thread — and a blocked main thread answers
   * nothing, which is why the button, the link and the skip control were all
   * reported dead at once.
   *
   * So it is hung when the page has nothing better to do, or the moment the
   * guest starts the opening, whichever comes first. Either way it is standing,
   * finished and static, well before the veil begins to dissolve — which is all
   * the original note asked for.
   */
  const [velvetHung, setVelvetHung] = useState(!envelopeShown);
  /* the guest has opened (the opening sound stops here; velvetHung is no
     signal for this, as the curtains are also hung in idle time) */
  const [openStarted, setOpenStarted] = useState(false);
  const opening = useCallback(() => {
    setVelvetHung(true);
    setOpenStarted(true);
  }, []);

  const contentRef = useRef<HTMLDivElement>(null);
  const tracked = useRef(false);
  const workspaceSlug = wedding.slug;
  const open = useCallback(() => setOpened(true), []);
  /* the letter is open: fetch the gallery and the gift QR before the guest scrolls to them */
  useEffect(() => {
    if (opened) preloadImages(afterOpenImages(data));
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps
  const envelopeOver = useCallback(() => setEnvelopeDone(true), []);
  const veilCleared = useCallback(() => {
    setEnvelopeDone(true);
    setVeilGone(true);
  }, []);
  const rich = useRichDevice();

  /*
   * Raise the curtain. With an envelope it goes up once the envelope has left;
   * with no envelope there is nothing to wait for, so it goes up on arrival —
   * but still a beat late, so a guest who lands on the page sees it open rather
   * than finding it already open, which is the whole point of a curtain.
   */
  /*
   * Fade once the parting has finished, and unmount once the fade has. Both
   * numbers are read off what they follow — the curtain's own parting
   * (`CURTAIN_OPEN_MS`, which includes the settle), then the 800ms fade in
   * `.curtains-struck` — so a change to either has to be matched here. They are deliberately not `transitionend`
   * listeners: the panels are two elements with several animatable properties
   * between them, and a tab backgrounded mid-transition may never fire one.
   */
  useEffect(() => {
    if (!curtainsOpen) return;
    const strike = setTimeout(() => setCurtainsStruck(true), CURTAIN_OPEN_MS + 100);
    const clear = setTimeout(() => setCurtainsGone(true), CURTAIN_OPEN_MS + 1000);
    return () => {
      clearTimeout(strike);
      clearTimeout(clear);
    };
  }, [curtainsOpen]);

  useEffect(() => {
    if (envelopeShown && !veilGone) return;
    /*
     * And not while the film is still running. With no film this is true from
     * the first render and the timing is exactly what it was.
     */
    if (!filmDone) return;
    /*
     * No pause with an envelope. The velvet has been hanging there closed since
     * well before the veil dissolved, so the moment the veil is gone the next
     * thing owed to the guest is the curtain moving — a beat of stillness there
     * reads as the sequence having finished and then started again.
     *
     * A film changes that one number and nothing else: the guest has just
     * watched something end, so the curtain wants a breath before it moves
     * rather than treading on the last frame.
     */
    const timer = setTimeout(
      () => setCurtainsOpen(true),
      /*
       * 700ms after the film says it is done, which is most of the way through
       * its own 900ms fade. The curtain's first movement happens behind what is
       * left of it — an overlap, like every other hand-over here — but by the
       * time the parting is wide enough to read, the film has gone. Waiting for
       * the fade to finish leaves a beat of stillness that reads as the
       * sequence having ended and then started again; not waiting at all shows
       * the guest a curtain already half open when the film clears.
       */
      !envelopeShown ? 900 : film ? 700 : 60,
    );
    return () => clearTimeout(timer);
  }, [envelopeShown, veilGone, filmDone, film]);

  /*
   * The film's exit: fade, then unmount.
   *
   * Two steps rather than one, and the numbers are read off `.film`'s own
   * transition. Unmounting it the moment it is done would cut to the velvet;
   * leaving it mounted and transparent would leave a `fixed inset-0` element
   * over the whole invitation for the rest of the visit, which is a page that
   * cannot be tapped.
   */
  useEffect(() => {
    if (!filmDone || filmGone) return;
    const timer = setTimeout(() => setFilmGone(true), 950);
    return () => clearTimeout(timer);
  }, [filmDone, filmGone]);

  /* Hold the page still behind the cover when the page is what scrolls. */
  useEffect(() => {
    if (frame.sticky) return;
    document.body.style.overflow = opened ? "" : "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [opened, frame.sticky]);

  /* Record the view once per page load. */
  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    const controller = new AbortController();
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: window.location.pathname, guestCode: guest?.code ?? "", workspace: workspaceSlug }),
      signal: controller.signal,
      keepalive: true,
    }).catch(() => undefined);
    return () => controller.abort();
  }, [guest?.code, workspaceSlug]);

  /* Scroll-reveal animations. */
  useEffect(() => {
    if (!opened) return;
    const elements = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    // The card scrolls inside its frame, so that element is the observer's
    // root — against the viewport nothing below the fold would ever intersect.
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry, index) => {
          if (!entry.isIntersecting) return;
          const element = entry.target as HTMLElement;
          element.style.transitionDelay = `${Math.min(index * 90, 270)}ms`;
          element.classList.add("is-visible");
          observer.unobserve(element);
        });
      },
      {
        // With a fixed frame the card's own region scrolls, so that is the
        // root; otherwise the page scrolls and the viewport is.
        root: frame.sticky ? document.getElementById(CARD_SCROLL_ID) : null,
        rootMargin: "0px 0px -8% 0px",
        threshold: 0.08,
      },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [opened, frame.sticky]);

  const musicSrc = wedding.musicEnabled
    ? mediaSrc(wedding.musicMediaId, wedding.musicUrl)
    : "";

  /*
   * Music never starts before a gesture, and the gesture is the guest opening
   * the envelope. If the couple would rather it stayed quiet after that, the
   * existing player is still there for the guest to start themselves — there
   * is only ever one player.
   */
  /*
   * With an envelope, the gesture is opening it — and whether that should also
   * start the music is the couple's setting, not ours. Without one, the gesture
   * is the guest opening the cover.
   */
  /*
   * Hang the velvet on the first idle moment. `requestIdleCallback` is the
   * right question — "is this device finished with what it was doing?" — and
   * Safari has never implemented it, so the timeout is not a fallback for old
   * browsers but the actual path on the platform this was fixed for. Either
   * way it is a beat after the envelope has painted, not during.
   */
  useEffect(() => {
    if (velvetHung) return;
    type Idle = Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const w = window as Idle;
    const hang = () => setVelvetHung(true);
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(hang, { timeout: 1600 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(hang, 900);
    return () => clearTimeout(id);
  }, [velvetHung]);

  const musicStart = envelopeShown ? envelopeDone && envelope.music : opened;

  const musicButton = musicSrc ? (
    <MusicPlayer src={musicSrc} title={wedding.musicTitle} autoStart={musicStart} inline />
  ) : null;

  const appearance = appearanceDefaults(wedding);

  const card = (
    <CardShell
      frame={frame}
      atmosphere={<CardFx defaults={appearance} rich={rich} />}
      livePaper={
        sceneSpec && wedding.livePaperEnabled ? (
          <LivePaper still={sceneSpec.paper?.poster ?? sceneSpec.still} film={sceneSpec.paper?.film} />
        ) : null
      }
      scrollable={opened}
      cover={
        <Cover
          wedding={wedding}
          guest={guest}
          opened={opened}
          onOpen={open}
          /*
           * The monogram draws itself in when the velvet starts to part, which
           * is the first moment a guest can see it. Hung off mount it would
           * play out behind closed curtains and be finished before anyone
           * looked; with no envelope at all `curtainsOpen` is still the right
           * cue, because the curtain is what is in front of the cover either
           * way.
           */
          reveal={curtainsOpen}
        />
      }
      curtains={
        // Switched off in the dashboard: no velvet at all. Everything else
        // (the cover's reveal, the stage lights) runs on the same cue as before.
        !wedding.curtainEnabled || curtainsGone || !velvetHung ? null : (
          <VelvetCurtains
            open={curtainsOpen}
            struck={curtainsStruck}
            rich={rich}
            skin={curtainSkin(wedding)}
          />
        )
      }
      left={<EventDetailsRail wedding={wedding} />}
      right={<ControlsRail guest={guest} rsvpStatus={rsvpStatus} music={musicButton} />}
    >
      <main
        ref={contentRef}
        className={`relative transition-opacity duration-1000 ${
          opened ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!opened}
      >
        {/*
          * The whole invitation, every section, at ONE scale on a phone: the
          * scale the letter's one-line rows (the parents' names, the couple,
          * the date) need to fit the screen. Sizing each section on its own
          * left the letter small and the rest large; this keeps every heading,
          * phrase, card and gap in the proportions they were designed in.
          */}
        <FitGroup zoom min={0.62}>
        <InvitationMessage wedding={wedding} />
        <DateSection wedding={wedding} />
        <Couple wedding={wedding} />
        {wedding.showProgram && <Program events={events} />}
        <Venue wedding={wedding} />
        <DressColors wedding={wedding} />
        {wedding.showLoveStory && <LoveStory items={story} />}
        {wedding.showGallery && <Gallery images={gallery} />}
        {wedding.showRsvp && (
          <Rsvp
            guest={guest}
            workspace={wedding.slug}
            reply={rsvpReply}
            onSubmitted={(attending) => setRsvpStatus(attending ? "attending" : "declined")}
          />
        )}
        <Gift wedding={wedding} />
        {wedding.showContact && <Contact wedding={wedding} />}
        <Blessing wedding={wedding} />
        {wedding.showShare && (
          <ShareBar title={`${wedding.title} — ${wedding.groomName} & ${wedding.brideName}`} />
        )}

        <footer className="px-5 pb-4 pt-4 text-center">
          <p className="text-[0.65rem] leading-loose text-ink/70 khmer-wrap">
            {wedding.groomName} &amp; {wedding.brideName} · {wedding.title}
          </p>
        </footer>
        {data.owner && <SystemOwner owner={data.owner} />}
        </FitGroup>
      </main>

      {/* On phones the player floats over the card; on desktop it lives in the rail */}
      {musicSrc && (
        <div className="xl:hidden">
          <MusicPlayer src={musicSrc} title={wedding.musicTitle} autoStart={musicStart} />
        </div>
      )}

    </CardShell>
  );

  /*
   * The envelope is a sibling of the card, not a child of it.
   *
   * Inside, it would sit in the scroll region's stacking context — under the
   * cover, whatever its z-index — and the region's mask would establish a
   * containing block that clips even `position: fixed`. Out here it is
   * genuinely full-screen, and it still renders on the server, so a guest
   * never sees the invitation flash past before the envelope arrives.
   */
  return (
    <>
      {/* every picture asked for up front (written into <head> as preload links) */}
      <ImagePreload data={data} opening={envelopeShown} filmPoster={film?.poster ?? ""} />
      {/*
        * The stage is the page, not a backdrop behind a scene that ends.
        *
        * That is the load-bearing decision in the whole sequence. The envelope
        * is played over the top of an invitation that is *already there* — laid
        * out, lit, and with the velvet already across it — so when the veil
        * dissolves there is nothing to build and nothing to wait for. The
        * alternative, a second copy of the wedding stage living inside the
        * overlay and handing over at the end, is where a cut would be
        * unavoidable however carefully the two were matched.
        */}
      <WeddingStage lit={curtainsOpen} rich={rich}>
        {card}
      </WeddingStage>
      {/* The guest's appearance settings, once the invitation itself is in
          view (never over the envelope), and only if the couple allow it. */}
      {wedding.appearanceGuestPanel && envelopeDone && (
        <AppearancePanel defaults={appearance} coupleSwatch={cardBackdrop(wedding)?.src ?? null} />
      )}
      {/*
        * The film, mounted *before* the envelope so it is already there and
        * fully opaque when the envelope's veil dissolves onto it. This is the
        * same rule the velvet is hung by, and for the same reason: a scene
        * that fades in on the cue that the previous one fades out reads as a
        * cut however smoothly each half is animated on its own.
        *
        * `envelopeDone` and not `veilGone` is the cue, and the difference is
        * the whole hand-over: `envelopeDone` fires as the dissolve *starts*, so
        * the film is mounted, painted and already playing through the second
        * the veil takes to clear. Mounted on `veilGone` it would appear at the
        * exact moment the envelope vanished, which is a cut. Mounted from the
        * first render it would be over before the guest had tapped anything.
        *
        * It is mounted only while the envelope is enabled, because with no
        * envelope there is no "after the envelope" for it to be after — the
        * guest lands directly on the invitation and a film in front of it
        * would be a splash screen.
        */}
      {film && envelopeShown && envelopeDone && !filmGone && (
        <PreWeddingVideo
          source={filmSource ?? film}
          skipLabel={wedding.videoSkipLabel}
          frame={wedding.videoFrame}
          sound={wedding.videoSound}
          gone={filmDone}
          onDone={() => setFilmDone(true)}
        />
      )}

      {/* `skipEnvelope` is the server honouring `?envelope=skip` — the one way
          past this overlay that needs no JavaScript at all. */}
      {envelopeShown && preMusicSrc && (
        <OpeningReadyProvider value={openingReady}>
          <PreMusic src={preMusicSrc} loop={wedding.preMusicLoop} playing={!openStarted && !envelopeDone} />
        </OpeningReadyProvider>
      )}
      <OpeningReadyProvider value={openingReady}>
      {envelopeShown &&
        (scene ? (
          /* Themes 2 and 3: a photograph or the garden in place of the envelope */
          <SceneOpening
            variant={scene}
            live={wedding.livePaperEnabled}
            photo={openingPhoto}
            wedding={wedding}
            guest={guest}
            envelope={envelope}
            onStart={opening}
            onOpen={envelopeOver}
            onFinished={veilCleared}
          />
        ) : (
          <InvitationOpening
            wedding={wedding}
            guest={guest}
            envelope={envelope}
            frame={frame}
            onStart={opening}
            onOpen={envelopeOver}
            onFinished={veilCleared}
          />
        ))}
      </OpeningReadyProvider>
    </>
  );
}
