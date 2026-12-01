import { notFound } from "next/navigation";
import { getData } from "@/data";
import { toCsv, toXlsx } from "@/lib/admin/export";
import { ALL_TABLES } from "@/lib/admin/registry";
import { exportRows } from "@/lib/admin/tables";
import { requireArea } from "@/lib/auth/viewer";

/*
 * /a/export/<table>?…the page's own filters…&format=csv|xlsx (portal Batch 2).
 * The same query as the page (src/lib/admin/tables.ts), without paging: an
 * export always holds exactly the rows the visible filters show. Admins only;
 * the export itself is logged as nothing changes (read only).
 */
export async function GET(request: Request, { params }: { params: Promise<{ table: string }> }) {
  await requireArea("a");
  const { table } = await params;
  const def = ALL_TABLES[table];
  if (!def) notFound();
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const snap = await getData().admin.snapshot();
  const all = exportRows(def, snap, query);
  // The live plugin caps the donations export at 5,000 rows.
  const header = all.header;
  const rows = table === "donations" ? all.rows.slice(0, 5000) : all.rows;
  const stamp = snap.anchor;
  if (url.searchParams.get("format") === "xlsx") {
    return new Response(toXlsx(header, rows, def.title) as BodyInit, {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="iqu-${def.key}-${stamp}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  }
  return new Response(toCsv(header, rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="iqu-${def.key}-${stamp}.csv"`, "cache-control": "no-store" },
  });
}
