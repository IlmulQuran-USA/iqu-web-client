import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmitSelect";
import { DataTable } from "@/components/admin/DataTable";
import { when } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { CopyButton } from "@/components/ui/CopyButton";
import { applicationsTable } from "@/lib/admin/tables";

/*
 * /a/applications: teacher applications from /teach (the existing
 * teach_applications table). Status new → contacted → closed, saved at once
 * and logged; a WhatsApp-ready first message to copy (sent by hand; nothing
 * is sent automatically). Experience shown under the name.
 */

export const instant = false;
export const metadata = adminMeta("Teacher applications", "/a/applications");

const STATUS = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];

const firstMessage = (name: string) =>
  `As-salamu alaykum ${name},\n\nThank you for applying to teach with Ilm-Ul-Quran USA. We have read your application and would like to arrange a short call. Which days and times suit you this week (Dhaka time)?\n\nJazakAllahu khairan,\nIlm-Ul-Quran USA`;

export default async function ApplicationsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/applications");
  return (
    <AdminShell ctx={ctx} title="Teacher applications" current="/a/applications">
      <PageHeader title="Teacher applications" lead="From the Teach with us page. Mark each one as you contact the applicant." />
      <DataTable
        def={applicationsTable}
        snap={ctx.snap}
        params={params}
        basePath="/a/applications"
        empty="No applications yet."
        render={{
          name: (a) => (
            <span className="flex max-w-72 flex-col gap-0.5 whitespace-normal">
              <span className="font-medium text-ink">{a.name}</span>
              <span className="text-ui-xs text-ink-muted">{a.email} · {a.whatsapp}</span>
              <span className="text-ui-xs text-ink-body">{a.experience}</span>
            </span>
          ),
          submitted: (a) => when(a.submittedAt),
          status: (a) => <AutoSubmitSelect name="status" value={a.status} options={STATUS} hidden={{ k: "app.status", target: a.id, ref: a.id }} label={`Status of ${a.name}`} />,
        }}
        actions={(a) => <CopyButton value={firstMessage(a.name)} label={`first message to ${a.name}`} />}
      />
    </AdminShell>
  );
}
