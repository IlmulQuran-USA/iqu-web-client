import Link from "next/link";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { ImportFlow } from "@/components/admin/ImportFlow";
import { PageHeader } from "@/components/admin/Panel";
import { COLUMNS, sampleCsv } from "@/lib/server/import/students";

/*
 * /a/billing/import (live plugin P12): bulk import of current students,
 * through the P5 parser and validator. The columns and their rules are
 * listed under the form, from the same table the checker uses.
 */

export const instant = false;
export const metadata = adminMeta("Import students", "/a/billing/import");

export default async function ImportPage() {
  const ctx = await adminContext("/a/billing/import");
  const sample = `data:text/csv;charset=utf-8,${encodeURIComponent(sampleCsv())}`;
  return (
    <AdminShell ctx={ctx} title="Import students" current="/a/billing">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Student billing
        </Link>{" "}
        / Import
      </nav>
      <PageHeader title="Import students" lead="Add many current students from a spreadsheet. Nothing is saved until you check the file and press Import. Imported students are existing students: no free month." />
      <ImportFlow sample={sample} preview={ctx.preview} />
      <details className="mt-8 rounded-card border border-rule p-5">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-display text-heading-md text-ink">The columns ({COLUMNS.length}; {COLUMNS.filter((c) => c[1]).length} required)</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-max text-left text-ui">
            <caption className="sr-only">Import columns</caption>
            <thead className="text-ink-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Column</th>
                <th scope="col" className="py-2 pr-4 font-medium">Required</th>
                <th scope="col" className="py-2 font-medium">What to put</th>
              </tr>
            </thead>
            <tbody>
              {COLUMNS.map(([name, required, help]) => (
                <tr key={name} className="border-t border-rule align-top">
                  <th scope="row" className="py-2 pr-4 font-medium text-ink">{name}</th>
                  <td className="py-2 pr-4">{required ? "Yes" : "No"}</td>
                  <td className="max-w-measure py-2 whitespace-normal text-ink-body">{help}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </AdminShell>
  );
}
