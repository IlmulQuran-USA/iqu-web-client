import Link from "next/link";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { Empty, MoreLink, PageHead, PreviewNote } from "@/components/family/ui";
import type { MonthlyReport } from "@/data/contracts/progress";
import { monthLong } from "@/lib/family/billing";
import { cn } from "@/lib/cn";

/*
 * Monthly report cards, for the family (/p/reports) and the adult learner
 * (/s/reports) (spec §7D.3, §7D.4 Reports; plan §4.2, §4.3), newest first.
 * The family's are filtered by child in the URL (?child=, CLAUDE.md §7);
 * only the person's own children (or her own record) are read; an unknown
 * ?child= shows all of them.
 */

export async function ReportsScreen({ area, child: raw }: { area: PortalArea; child: string | string[] | undefined }) {
  const ctx = await portalContext(area, `/${area}/reports`);
  const { view, data } = ctx;
  const b = ctx.base;
  const self = ctx.area === "s";
  const asked = Array.isArray(raw) ? raw[0] : raw;
  const only = view.children.find((c) => c.id === asked) ?? null;
  const progress = await Promise.all(view.children.map((c) => data.progress.forStudent(c.id).catch(() => null)));
  const name = (sid: string) => view.children.find((c) => c.id === sid)?.firstName ?? "";
  const reports: MonthlyReport[] = progress
    .flatMap((p) => p?.reports ?? [])
    .filter((r) => !only || r.studentId === only.id)
    .sort((a, b) => b.month.localeCompare(a.month) || name(a.studentId).localeCompare(name(b.studentId)));
  const pending = progress.every((p) => p === null) && view.children.length > 0;

  return (
    <FamilyShell ctx={ctx} title="Reports" current={`${b}/reports`}>
      <div className="max-w-form space-y-6">
        <PageHead title="Reports" lead={self ? "Each month your teacher writes how you are doing and what comes next." : "Each month the teacher writes how your child is doing and what comes next."} />
        {ctx.preview ? <PreviewNote>Preview: sample reports. Where progress will come from in the live portal is still being decided.</PreviewNote> : null}
        {view.children.length > 1 ? (
          <nav aria-label="Show reports for" className="-mx-1 -my-1 overflow-x-auto">
            <ul className="flex min-w-max gap-2 p-1">
              {[{ id: "", label: "All children" }, ...view.children.map((c) => ({ id: c.id, label: c.firstName }))].map((item) => {
                const active = (only?.id ?? "") === item.id;
                return (
                  <li key={item.id || "all"}>
                    <Link
                      href={item.id ? `${b}/reports?child=${item.id}` : `${b}/reports`}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-11 items-center rounded-pill border px-4 text-ui font-medium transition-colors duration-(--duration-micro) ease-riwaq",
                        active ? "border-ink bg-tint text-ink" : "border-rule text-ink-body hov:border-ink hov:text-ink",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
        {reports.length ? (
          <ul className="divide-y divide-rule rounded-card border border-rule">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                <span className="min-w-0">
                  <span className="block font-medium text-ink">{self ? monthLong(r.month) : `${name(r.studentId)} · ${monthLong(r.month)}`}</span>
                  <span className="block text-ui text-ink-body tabular-nums">
                    {r.attended} of {r.classes} classes attended · {r.teacher}
                  </span>
                </span>
                <MoreLink href={`${b}/reports/${r.id}`}>
                  Read<span className="sr-only"> {self ? `your report for ${monthLong(r.month)}` : `${name(r.studentId)}’s report for ${monthLong(r.month)}`}</span>
                </MoreLink>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{pending ? "Reports will show here soon." : "The first report card arrives at the end of the first month of classes."}</Empty>
        )}
      </div>
    </FamilyShell>
  );
}
