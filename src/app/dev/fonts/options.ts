import { Alegreya, Alegreya_Sans, Atkinson_Hyperlegible_Next, Figtree, Literata, Schibsted_Grotesk } from "next/font/google";

/*
 * Typography options for the owner to choose from (owner, 3 Dec 2026: "the current fonts don't look smart
 * enough"). PREVIEW ONLY: these load on /dev/fonts and nowhere else; the site keeps Newsreader + IBM Plex
 * Sans until the owner picks one. Each option is two families and at most four weights (CLAUDE.md §6 font
 * budget), self-hosted by next/font, Latin subset, display: swap. Arabic keeps its own face.
 * Report: F:/iqu-setup/reports/motion-fonts.md.
 */

const literata = Literata({ subsets: ["latin"], weight: "variable", axes: ["opsz"], display: "swap", variable: "--font-opt-a-head" });
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500"], display: "swap", variable: "--font-opt-a-body" });

const alegreya = Alegreya({ subsets: ["latin"], weight: ["500", "700"], display: "swap", variable: "--font-opt-b-head" });
const alegreyaSans = Alegreya_Sans({ subsets: ["latin"], weight: ["400", "500"], display: "swap", variable: "--font-opt-b-body" });

const schibsted = Schibsted_Grotesk({ subsets: ["latin"], weight: ["600", "700"], display: "swap", variable: "--font-opt-c-head" });
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin"], weight: ["400", "500"], display: "swap", variable: "--font-opt-c-body" });

export type FontOption = {
  id: "a" | "b" | "c";
  name: string;
  heading: string;
  body: string;
  /** Font-variable classes for the wrapper, and the two families as CSS values. */
  className: string;
  headFamily: string;
  bodyFamily: string;
  /** The weights each role uses on the site. */
  headWeight: number;
  headStrong: number;
  why: string;
};

export const fontOptions: FontOption[] = [
  {
    id: "a",
    name: "Warm editorial",
    heading: "Literata",
    body: "Figtree",
    className: `${literata.variable} ${figtree.variable}`,
    headFamily: literata.style.fontFamily,
    bodyFamily: figtree.style.fontFamily,
    headWeight: 500,
    headStrong: 600,
    why: "A contemporary book serif with an optical-size axis (crisp at 64 px, sturdy at 20 px) over a friendly, clean sans. Keeps the serif-led, scholarly voice the site has now, but firmer and more modern.",
  },
  {
    id: "b",
    name: "Calligraphic humanist",
    heading: "Alegreya",
    body: "Alegreya Sans",
    className: `${alegreya.variable} ${alegreyaSans.variable}`,
    headFamily: alegreya.style.fontFamily,
    bodyFamily: alegreyaSans.style.fontFamily,
    headWeight: 500,
    headStrong: 700,
    why: "One superfamily drawn from the broad-nib pen: the serif carries a calligraphic rhythm that sits naturally beside a Quran school's script tradition, and its sans sibling matches it exactly in proportion. Warm and distinctive, still formal.",
  },
  {
    id: "c",
    name: "Modern civic",
    heading: "Schibsted Grotesk",
    body: "Atkinson Hyperlegible Next",
    className: `${schibsted.variable} ${atkinson.variable}`,
    headFamily: schibsted.style.fontFamily,
    bodyFamily: atkinson.style.fontFamily,
    headWeight: 600,
    headStrong: 700,
    why: "All sans: a confident news-brand grotesk for headings over a body face built by the Braille Institute for legibility (distinct I/l/1, open shapes). Smart and modern, and the most readable on a small phone.",
  },
];
