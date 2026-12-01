import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { PageHeader } from "@/components/admin/Panel";
import { ReportTable } from "@/components/admin/ReportPage";
import { studentReportTable } from "@/lib/admin/tables-more";

/* /a/reports/students (spec §7D.6, carried over): classes, attended, missed, verified minutes and attendance per student over a period. */

export const instant = false;
export const metadata = adminMeta("Student report", "/a/reports/students");

export default async function StudentReportPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/reports/students");
  return (
    <AdminShell ctx={ctx} title="Student report" current="/a/reports/students">
      <PageHeader title="Student report" lead="Attendance per student, measured from Zoom. Choose Custom dates, press Apply, then set the dates." />
      <ReportTable def={studentReportTable} snap={ctx.snap} params={params} basePath="/a/reports/students" />
    </AdminShell>
  );
}
