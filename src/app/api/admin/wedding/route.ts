import { eq, sql } from "drizzle-orm";
import { INVITATION_THEME_KEYS } from "@/lib/invitationTheme";
import { FX_LEVEL_KEYS, FX_MODE_KEYS, PAPER_THEME_KEYS, TONE_KEYS } from "@/lib/appearance";
import { BACKDROP_PRESET_KEYS } from "@/lib/backgrounds";
import { DESIGN_KIT_KEYS } from "@/lib/designKit";
import { FRAME_MOTIFS } from "@/lib/frame";
import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { getAdminContext, ownsMedia, requireWorkspace } from "@/lib/workspace";
import { getDb } from "@/lib/db";
import { wedding } from "@/lib/db/schema";
import { getWedding } from "@/lib/queries";
import { MONOGRAM_FONT_IDS } from "@/lib/monogram-fonts";
import { MAX_CUSTOM_TITLES } from "@/lib/guestTitles";
import { BUILTIN_DRESS_IMAGE, MAX_DRESS_COLORS, MAX_DRESS_GROUPS } from "@/lib/dressColors";

export const dynamic = "force-dynamic";

const schema = z.object({
  title: z.string().max(160).optional(),
  subtitle: z.string().max(160).optional(),
  openButton: z.string().max(80).optional(),
  monogram: z.string().max(12).optional(),
  /* Validated against the catalogue, not as free text: this value ends up in a
     `font-family` on a public page, and an id nobody offers would leave the
     mark in a fallback serif with nothing to explain why. */
  monogramFont: z.enum(MONOGRAM_FONT_IDS).optional(),
  nameLogoEnabled: z.boolean().optional(),
  nameLogoMediaId: z.string().max(80).nullable().optional(),
  nameLogoMode: z.enum(["foil", "original"]).optional(),
  coverPhotoId: z.string().max(80).nullable().optional(),
  coverPhotoUrl: z.string().max(500).optional(),

  groomTitle: z.string().max(40).optional(),
  groomName: z.string().max(120).optional(),
  groomFullName: z.string().max(160).optional(),
  groomFatherName: z.string().max(160).optional(),
  groomMotherName: z.string().max(160).optional(),
  groomPhone: z.string().max(40).optional(),
  groomPhotoId: z.string().max(80).nullable().optional(),
  groomPhotoUrl: z.string().max(500).optional(),

  brideTitle: z.string().max(40).optional(),
  brideName: z.string().max(120).optional(),
  brideFullName: z.string().max(160).optional(),
  brideFatherName: z.string().max(160).optional(),
  brideMotherName: z.string().max(160).optional(),
  bridePhone: z.string().max(40).optional(),
  bridePhotoId: z.string().max(80).nullable().optional(),
  bridePhotoUrl: z.string().max(500).optional(),

  invitationLead: z.string().max(160).optional(),
  letterJoinText: z.boolean().optional(),
  invitationWhenIntro: z.string().max(160).optional(),
  invitationLunarDate: z.string().max(300).optional(),
  invitationDateLine: z.string().max(200).optional(),
  invitationPlace: z.string().max(400).optional(),
  invitationHonorific: z.string().max(300).optional(),
  defaultGuestName: z.string().max(120).optional(),
  invitationBody: z.string().max(900).optional(),

  weddingDate: z.string().optional(),
  weddingDateKhmer: z.string().max(160).optional(),
  weddingTimeKhmer: z.string().max(160).optional(),
  buddhistYear: z.string().max(60).optional(),
  venueName: z.string().max(200).optional(),
  venueAddress: z.string().max(400).optional(),
  mapUrl: z.string().max(600).optional(),
  mapEmbedUrl: z.string().max(900).optional(),
  venueMapMediaId: z.string().max(80).nullable().optional(),

  blessingThanks: z.string().max(600).optional(),
  blessingWish: z.string().max(600).optional(),
  thanksLetter: z.string().max(1500).optional(),
  apologyLetter: z.string().max(1500).optional(),

  giftEnabled: z.boolean().optional(),
  dressCodeEnabled: z.boolean().optional(),
  dressCodeTitle: z.string().max(120).optional(),
  dressCodeNote: z.string().max(400).optional(),
  dressColors: z
    .array(
      z.object({
        hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        name: z.string().trim().max(40),
        group: z.number().int().min(0).max(MAX_DRESS_GROUPS - 1).optional(),
        mediaId: z.string().max(80).optional(),
        image: z.string().regex(BUILTIN_DRESS_IMAGE).optional(),
      }),
    )
    .max(MAX_DRESS_COLORS)
    .optional(),
  livePaperEnabled: z.boolean().optional(),
  guestTitles: z.array(z.string().trim().min(1).max(40)).max(MAX_CUSTOM_TITLES).optional(),
  dressGroups: z
    .array(z.object({ title: z.string().trim().max(80), note: z.string().trim().max(80) }))
    .max(MAX_DRESS_GROUPS)
    .optional(),
  giftIntro: z.string().max(400).optional(),
  giftNote: z.string().max(400).optional(),
  giftQrMediaId: z.string().max(80).nullable().optional(),
  giftQrUrl: z.string().max(600).optional(),
  giftAccountName: z.string().max(160).optional(),

  musicEnabled: z.boolean().optional(),
  musicTitle: z.string().max(160).optional(),
  musicUrl: z.string().max(600).optional(),
  musicMediaId: z.string().max(80).nullable().optional(),
  preMusicEnabled: z.boolean().optional(),
  preMusicUrl: z.string().max(600).optional(),
  preMusicMediaId: z.string().max(80).nullable().optional(),
  preMusicLoop: z.boolean().optional(),

  showCountdown: z.boolean().optional(),
  showProgram: z.boolean().optional(),
  showLoveStory: z.boolean().optional(),
  showGallery: z.boolean().optional(),
  showRsvp: z.boolean().optional(),
  showContact: z.boolean().optional(),
  showShare: z.boolean().optional(),

  colorPrimary: z.string().max(30).optional(),
  colorSecondary: z.string().max(30).optional(),
  colorAccent: z.string().max(30).optional(),
  colorBackground: z.string().max(30).optional(),
  colorText: z.string().max(30).optional(),
  fontHeading: z.string().max(80).optional(),
  fontBody: z.string().max(80).optional(),
  pattern: z.enum(["lotus", "angkor", "floral", "none"]).optional(),
  frameSource: z.enum(["builtin", "custom"]).optional(),
  // One list, shared with the frame resolver and the dashboard, so a frame the
  // dashboard offers can never be one the server refuses.
  frameMotif: z.enum(FRAME_MOTIFS).optional(),
  designKit: z.enum(DESIGN_KIT_KEYS).optional(),
  frameLayout: z.enum(["band", "corner"]).optional(),
  frameTopMediaId: z.string().max(80).nullable().optional(),
  frameTopUrl: z.string().max(600).optional(),
  frameBottomMediaId: z.string().max(80).nullable().optional(),
  frameBottomUrl: z.string().max(600).optional(),
  frameMirrorBottom: z.boolean().optional(),
  frameSideRules: z.boolean().optional(),
  frameTint: z.boolean().optional(),
  frameSticky: z.boolean().optional(),
  frameEnabled: z.boolean().optional(),
  frameScale: z.number().int().min(30).max(100).optional(),
  fontScale: z.number().int().min(70).max(140).optional(),

  envelopeEnabled: z.boolean().optional(),
  envelopeStyle: z.enum(["royal-khmer", "burgundy-royal", "white-gold", "khmer-heritage", "blush-rose"]).optional(),
  /* Colours are written straight into CSS custom properties, so only a plain
     hex value is accepted — never an arbitrary string. */
  envelopePaper: z.string().regex(/^(#[0-9a-fA-F]{3,8})?$/, "Use a hex colour").max(9).optional(),
  envelopeGold: z.string().regex(/^(#[0-9a-fA-F]{3,8})?$/, "Use a hex colour").max(9).optional(),
  envelopeSeal: z.boolean().optional(),
  envelopeSealText: z.string().max(24).optional(),
  envelopeAnimate: z.boolean().optional(),
  envelopeDuration: z.number().int().min(1600).max(14000).optional(),
  envelopeMusic: z.boolean().optional(),
  envelopeSkip: z.boolean().optional(),
  envelopeEveryVisit: z.boolean().optional(),
  envelopeMatchPaper: z.boolean().optional(),
  envelopeOpenLabel: z.string().max(60).optional(),
  envelopeHint: z.string().max(120).optional(),
  envelopeSkipLabel: z.string().max(40).optional(),
  envelopeTitle: z.string().max(80).optional(),
  envelopeSubtitle: z.string().max(80).optional(),

  /*
   * The pre-wedding film.
   *
   * `videoUrl` is checked for shape rather than trusted: only `http`/`https`
   * survive, so a `javascript:` URL cannot reach an iframe's `src` even by
   * accident. Empty is always allowed — it is how the link is cleared.
   */
  videoEnabled: z.boolean().optional(),
  videoUrl: z
    .string()
    .max(600)
    .refine(
      (value) => value.trim() === "" || /^https?:\/\/[^\s]+$/i.test(value.trim()),
      "Use a full http(s) link",
    )
    .optional(),
  videoMediaId: z.string().max(64).nullable().optional(),
  videoPosterId: z.string().max(64).nullable().optional(),
  videoSkipLabel: z.string().max(40).optional(),
  videoFrame: z.enum(["portrait", "original"]).optional(),
  videoSound: z.boolean().optional(),

  /*
   * The couple's own artwork.
   *
   * `fit` and `kind` are enums rather than free strings because they are
   * written straight into CSS and into an SVG's `preserveAspectRatio`, and a
   * value that is not one of these is not a styling mistake — it is an
   * attribute the browser cannot parse, on a surface that then does not paint
   * at all.
   */
  envelopeFaceMediaId: z.string().max(64).nullable().optional(),
  envelopeFaceFit: z.enum(["cover", "contain", "stretch"]).optional(),
  envelopeFaceScrim: z.number().int().min(0).max(100).optional(),
  envelopeFaceOrnament: z.boolean().optional(),

  curtainMediaId: z.string().max(64).nullable().optional(),
  curtainMediaKind: z.enum(["image", "video"]).optional(),
  curtainPosterId: z.string().max(64).nullable().optional(),
  curtainFit: z.enum(["cover", "contain", "tile"]).optional(),
  curtainFolds: z.boolean().optional(),
  curtainEnabled: z.boolean().optional(),
  curtainShade: z.number().int().min(0).max(100).optional(),

  pageBgMediaId: z.string().max(64).nullable().optional(),
  pageBgFit: z.enum(["cover", "contain", "tile"]).optional(),
  pageBgScrim: z.number().int().min(0).max(100).optional(),
  pageBgPreset: z.enum(["", ...BACKDROP_PRESET_KEYS]).optional(),

  cardBgMediaId: z.string().max(64).nullable().optional(),
  cardBgFit: z.enum(["cover", "contain", "tile"]).optional(),
  cardBgScrim: z.number().int().min(0).max(100).optional(),
  cardBgPreset: z.enum(["", ...BACKDROP_PRESET_KEYS]).optional(),
  envelopeFlapMark: z.enum(["namelogo", "monogram"]).optional(),
  appearancePaper: z.enum(PAPER_THEME_KEYS).optional(),
  appearanceFx: z.enum(FX_MODE_KEYS).optional(),
  appearanceLevel: z.enum(FX_LEVEL_KEYS).optional(),
  appearanceTone: z.enum(TONE_KEYS).optional(),
  appearanceGuestPanel: z.boolean().optional(),
  invitationTheme: z.enum(INVITATION_THEME_KEYS).optional(),
  openingPhotoId: z.string().nullable().optional(),
  openingPhotoUrl: z.string().max(1000).optional(),
  /** Sent by the appearance page's save: every guest goes back to the couple's design. */
  appearanceSaved: z.boolean().optional(),

  frameEmboss: z.boolean().optional(),
  frameDepth: z.number().int().min(0).max(100).optional(),

  metaDescription: z.string().max(400).optional(),
  shareCaption: z.string().max(1000).optional(),
});

export async function GET() {
  const ctx = await getAdminContext();
  if (!ctx) return fail("Unauthorized", 401);
  if (!ctx.weddingId) return fail("No workspace", 403);
  return ok(await getWedding(ctx.weddingId));
}

export async function PUT(request: Request) {
  const { weddingId, response } = await requireWorkspace(request);
  if (response) return response;

  const parsed = schema.safeParse(await readJson<unknown>(request));
  if (!parsed.success) return fail("Invalid data", 422, { issues: parsed.error.flatten() });

  const { weddingDate, appearanceSaved, ...rest } = parsed.data;
  await getWedding(weddingId); // makes sure the row exists

  // every upload it points at has to be this wedding's own
  for (const [key, value] of Object.entries(rest)) {
    if (/(MediaId|PhotoId|PosterId)$/.test(key) && typeof value === "string" && value) {
      if (!(await ownsMedia(weddingId, value))) return fail("File not found", 404, { field: key });
    }
  }
  for (const c of rest.dressColors ?? []) {
    if (c.mediaId && !(await ownsMedia(weddingId, c.mediaId))) return fail("File not found", 404, { field: "dressColors" });
  }

  const db = await getDb();
  const [updated] = await db
    .update(wedding)
    .set({
      ...rest,
      ...(weddingDate ? { weddingDate: new Date(weddingDate) } : {}),
      // a save of the appearance settings sends every guest back to the
      // couple's design (see appearanceRev)
      ...(appearanceSaved ? { appearanceRev: sql`${wedding.appearanceRev} + 1` } : {}),
      updatedAt: new Date(),
    })
    .where(eq(wedding.id, weddingId))
    .returning();

  return ok(updated);
}
