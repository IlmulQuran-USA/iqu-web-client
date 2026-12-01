import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { money } from "@/components/admin/format";
import { PageHeader, Panel } from "@/components/admin/Panel";
import { monthlyCourses, monthlyFeeForKey, programs } from "@/content/pricing";

/*
 * /a/courses (spec §7D.6, wireframe A6): the monthly courses with their
 * students, day limits and published fees, and the two programs. The fee
 * schedule is read from the published prices (src/content/pricing.ts) and
 * is read-only here; editing it arrives with settings in the live adapter.
 */

export const instant = false;
export const metadata = adminMeta("Courses", "/a/courses");

export default async function CoursesPage() {
  const ctx = await adminContext("/a/courses");
  const s = ctx.snap;
  const days = [1, 2, 3, 4, 5, 6, 7];
  return (
    <AdminShell ctx={ctx} title="Courses" current="/a/courses">
      <PageHeader title="Courses" lead="Monthly courses and their published fees. The fee schedule is read-only here: it comes from the published prices." />
      <div className="relative overflow-x-auto rounded-card border border-rule">
        <table className="w-full min-w-max text-left text-ui">
          <caption className="sr-only">Monthly courses and fees per month (USD)</caption>
          <thead className="bg-surface-2 text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Course</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Students</th>
              <th scope="col" className="px-3 py-2 font-medium">Days a week</th>
              {days.map((d) => (
                <th key={d} scope="col" className="px-3 py-2 text-right font-medium">
                  {d} {d === 1 ? "day" : "days"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthlyCourses.map((c) => (
              <tr key={c.id} className="border-t border-rule">
                <th scope="row" className="px-3 py-2.5 font-medium text-ink">
                  {c.navLabel ?? c.label}
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">{s.students.filter((x) => x.courseId === c.id && x.status === "active").length}</td>
                <td className="px-3 py-2.5 text-ink-body">{c.minDays === c.maxDays ? `${c.minDays} (fixed)` : `${c.minDays}–${c.maxDays}`}</td>
                {days.map((d) => {
                  const offered = d >= c.minDays && d <= c.maxDays;
                  const fee = monthlyFeeForKey(c.priceKey, d);
                  return (
                    <td key={d} className={offered ? "px-3 py-2.5 text-right tabular-nums text-ink" : "px-3 py-2.5 text-right tabular-nums text-ink-muted"}>
                      {offered && fee !== null ? money(fee * 100) : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-ui text-ink-muted">Monthly fees in USD, 4 weeks a month, charged on the 1st. A dash means the course is not offered at that number of days.</p>

      <Panel title="Programs" className="mt-6">
        <ul className="space-y-3 text-ui text-ink-body">
          <li>
            <span className="font-medium text-ink">{programs.weekend.label}</span> · {s.students.filter((x) => x.program === "weekend" && x.status === "active").length} children in {new Set(s.students.filter((x) => x.program === "weekend").map((x) => x.group)).size} groups · Saturday and Sunday, 10–11 AM CT
          </li>
          <li>
            <span className="font-medium text-ink">{programs.summer.label}</span> · {s.registrations.filter((r) => r.program.startsWith("summer")).length} registrations in the 2026 season (finished) · 2027 dates coming soon
          </li>
        </ul>
      </Panel>
    </AdminShell>
  );
}
