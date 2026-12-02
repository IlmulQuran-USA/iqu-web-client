import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { attendanceLabel } from "@/components/portal/AttendanceStatusBadge";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { MonthCalendar, StatusLegend } from "@/components/family/learning";
import { Empty, PageHead, Section } from "@/components/family/ui";
import { shortDayIn, timeWithZone, zoneLabelIn } from "@/components/portal/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { monthLong } from "@/lib/family/billing";
import { monthStats, ymdIn } from "@/lib/family/view";

/*
 * /p/attendance (spec §7D.4 AttendanceGrid; plan §4.3): each child's month
 * as a calendar of the six statuses, month by month, with the same classes as
 * a list (date, time in the family's zone, class length, status: never the
 * Zoom minutes, owner answer 8), the footnote on what is never counted
 * against a child, and a CSV of the month (the export follows the month on
 * screen, owner answer 11).
 */

export const instant = false;
export const metadata = familyMeta("Attendance", "/p/attendance", "Your children’s classes, month by month.");

const shift = (ym: string, by: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

export default async function AttendancePage({ searchParams }: PageProps<"/p/attendance">) {
  const ctx = await familyContext("/p/attendance");
  const { view, zone } = ctx;
  const now = new Date(view.now);
  const today = ymdIn(zone, now);
  const months = [...new Set(view.sessions.map((s) => ymdIn(zone, new Date(s.startsAt)).slice(0, 7)))].sort();
  const last = months.at(-1) ?? today.slice(0, 7);
  const asked = String((await searchParams).month ?? "");
  const month = months.includes(asked) ? asked : today.slice(0, 7) <= last ? today.slice(0, 7) : last;
  const prev = months.includes(shift(month, -1)) ? shift(month, -1) : null;
  const next = months.includes(shift(month, 1)) ? shift(month, 1) : null;
  const navLink = (target: string | null, label: string, icon: "prev" | "next") =>
    target ? (
      <ButtonLink href={`/p/attendance?month=${target}`} variant="ghost" className="gap-1">
        {icon === "prev" ? <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
        <span aria-hidden="true" className="sm:hidden">{label.slice(0, 3)}</span>
        <span className="max-sm:sr-only">{label}</span>
        {icon === "next" ? <ChevronRight aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
      </ButtonLink>
    ) : (
      <Button variant="ghost" disabled className="gap-1">
        {icon === "prev" ? <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
        <span aria-hidden="true" className="sm:hidden">{label.slice(0, 3)}</span>
        <span className="max-sm:sr-only">{label}</span>
        {icon === "next" ? <ChevronRight aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
      </Button>
    );

  return (
    <FamilyShell ctx={ctx} title="Attendance" current="/p/attendance">
      <div className="space-y-6">
        <PageHead
          title="Attendance"
          lead={`Each class, with its status and length. Times are in ${zoneLabelIn(zone, now)}.`}
          actions={
            <ButtonLink href={`/p/attendance/export?month=${month}`} download prefetch={false} variant="secondary" className="gap-2">
              <Download aria-hidden="true" strokeWidth={1.5} className="size-4" />
              Download CSV
            </ButtonLink>
          }
        />

        <nav aria-label="Month" className="flex items-center justify-between gap-2 rounded-card border border-rule px-2 py-1">
          {navLink(prev, prev ? monthLong(prev).split(" ")[0] : "Earlier", "prev")}
          <h2 aria-live="polite" className="min-w-0 text-center font-display text-heading-md font-medium text-ink">
            {monthLong(month)}
          </h2>
          {navLink(next, next ? monthLong(next).split(" ")[0] : "Later", "next")}
        </nav>

        {view.children.length === 0 ? <Empty>No children on this account yet.</Empty> : null}

        <div className="grid gap-6 lg:grid-cols-2">
          {view.children.map((child) => {
            const mine = view.sessions.filter((s) => s.studentId === child.id);
            const inMonth = mine.filter((s) => ymdIn(zone, new Date(s.startsAt)).slice(0, 7) === month);
            const stats = monthStats(mine, month, zone);
            return (
              <Section key={child.id} title={child.firstName} id={`att-${child.id}`} actions={<span className="text-ui text-ink-body tabular-nums">{stats.held ? `${stats.attended} of ${stats.held} attended` : "No classes yet"}</span>}>
                <MonthCalendar month={month} sessions={mine} zone={zone} today={today} caption={`${child.firstName}’s classes in ${monthLong(month)}`} />
                <details className="group mt-4">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-ui font-medium text-link underline underline-offset-2">Show as a list</summary>
                  {inMonth.length ? (
                    <table className="mt-2 w-full text-left text-ui">
                      <caption className="sr-only">{`${child.firstName}’s classes in ${monthLong(month)}`}</caption>
                      <thead>
                        <tr className="border-b border-rule text-ink-muted">
                          <th scope="col" className="py-2 font-medium">Date</th>
                          <th scope="col" className="py-2 font-medium">Time</th>
                          <th scope="col" className="py-2 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inMonth.map((s) => (
                          <tr key={s.id} className="border-b border-rule last:border-b-0">
                            <td className="py-2 pr-2 text-ink">{shortDayIn(new Date(s.startsAt), zone)}</td>
                            <td className="py-2 pr-2 text-ink-body tabular-nums">
                              {timeWithZone(new Date(s.startsAt), zone)} · {s.minutes} min{s.kind === "makeup" ? " · make-up" : ""}
                            </td>
                            <td className="py-2 text-ink">{s.status ? attendanceLabel(s.status) : s.state === "in_progress" ? "In class now" : s.state === "ended" ? "Being checked" : "Upcoming"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="mt-2 text-ui text-ink-body">No classes this month.</p>
                  )}
                </details>
              </Section>
            );
          })}
        </div>

        <div className="space-y-3 rounded-card bg-surface-2 p-5">
          <StatusLegend />
          <p className="max-w-measure text-ui text-ink-body">
            Sick days and leave you agreed with us are not counted against attendance, and neither is a class the teacher missed or a class that was not held. A dashed circle is a class still to come.
          </p>
        </div>
      </div>
    </FamilyShell>
  );
}
