import { attendanceLabel } from "@/components/portal/AttendanceStatusBadge";
import { getData } from "@/data";
import { toCsv } from "@/lib/admin/export";
import { requireArea } from "@/lib/auth/viewer";
import { ymdIn } from "@/lib/family/view";

/*
 * /p/attendance/export?month=YYYY-MM: the month on screen as a CSV (owner
 * answer 11: an export follows what is shown). The family's own children
 * only (the family comes from the session). Status and class length, never
 * the Zoom minutes (owner answer 8). Times in the family's zone, labelled.
 */
export async function GET(request: Request) {
  const viewer = await requireArea("p");
  const view = await getData().family.view(viewer.familyId ?? "");
  if (!view) return new Response("Not found", { status: 404 });
  const zone = view.profile.zone;
  const month = new URL(request.url).searchParams.get("month") ?? "";
  const target = /^\d{4}-\d{2}$/.test(month) ? month : ymdIn(zone, new Date(view.now)).slice(0, 7);
  const label = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortGeneric" }).formatToParts(new Date(view.now)).find((p) => p.type === "timeZoneName")?.value ?? zone;
  const time = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const rows = view.sessions
    .filter((s) => ymdIn(zone, new Date(s.startsAt)).slice(0, 7) === target)
    .map((s) => [
      view.children.find((c) => c.id === s.studentId)?.firstName ?? "",
      ymdIn(zone, new Date(s.startsAt)),
      time(s.startsAt),
      s.minutes,
      s.kind === "makeup" ? "Make-up" : "Regular",
      s.status ? attendanceLabel(s.status) : s.state === "in_progress" ? "In class now" : s.state === "ended" ? "Being checked" : "Upcoming",
    ]);
  const header = ["Child", "Date", `Time (${label})`, "Class length (min)", "Kind", "Status"];
  return new Response(toCsv(header, rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="attendance-${target}.csv"`, "cache-control": "no-store" },
  });
}
