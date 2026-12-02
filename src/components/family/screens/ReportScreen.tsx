import { notFound } from "next/navigation";
import { site } from "@/content/site";
import { courseById } from "@/content/pricing";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { Tracks } from "@/components/family/learning";
import { MoreLink, PreviewNote } from "@/components/family/ui";
import { Logo } from "@/components/layout/Logo";
import { PrintButton } from "@/components/portal/PrintButton";
import { monthLong } from "@/lib/family/billing";

/*
 * One monthly report card, for the family (/p/reports/[id]) and the adult
 * learner (/s/reports/[id]) (spec §7D.3, §7D.4; plan §4.2, §4.3). It is
 * looked up only among the signed-in person's own children (or her own
 * record); anything else is a 404. Printable on one page, so "Print or save
 * as PDF" is the PDF download (the portal's bars are hidden in print).
 * Attendance is "attended of held": classes the teacher missed or that were
 * not held never count against the student.
 */

export async function ReportScreen({ area, id }: { area: PortalArea; id: string }) {
  const ctx = await portalContext(area, `/${area}/reports/${id}`);
  const { view, data } = ctx;
  const b = ctx.base;
  const self = ctx.area === "s";
  const progress = await Promise.all(view.children.map((c) => data.progress.forStudent(c.id).catch(() => null)));
  const owner = progress.find((p) => p?.reports.some((r) => r.id === id)) ?? null;
  const report = owner?.reports.find((r) => r.id === id);
  const child = report ? view.children.find((c) => c.id === report.studentId) : null;
  if (!owner || !report || !child) notFound();
  const course = child.courseId ? courseById(child.courseId).label : "Weekend Ilm Program";

  return (
    <FamilyShell ctx={ctx} title="Report" current={`${b}/reports`}>
      <div className="max-w-form space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          {self ? <MoreLink href={`${b}/reports`}>All your reports</MoreLink> : <MoreLink href={`${b}/reports?child=${child.id}`}>All of {child.firstName}’s reports</MoreLink>}
          <PrintButton />
        </div>
        {ctx.preview ? <PreviewNote>Preview: a sample report.</PreviewNote> : null}

        <article aria-labelledby="report-title" className="rounded-card border border-rule p-5 sm:p-8 print:border-0 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
            <Logo />
            <p className="text-ui text-ink-body">{site.name}</p>
          </header>
          <p className="mt-6 eyebrow">{monthLong(report.month)}</p>
          <h1 id="report-title" className="mt-2 font-display text-heading-xl font-medium text-balance text-ink">
            {self ? `${child.firstName} ${child.lastName}: monthly report` : `${child.firstName}’s report`}
          </h1>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-ui">
            <div>
              <dt className="text-ink-muted">Course</dt>
              <dd className="text-ink">{course}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Teacher</dt>
              <dd className="text-ink">{report.teacher}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-muted">Classes</dt>
              <dd className="text-ink tabular-nums">
                {report.attended} of {report.classes} held classes attended
              </dd>
            </div>
          </dl>

          <section aria-labelledby="r-summary" className="mt-6">
            <h2 id="r-summary" className="font-display text-heading-md font-medium text-ink">
              {self ? "How you are doing" : `How ${child.firstName} is doing`}
            </h2>
            <p className="mt-2 max-w-measure text-body text-ink-body">{report.summary}</p>
          </section>
          <section aria-labelledby="r-next" className="mt-6">
            <h2 id="r-next" className="font-display text-heading-md font-medium text-ink">
              Next month’s target
            </h2>
            <p className="mt-2 max-w-measure text-body text-ink-body">{report.nextTarget}</p>
          </section>
          {owner.tracks.length ? (
            <section aria-labelledby="r-now" className="mt-6">
              <h2 id="r-now" className="font-display text-heading-md font-medium text-ink">
                {self ? "Where you are now" : `Where ${child.firstName} is now`}
              </h2>
              <div className="mt-3">
                <Tracks tracks={owner.tracks} />
              </div>
            </section>
          ) : null}
          <p className="mt-8 border-t border-rule pt-4 text-ui-sm text-ink-muted">Questions about this report? Message our team from the portal or write to {site.email}.</p>
        </article>
      </div>
    </FamilyShell>
  );
}
