import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { ButtonLink } from "@/components/ui/Button";
import { courseById } from "@/content/pricing";
import { studentsTable } from "@/lib/admin/tables-more";

/*
 * /a/students (spec §7D.6, wireframe A4): every student with course or
 * Weekend group, teacher, attendance over the last 35 days (sick and
 * approved leave are not held against it), family and status. A row opens
 * the enrollment record; the family link opens family billing.
 */

export const instant = false;
export const metadata = adminMeta("Students", "/a/students");

export default async function StudentsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/students");
  const s = ctx.snap;
  const refOf = (id: string) => s.registrations.find((r) => r.studentId === id)?.reference;
  return (
    <AdminShell ctx={ctx} title="Students" current="/a/students">
      <PageHeader
        title="Students"
        lead="Everyone in class now, and those who left or were archived."
        actions={
          <ButtonLink href="/a/billing/add-student" variant="secondary">
            Add existing student
          </ButtonLink>
        }
      />
      <DataTable
        def={studentsTable}
        snap={s}
        params={params}
        basePath="/a/students"
        empty="No students yet."
        render={{
          name: (x) => {
            const ref = refOf(x.id);
            const label = `${x.firstName} ${x.lastName}`;
            return ref ? (
              <Link href={`/a/registrations/${ref}`} className="inline-flex min-h-11 items-center font-medium text-link underline-offset-2 hov:underline">
                {label}
              </Link>
            ) : (
              label
            );
          },
          course: (x) => (x.courseId ? `${courseById(x.courseId).label} · ${x.daysPerWeek} days` : (x.group ?? "—")),
          teacher: (x) => s.teachers.find((t) => t.id === x.teacherId)?.name ?? <StatusChip status="none" tone="warning" label="No teacher yet" />,
          attendance: (x) => {
            const v = studentsTable.columns.find((c) => c.key === "attendance")!.value(x, s);
            return v === "" ? "—" : `${v}%`;
          },
          family: (x) => {
            const f = s.families.find((y) => y.id === x.familyId);
            return f ? (
              <Link href={`/a/billing/families/${f.id}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                {f.guardianName}
              </Link>
            ) : (
              "—"
            );
          },
          status: (x) => <StatusChip status={x.status === "archived" ? "archived" : x.status === "left" ? "closed" : "active"} label={x.status === "active" ? "Active" : x.status === "left" ? "Left" : "Archived"} />,
        }}
      />
    </AdminShell>
  );
}
