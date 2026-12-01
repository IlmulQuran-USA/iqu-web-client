import { ActionDialog } from "@/components/admin/ActionDialog";
import { Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { courseById } from "@/content/pricing";

/*
 * /a/instructors (spec §7D.6, wireframe A5): the teaching team as the portal
 * sees them: students, courses, the Zoom account their classes run on, and
 * status. A teacher without a linked Zoom account cannot be identified by
 * the Zoom webhooks, so their attendance can't be measured: said plainly,
 * with Link Zoom account. Times are Dhaka (BST, UTC+6).
 */

export const instant = false;
export const metadata = adminMeta("Instructors", "/a/instructors");

const ACCOUNTS = ["classroom-1", "classroom-2", "classroom-3", "classroom-4"];

export default async function InstructorsPage() {
  const ctx = await adminContext("/a/instructors");
  const s = ctx.snap;
  return (
    <AdminShell ctx={ctx} title="Instructors" current="/a/instructors">
      <PageHeader title="Instructors" lead="Who teaches whom, and the Zoom account each teacher's classes run on. Teachers work in Dhaka time (BST)." />
      <div className="relative overflow-x-auto rounded-card border border-rule">
        <table className="w-full min-w-max text-left text-ui">
          <caption className="sr-only">Instructors, {s.teachers.length}</caption>
          <thead className="bg-surface-2 text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Teacher</th>
              <th scope="col" className="px-3 py-2 font-medium">Courses</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Students</th>
              <th scope="col" className="px-3 py-2 font-medium">Zoom account</th>
              <th scope="col" className="px-3 py-2 font-medium">Status</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {s.teachers.map((t) => {
              const students = s.students.filter((x) => x.teacherId === t.id && x.status === "active").length;
              return (
                <tr key={t.id} className="border-t border-rule align-top">
                  <td className="px-3 py-3">
                    <span className="font-medium text-ink">{t.name}</span>
                    <span className="block text-ui-xs text-ink-muted">{t.gender === "female" ? "Teaches sisters and children" : "Teaches brothers and children"}</span>
                  </td>
                  <td className="px-3 py-3 text-ink-body">{t.courses.map((c) => courseById(c).navLabel ?? courseById(c).label).join(", ") || "—"}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{students}</td>
                  <td className="px-3 py-3">
                    {t.zoomAccount ? (
                      <span className="text-ink-body">{t.zoomAccount}</span>
                    ) : (
                      <span className="flex max-w-60 flex-col gap-1 whitespace-normal">
                        <StatusChip status="warning" tone="warning" label="Not linked" />
                        <span className="text-ui-xs text-ink-muted">Webhooks cannot identify this teacher.</span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <StatusChip status={t.status === "active" ? "active" : "pending"} label={t.status === "active" ? "Active" : "Setup"} />
                  </td>
                  <td className="px-3 py-2">
                    <ActionDialog
                      trigger={t.zoomAccount ? "Change Zoom account" : "Link Zoom account"}
                      triggerVariant={t.zoomAccount ? "ghost" : "secondary"}
                      title={`Zoom account for ${t.name}`}
                      description="Classes on this account are matched to this teacher by the Zoom webhooks. Two teachers on one licence at the same time show as a licence conflict in Flags."
                      hidden={{ k: "teacher.zoom", teacherId: t.id, done: "Zoom account saved." }}
                      submit="Save"
                    >
                      <Field label="Zoom account">
                        <select name="account" defaultValue={t.zoomAccount ?? ""} className={inputClass}>
                          <option value="" disabled>
                            Choose an account
                          </option>
                          {ACCOUNTS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </ActionDialog>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-measure text-ui text-ink-muted">Adding and editing teachers arrives with the live teachers table; the public profiles stay in the site content until then.</p>
    </AdminShell>
  );
}
