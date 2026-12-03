import { programList, courses } from "./courses.ts";
import { instructors } from "./instructors.ts";
import { accessibilityStatement, privacyPolicy, refundPolicy, termsAndConditions } from "./legal.ts";
import { builtOnly } from "./planned-pages.ts";
import { site } from "./site.ts";

/*
 * /llms.txt (llmstxt.org): a plain summary of the site for language models. The live WordPress site served
 * one (Rank Math, parity audit 3 Dec 2026), so the URL keeps answering. Written from the site's own
 * content, never from the live file: that one lists student counts, empty "|" course summaries and old
 * URLs. Only built, indexable pages, as in the sitemap (./sitemap.ts). Pure, so a test checks it.
 */

type Copy = { status: string; text?: string | null };
const text = (c: Copy | undefined) => (c && c.status !== "pending" && c.text ? c.text : null);

const PAGES: { href: string; title: string; note: string }[] = [
  { href: "/courses", title: "Courses", note: "Every monthly course, with days a week, class length and fees." },
  { href: "/instructors", title: "Instructors", note: "The teachers, with their qualifications and the courses they teach." },
  { href: "/enroll", title: "Enroll", note: "Start a free first month: choose a course, a schedule and a teacher preference." },
  { href: "/scholarship", title: "Help with fees", note: "How a family asks for a reduced fee or a full scholarship." },
  { href: "/about", title: "About", note: "Mission, history, how we teach and the organization's legal identity." },
  { href: "/donate", title: "Donate", note: "Give to the scholarship fund, including Zakat." },
  { href: "/faq", title: "FAQ", note: "Answers about classes, schedules, fees and enrollment." },
  { href: "/contact", title: "Contact", note: "Phone, WhatsApp, email and address." },
  { href: "/teach", title: "Teach with us", note: "For Huffaz, Ulama and Mufti who would like to teach." },
];

export function llmsText(origin: string): string {
  const url = (path: string) => new URL(path, origin).toString();
  const line = (title: string, path: string, note: string | null) => `- [${title}](${url(path)})${note ? `: ${note}` : ""}`;
  const out = [
    `# ${site.name}`,
    "",
    `> ${site.mission} Operated by ${site.legalName}, a ${site.taxStatus} (EIN ${site.ein}). Classes are online and live, one-on-one or in a small group, and the first month is free.`,
    "",
    "## Pages",
    line("Home", "/", null),
    ...builtOnly(PAGES).map((p) => line(p.title, p.href, p.note)),
    "",
    "## Courses",
    ...courses.filter((c) => !c.content.noindex).map((c) => line(c.label, c.href, text(c.content.meta))),
    "",
    "## Programs",
    ...programList.map((p) => line(p.label, p.href, text(p.content.meta))),
    "",
    "## Instructors",
    ...instructors.filter((i) => !i.noindex).map((i) => line(i.name, `/instructors/${i.id}`, i.role)),
    "",
    "## Policies",
    ...[privacyPolicy, termsAndConditions, refundPolicy, accessibilityStatement].map((d) => line(d.title, d.path, d.lead)),
    "",
    "## Contact",
    ...(site.phone ? [`- Phone: ${site.phone.display}`] : []),
    ...(site.whatsapp ? [`- WhatsApp: ${site.whatsapp.display}`] : []),
    ...(site.email ? [`- Email: ${site.email}`] : []),
    `- Address: ${site.address.line1}, ${site.address.line2}, United States`,
    "",
  ];
  return out.join("\n");
}
