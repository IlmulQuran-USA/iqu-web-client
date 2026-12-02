import { Share2 } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { site } from "@/content/site";
import { courseById } from "@/content/pricing";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { SetUpButton } from "@/components/family/SetUpButton";
import { MoreLink, PreviewNote } from "@/components/family/ui";
import { PrintButton } from "@/components/portal/PrintButton";
import { dayText } from "@/lib/family/billing";

/*
 * /s/certificates/[id] (spec §7D.3; plan §4.2): one earned certificate,
 * printable on one page ("Print or save as PDF" is the download; the
 * portal's bars are hidden in print). A locked or unknown certificate, or
 * anyone else's, is a 404 (the proxy answers with a real 404 status).
 * Sharing a public link needs a service that is not set up yet: the button
 * says so when pressed, and nothing is shared.
 */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/s/certificates/[id]">): Promise<Metadata> {
  const { id } = await params;
  return learnerMeta("Certificate", `/s/certificates/${id}`);
}

export default async function CertificatePage({ params }: PageProps<"/s/certificates/[id]">) {
  const { id } = await params;
  const ctx = await learnerContext(`/s/certificates/${id}`);
  const { data, learner } = ctx;
  const student = learner.student;
  const progress = await data.progress.forStudent(student.id);
  const cert = progress?.certificates.find((c) => c.id === id && c.status === "earned");
  if (!cert) notFound();
  const course = student.courseId ? courseById(student.courseId).label : "Weekend Ilm Program";

  return (
    <FamilyShell ctx={ctx} title="Certificate" current="/s/certificates">
      <div className="max-w-form space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <MoreLink href="/s/certificates">All certificates</MoreLink>
          <PrintButton />
        </div>
        {ctx.preview ? <PreviewNote>Preview: a sample certificate.</PreviewNote> : null}

        <article aria-labelledby="cert-title" className="rounded-card border-2 border-ink p-6 text-center sm:p-10 print:border-2">
          <div className="flex justify-center">
            {/* The mark only: a certificate is not a way out of the portal (no home link, no stray tab stop). */}
            <Image src="/brand/logo-header.svg" alt={site.name} width={526} height={92} className="h-10 w-auto" />
          </div>
          <p className="mt-8 eyebrow">Certificate of completion</p>
          <p className="mt-6 text-body text-ink-body">This is to certify that</p>
          <p className="mt-2 font-display text-display-md font-medium text-balance text-ink">
            {student.firstName} {student.lastName}
          </p>
          <p className="mt-4 text-body text-ink-body">has completed</p>
          <h1 id="cert-title" className="mt-2 font-display text-heading-xl font-medium text-balance text-ink">
            {cert.title}
          </h1>
          <p className="mt-3 text-ui text-ink-body">in the {course} course</p>
          <dl className="mt-10 grid grid-cols-2 gap-6 border-t border-rule pt-6 text-ui">
            <div>
              <dt className="text-ink-muted">Teacher</dt>
              <dd className="mt-1 text-ink">{cert.teacher}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Awarded</dt>
              <dd className="mt-1 text-ink tabular-nums">{cert.earnedOn ? dayText(cert.earnedOn) : ""}</dd>
            </div>
          </dl>
          <p className="mt-8 text-ui-sm text-ink-muted">{site.name}</p>
        </article>

        <SetUpButton className="print:hidden" icon={<Share2 aria-hidden="true" strokeWidth={1.5} className="size-4" />} note="Sharing a link to your certificate is being set up. Nothing was shared. You can print it or save it as a PDF meanwhile.">
          Share a link
        </SetUpButton>
      </div>
    </FamilyShell>
  );
}
