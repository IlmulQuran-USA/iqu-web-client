import { Award, Lock } from "lucide-react";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { Empty, MoreLink, PageHead, PreviewNote, Section } from "@/components/family/ui";
import { dayText } from "@/lib/family/billing";

/*
 * /s/certificates (spec §7D.3; plan §4.2): the certificates she has earned
 * (each opens its printable page) and the ones still ahead, with what each
 * takes and how far along she is, in words and as a bar. Certificates are
 * part of the SOURCE PENDING progress contract.
 */

export const instant = false;
export const metadata = learnerMeta("Certificates", "/s/certificates", "The certificates you have earned, and the ones ahead.");

export default async function CertificatesPage() {
  const ctx = await learnerContext("/s/certificates");
  const { data, learner } = ctx;
  const progress = await data.progress.forStudent(learner.student.id);
  const list = progress?.certificates ?? [];
  const earned = list.filter((c) => c.status === "earned");
  const locked = list.filter((c) => c.status === "locked");

  return (
    <FamilyShell ctx={ctx} title="Certificates" current="/s/certificates">
      <div className="space-y-6">
        <PageHead title="Certificates" lead="Your teacher awards each certificate once you have reached it in class." />
        {ctx.preview && list.length ? <PreviewNote>Preview: sample certificates. Where they will come from is still being decided.</PreviewNote> : null}

        {list.length === 0 ? (
          <Empty>Your first certificate shows here once you reach it. Your teacher can tell you what the first one takes.</Empty>
        ) : (
          <>
            <Section title="Earned" id="earned">
              {earned.length ? (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {earned.map((c) => (
                    <li key={c.id} className="flex flex-col rounded-card bg-tint p-5">
                      <Award aria-hidden="true" strokeWidth={1.5} className="size-7 text-accent-strong" />
                      <h3 className="mt-3 font-display text-heading-md font-medium text-balance text-ink">{c.title}</h3>
                      <p className="mt-1 text-ui text-ink-body">
                        Awarded{c.earnedOn ? ` ${dayText(c.earnedOn)}` : ""} by {c.teacher}
                      </p>
                      <div className="mt-auto pt-2">
                        <MoreLink href={`/s/certificates/${c.id}`}>
                          See and print<span className="sr-only"> the certificate: {c.title}</span>
                        </MoreLink>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>None yet. Each one below shows how far along you are.</Empty>
              )}
            </Section>

            {locked.length ? (
              <Section title="Ahead of you" id="locked">
                <ul className="divide-y divide-rule">
                  {locked.map((c) => {
                    const pct = c.progress ? Math.min(100, Math.round((c.progress.done / Math.max(1, c.progress.of)) * 100)) : null;
                    return (
                      <li key={c.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex items-start gap-3">
                          <Lock aria-hidden="true" strokeWidth={1.5} className="mt-1 size-5 shrink-0 text-ink-muted" />
                          <div className="min-w-0 flex-1">
                            <h3 className="font-medium text-ink">{c.title}</h3>
                            <p className="mt-1 max-w-measure text-ui text-ink-body">{c.criteria}</p>
                            {c.progress && pct !== null ? (
                              <div className="mt-3">
                                <span className="block h-1.5 overflow-hidden rounded-pill bg-rule" aria-hidden="true">
                                  <span className="block h-full rounded-pill bg-ink" style={{ width: `${pct}%` }} />
                                </span>
                                <p className="mt-1 text-ui-sm text-ink-muted tabular-nums">
                                  {c.progress.done} of {c.progress.of} {c.progress.unit} · {c.progress.of - c.progress.done} to go
                                </p>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            ) : null}
          </>
        )}
      </div>
    </FamilyShell>
  );
}
