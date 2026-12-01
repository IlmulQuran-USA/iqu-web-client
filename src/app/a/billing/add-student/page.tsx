import Link from "next/link";
import { AddStudentForm } from "@/components/admin/AddStudentForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { PageHeader } from "@/components/admin/Panel";

/*
 * /a/billing/add-student (live plugin P11): add a student who already
 * studies with us. The form and its rules are in AddStudentForm; the server
 * checks them again and logs the change with its reason.
 */

export const instant = false;
export const metadata = adminMeta("Add existing student", "/a/billing/add-student");

export default async function AddStudentPage() {
  const ctx = await adminContext("/a/billing/add-student");
  return (
    <AdminShell ctx={ctx} title="Add existing student" current="/a/billing">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Student billing
        </Link>{" "}
        / Add existing student
      </nav>
      <PageHeader title="Add existing student" lead="For a student who already studies with us. They have no free first month. Many at once? Use Import." />
      <AddStudentForm />
    </AdminShell>
  );
}
