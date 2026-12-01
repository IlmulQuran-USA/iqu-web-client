import { DataTable } from "@/components/admin/DataTable";
import { day } from "@/components/admin/format";
import type { AdminSnapshot } from "@/data";
import type { Params, TableDef } from "@/lib/admin/tables";
import { rangeOf, type ReportRow } from "@/lib/admin/tables-more";

/*
 * The student and teacher reports (spec §7D.6): a period (this month, the
 * last 7 days or custom dates) and a row per person, from the Zoom-measured
 * sessions. The custom dates sit inside the table's filter form, so the
 * export carries them (exports follow the visible filters).
 */
export function ReportTable({ def, snap, params, basePath }: { def: TableDef<ReportRow>; snap: AdminSnapshot; params: Params; basePath: string }) {
  const r = rangeOf(snap, params);
  return (
    <>
      <p className="mb-4 text-ui text-ink-muted">
        {day(r.from)} to {day(r.to)} (dates in Central Time). Sick and approved leave are not held against attendance; classes not held and teacher no-shows are left out of it.
      </p>
      <DataTable
        def={def}
        snap={snap}
        params={params}
        basePath={basePath}
        keep={["from", "to"]}
        empty="No classes in this period."
        render={{ percent: (x) => (x.percent === "" ? "—" : `${x.percent}%`), overlap: (x) => (x.overlapPercent === "" ? "—" : `${x.overlapPercent}%`) }}
        toolbar={
          params.range === "custom" ? (
            <span className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-ui font-medium text-ink">
                From
                <input type="date" name="from" defaultValue={params.from ?? r.from} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink" />
              </label>
              <label className="flex flex-col gap-1 text-ui font-medium text-ink">
                To
                <input type="date" name="to" defaultValue={params.to ?? r.to} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink" />
              </label>
            </span>
          ) : null
        }
      />
    </>
  );
}
