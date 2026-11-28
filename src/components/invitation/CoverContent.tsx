import type { Guest, Wedding } from "@/lib/db/schema";
import { Fit, FitGroup } from "@/components/ui/FitLine";
import { NameLogo } from "@/components/ui/NameLogo";
import { Flourish } from "@/components/ui/Ornaments";
import { KHMER_MONTHS, KHMER_WEEKDAYS, toKhmerNumber, zonedParts } from "@/lib/khmer";
import { guestDisplayName } from "@/lib/guestTitles";

/**
 * What the closed invitation says: the monogram, the occasion, and who it is
 * addressed to.
 *
 * Pulled out of `Cover` so the card that rises from the 3D envelope can be the
 * real thing rather than a mock-up of it. Both render this, so the card the
 * guest lifts out is the cover they would otherwise have landed on, and the
 * two can never drift apart.
 */
export function coverName(wedding: Wedding, guest: Guest | null) {
  // Latin names carry small-caps letter-spacing well; Khmer clusters do not.
  const latin = guest?.nameLatin?.trim();
  return {
    latin: Boolean(latin),
    text: latin || (guest ? guestDisplayName(guest) : wedding.defaultGuestName.trim() || "ភ្ញៀវកិត្តិយស"),
  };
}

/**
 * The date as four cells — ថ្ងៃ | ទី | ខែ | ឆ្នាំ — read off the wedding's own
 * date in Cambodia's time zone, so the server's HTML and the guest's browser
 * always agree on it.
 */
function DateGrid({ date }: { date: Date }) {
  const { weekday, day, month, year } = zonedParts(date);
  const cells = [
    ["ថ្ងៃ", KHMER_WEEKDAYS[weekday].replace(/^ថ្ងៃ/, "")],
    ["ទី", toKhmerNumber(day)],
    ["ខែ", KHMER_MONTHS[month - 1]],
    ["ឆ្នាំ", toKhmerNumber(year)],
  ];
  return (
    <dl className="cv-date" aria-label="កាលបរិច្ឆេទ">
      {cells.map(([label, value]) => (
        <div key={label} className="cv-date-cell">
          <dt className="cv-date-label"><span className="cv-up">{label}</span></dt>
          <dd className="cv-date-value khmer-wrap">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CoverContent({
  wedding,
  guest,
  action,
  reveal = false,
  fitHeight = 0,
}: {
  wedding: Wedding;
  guest: Guest | null;
  /** The open button, when this is the live cover. */
  action?: React.ReactNode;
  /**
   * The cover is about to be seen: play the name mark's reveal.
   *
   * Passed down rather than decided here, because "seen" is a fact about the
   * *page* — the velvet starting to part — and this component cannot know it.
   */
  reveal?: boolean;
  /** the live cover: keep within this share of the cover's height (FitGroup) */
  fitHeight?: number;
}) {
  const name = coverName(wedding, guest);
  const date = new Date(wedding.weddingDate);

  return (
    /*
     * The whole cover at ONE scale on a narrow phone: the scale its one-line
     * rows (the guest's name, the time line) need, applied to every line, the
     * crest, the names and the gaps alike, as the invitation pages do.
     */
    <FitGroup zoom min={0.62} fitHeight={fitHeight} grow={fitHeight ? 1.3 : 1} className="cv">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <Flourish role="crest" className="cv-crest" />

      <h1 className="cv-title khmer-wrap">{wedding.title}</h1>

      <NameLogo
        groom={wedding.groomName}
        bride={wedding.brideName}
        font={wedding.monogramFont}
        state={reveal ? "play" : "wait"}
        className="cv-names"
      />

      {wedding.subtitle && (
        <p className="cv-lead khmer-wrap">
          <span className="cv-up">{wedding.subtitle}</span>
        </p>
      )}
      {/* the guest's name on one line. A long name (titles and all) shrinks
          on its own, to 60%, then wraps to two lines: it no longer sets the
          scale of the whole cover, which made the crest, the couple's names
          and the date small along with it. */}
      <FitGroup min={0.6} className="cv-fit">
        <Fit className={`cv-guest ${name.latin ? "cv-guest-latin" : ""}`}>{name.text}</Fit>
      </FitGroup>

      {!Number.isNaN(date.getTime()) && <DateGrid date={date} />}

      {(wedding.weddingTimeKhmer || wedding.buddhistYear) && (
        <div className="cv-fit">
          <Fit className="cv-time">
          <span className="cv-up">{[wedding.weddingTimeKhmer, wedding.buddhistYear].filter(Boolean).join(" · ")}</span>
        </Fit>
        </div>
      )}
      {wedding.venueName && (
        <p className="cv-venue khmer-wrap">
          <span className="cv-up">{wedding.venueName}</span>
        </p>
      )}

      {action}
    </FitGroup>
  );
}
