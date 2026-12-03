import type { CSSProperties } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { aboutStory } from "@/content/about";
import { catalogGroups, feeNote } from "@/content/catalog";
import { faqGroups } from "@/content/faq";
import { homeHero } from "@/content/home-hero";
import { primaryLinks } from "@/content/navigation";
import type { FontOption } from "./options";

/*
 * One typography option set in the site's real content (/dev/fonts): the header and navigation, the Home
 * hero, a course card, a body paragraph, buttons, a fee line and a FAQ item. Colours, spacing and sizes are
 * the site's own tokens; only the two families change.
 */

const course = catalogGroups[0].rows[0];
const faq = faqGroups[0].items[0];

function highlight(text: string, phrase: string | undefined) {
  const i = phrase ? text.indexOf(phrase) : -1;
  if (!phrase) return text;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-chip bg-mark px-1 text-ink [box-decoration-break:clone]">{phrase}</mark>
      {text.slice(i + phrase.length)}
    </>
  );
}

export function Specimen({ opt, wide = false }: { opt: FontOption; wide?: boolean }) {
  const head: CSSProperties = { fontFamily: opt.headFamily, fontWeight: opt.headWeight };
  const strong: CSSProperties = { fontFamily: opt.headFamily, fontWeight: opt.headStrong };
  // Body and UI text follow --font-sans; set it here so every descendant (buttons included) uses the option.
  const root = { "--font-sans": opt.bodyFamily, "--font-display": opt.headFamily, fontFamily: opt.bodyFamily } as CSSProperties;
  return (
    <article className={`${opt.className} min-w-0 border-t-2 border-ink bg-paper`} style={root} aria-labelledby={`opt-${opt.id}`}>
      <header className="border-b border-rule px-5 py-4">
        <h2 id={`opt-${opt.id}`} className="text-heading-lg text-ink" style={strong}>
          Option {opt.id.toUpperCase()}: {opt.name}
        </h2>
        <p className="mt-1 text-ui text-ink-muted">
          {opt.heading} + {opt.body}
        </p>
      </header>

      {/* Header and navigation */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule px-5 py-3">
        <span className="text-ui-md text-ink" style={strong}>
          Ilm-Ul-Quran USA
        </span>
        <nav aria-label={`Sample navigation, option ${opt.id}`} className="flex flex-wrap gap-x-4 gap-y-1 text-body font-medium text-ink-body">
          <span>Courses</span>
          <span>Programs</span>
          <span>{primaryLinks.instructors.label}</span>
          <span>About</span>
        </nav>
        <span className="ml-auto flex flex-wrap gap-2">
          <ButtonLink href="/donate" variant="secondary" size="md">
            {primaryLinks.donate.label}
          </ButtonLink>
          <ButtonLink href="/enroll" variant="primary" size="md">
            {primaryLinks.enrol.label}
          </ButtonLink>
        </span>
      </div>

      {/* Home hero */}
      <section className="px-5 py-8">
        <p className="eyebrow">{homeHero.eyebrow}</p>
        <h3 className={wide ? "mt-3 text-display-md text-ink sm:text-display-lg xl:text-display-xl" : "mt-3 text-display-md text-ink"} style={head}>
          {highlight(homeHero.headline, homeHero.highlight)}
        </h3>
        <p className="mt-4 max-w-measure text-body-lg text-ink-body">{homeHero.subhead}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href={homeHero.primaryCta.href} variant="primary" size="lg">
            {homeHero.primaryCta.label}
          </ButtonLink>
          <ButtonLink href={homeHero.secondaryCta.href} variant="secondary" size="lg">
            {homeHero.secondaryCta.label}
          </ButtonLink>
        </div>
        <p className="mt-5 text-ui text-ink-muted">{homeHero.trust.join(" · ")}</p>
      </section>

      <div className={wide ? "grid gap-6 px-5 pb-8 lg:grid-cols-2" : "grid gap-6 px-5 pb-8"}>
        {/* Course card with its fee line */}
        <div className="rounded-card border border-rule p-5">
          <h3 className="text-heading-md text-ink" style={strong}>
            {course.name}
          </h3>
          {course.summary ? <p className="mt-2 text-body text-ink-body">{course.summary}</p> : null}
          <p className="mt-3 text-ui text-ink-muted">{course.meta}</p>
          <p className="mt-3 text-ui-md text-ink">
            <span className="text-ink-muted">{course.price.prefix ? `${course.price.prefix} ` : ""}</span>
            <span className="font-medium tabular-nums">{course.price.amount}</span>
            <span className="text-ink-muted">{course.price.suffix}</span>
          </p>
          <p className="mt-2 text-ui text-ink-muted">{feeNote.points[0]}</p>
        </div>

        {/* Body paragraph */}
        <div>
          <h3 className="text-heading-md text-ink" style={strong}>
            {aboutStory.heading}
          </h3>
          <p className="mt-2 max-w-measure text-body text-ink-body">{aboutStory.body[1]}</p>
        </div>

        {/* FAQ item */}
        <details open className="faq-item rounded-card border border-rule px-5 py-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-body-lg text-ink [&::-webkit-details-marker]:hidden" style={strong}>
            {faq.q}
          </summary>
          <p className="mt-2 text-body text-ink-body">{faq.a}</p>
        </details>
      </div>
    </article>
  );
}
