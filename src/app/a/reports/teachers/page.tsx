import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { PageHeader } from "@/components/admin/Panel";
import { ReportTable } from "@/components/admin/ReportPage";
import { teacherReportTable } from "@/lib/admin/tables-more";

/*
 * /a/reports/teachers (spec §7D.6): verified minutes, classes, no-shows and
 * average overlap per teacher over a period. Salary stays on the teachers'
 * Google Sheets (owner answer 6); this is a cross-check, not a pay sheet.
 */

export const instant = false;
export const metadata = adminMeta("Teacher report", "/a/reports/teachers");

export default async function TeacherReportPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/reports/teachers");
  return (
    <AdminShell ctx={ctx} title="Teacher report" current="/a/reports/teachers">
      <PageHeader title="Teacher report" lead="Verified minutes per teacher, from Zoom. Salary stays on the teachers' sheets; use this to cross-check." />
      <ReportTable def={teacherReportTable} snap={ctx.snap} params={params} basePath="/a/reports/teachers" />
    </AdminShell>
  );
}
