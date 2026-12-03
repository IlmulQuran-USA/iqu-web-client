import { ArrowDown, ArrowUp, ChevronsUpDown, Download, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminSnapshot } from "@/data";
import { PAGE_SIZES, queryTable, type Params, type TableDef } from "@/lib/admin/tables";
import { cn } from "@/lib/cn";

/*
 * The admin data table (spec §6.3 DataTable; the live plugin's list pattern).
 * Server-rendered, no client code: search, filters and pills live in the URL
 * (a GET form, so it works without JavaScript); sortable headers are links
 * with aria-sort; 10/20/30 per page; "Showing a–b of n"; CSV and Excel
 * exports that carry the same URL (so they follow the visible filters);
 * designed empty state. On narrow screens the table scrolls inside its own
 * container, never the page.
 */

type Props<R> = {
  def: TableDef<R>;
  snap: AdminSnapshot;
  params: Params;
  basePath: string;
  /** Cell renderers by column key (links, chips, money); the export always uses the plain value. */
  render?: Partial<Record<string, (row: R) => ReactNode>>;
  /** Columns shown on screen (the export keeps all of them). */
  show?: string[];
  rowHref?: (row: R) => string;
  /** Extra cells at the end (row actions). */
  actions?: (row: R) => ReactNode;
  /**
   * A checkbox per row, posted with this name to `selection.action`. With several selections, each row takes the
   * first one it is eligible for (the live billing list: "Not set up" rows tick for links, rows on billing for email),
   * and `value` picks what the box posts (default: the row id).
   */
  selection?: Selection<R> | Selection<R>[];
  empty?: string;
  /** Hidden params the filter form must keep (e.g. the archived view). */
  keep?: string[];
  toolbar?: ReactNode;
  exportable?: boolean;
};

type Selection<R> = { name: string; action: string; label: string; method?: "get" | "post"; eligible?: (row: R) => boolean; value?: (row: R) => string; hint?: string };

const qs = (p: Params, patch: Params) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...p, ...patch })) if (v) u.set(k, v);
  const s = u.toString();
  return s ? `?${s}` : "";
};

export function DataTable<R>({ def, snap, params, basePath, render = {}, show, rowHref, actions, selection: sel, empty, keep = [], toolbar, exportable = true }: Props<R>) {
  const res = queryTable(def, snap, params);
  const selections = sel ? (Array.isArray(sel) ? sel : [sel]) : [];
  const selection = selections.length > 0;
  const formId = (i: number) => `table-${def.key}-selection${i ? `-${i}` : ""}`;
  const cols = def.columns.filter((c) => c.only !== "file" && (!show || show.includes(c.key)));
  const from = res.total ? (res.page - 1) * res.size + 1 : 0;
  const to = Math.min(res.total, res.page * res.size);
  const filtered = Boolean(params.q || def.filters.some((f) => params[f.key]) || (def.pills && params[def.pills.key]));
  const tableId = `table-${def.key}`;

  const table = (
    <div className="relative overflow-x-auto rounded-card border border-rule">
      <table id={tableId} className="w-full min-w-max border-collapse text-ui">
        <caption className="sr-only">
          {def.title}, {res.total} rows{filtered ? " (filtered)" : ""}
        </caption>
        <thead className="bg-surface-2 text-left">
          <tr>
            {selection ? (
              <th scope="col" className="w-11 px-3 py-2">
                <span className="sr-only">Select</span>
              </th>
            ) : null}
            {cols.map((c) => {
              const active = res.sortKey === c.key;
              const nextDir = active && res.dir === "asc" ? "desc" : "asc";
              const Icon = active ? (res.dir === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
              return (
                <th key={c.key} scope="col" aria-sort={active ? (res.dir === "asc" ? "ascending" : "descending") : undefined} className={cn("px-3 py-2 font-medium whitespace-nowrap text-ink-muted", c.numeric && "text-right")}>
                  {c.sortable ? (
                    <Link href={`${basePath}${qs(params, { sort: c.key, dir: nextDir, page: "" })}`} scroll={false} className="inline-flex min-h-11 min-w-11 items-center gap-1 hov:text-ink">
                      {c.label}
                      <Icon aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
                    </Link>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
            {actions ? (
              <th scope="col" className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {res.rows.map((row) => {
            const id = def.id(row);
            return (
              <tr key={id} className="border-t border-rule align-top hov:bg-surface-2/60">
                {selection ? (
                  <td className="px-3 py-1">
                    {(() => {
                      const i = selections.findIndex((x) => !x.eligible || x.eligible(row));
                      if (i < 0) return null;
                      const x = selections[i];
                      return (
                        <label className="flex size-11 items-center justify-center">
                          <input type="checkbox" name={x.name} value={x.value ? x.value(row) : id} form={formId(i)} className="size-4 accent-(--primary)" />
                          <span className="sr-only">{selections.length > 1 ? `Select ${id} for ${x.label.toLowerCase().replace(/ to selected$/, "")}` : `Select ${id}`}</span>
                        </label>
                      );
                    })()}
                  </td>
                ) : null}
                {cols.map((c, i) => {
                  const custom = render[c.key];
                  const content = custom ? custom(row) : (c.value(row, snap) ?? "");
                  return (
                    <td key={c.key} className={cn("px-3 py-2.5 text-ink-body", c.numeric && "text-right tabular-nums")}>
                      {i === 0 && rowHref ? (
                        <Link href={rowHref(row)} className="inline-flex min-h-11 items-center font-medium text-link underline-offset-2 hov:underline">
                          {content}
                        </Link>
                      ) : (
                        content
                      )}
                    </td>
                  );
                })}
                {actions ? <td className="px-3 py-1.5 whitespace-nowrap">{actions(row)}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
      {res.total === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-body text-ink-body">{filtered ? "Nothing matches these filters." : (empty ?? "Nothing here yet.")}</p>
          {filtered ? (
            <Link href={`${basePath}${qs({}, Object.fromEntries(keep.map((k) => [k, params[k]])))}`} className="mt-2 inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">
              Clear filters
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      {def.pills ? (
        <nav aria-label={`${def.pills.label} filter`}>
          <ul className="flex flex-wrap gap-2">
            {[{ value: "", label: "All" }, ...def.pills.options].map((o) => {
              const current = (params[def.pills!.key] ?? "") === o.value;
              const count = queryTable(def, snap, { ...params, [def.pills!.key]: o.value, page: "" }, { paged: false }).total;
              return (
                <li key={o.value || "all"}>
                  <Link
                    href={`${basePath}${qs(params, { [def.pills!.key]: o.value, page: "" })}`}
                    aria-current={current ? "true" : undefined}
                    scroll={false}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-2 rounded-button border px-3 text-ui",
                      current ? "border-accent-strong bg-tint font-medium text-ink" : "border-rule text-ink-body hov:bg-surface-2",
                    )}
                  >
                    {o.label}
                    <span className="tabular-nums text-ink-muted">{count}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <form method="get" action={basePath} className="flex flex-wrap items-end gap-3" role="search" aria-label={`Search and filter ${def.title.toLowerCase()}`}>
        {def.pills && params[def.pills.key] ? <input type="hidden" name={def.pills.key} value={params[def.pills.key]} /> : null}
        {keep.map((k) => (params[k] ? <input key={k} type="hidden" name={k} value={params[k]} /> : null))}
        {params.sort ? <input type="hidden" name="sort" value={params.sort} /> : null}
        {params.dir ? <input type="hidden" name="dir" value={params.dir} /> : null}
        {params.size ? <input type="hidden" name="size" value={params.size} /> : null}
        {def.search ? (
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-ui font-medium text-ink">
            Search
            <span className="relative">
              <Search aria-hidden="true" strokeWidth={1.5} className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <input type="search" name="q" defaultValue={params.q ?? ""} className="min-h-11 w-full rounded-input border border-field-border bg-paper py-2 pr-3 pl-9 text-body text-ink hov:border-ink" />
            </span>
          </label>
        ) : null}
        {def.filters.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-ui font-medium text-ink">
            {f.label}
            <select name={f.key} defaultValue={params[f.key] ?? ""} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
              <option value="">Any</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button type="submit" className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui font-medium text-ink hov:bg-ink/5">
          Apply
        </button>
        {filtered ? (
          <Link href={`${basePath}${qs({}, Object.fromEntries(keep.map((k) => [k, params[k]])))}`} className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">
            Clear
          </Link>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {toolbar}
          {exportable ? (
            <>
              <a href={`/a/export/${def.key}${qs(params, { page: "", size: "", format: "csv" })}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-button border border-rule px-3 text-ui text-ink hov:bg-surface-2">
                <Download aria-hidden="true" strokeWidth={1.5} className="size-4" />
                CSV
              </a>
              <a href={`/a/export/${def.key}${qs(params, { page: "", size: "", format: "xlsx" })}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-button border border-rule px-3 text-ui text-ink hov:bg-surface-2">
                <Download aria-hidden="true" strokeWidth={1.5} className="size-4" />
                Excel
              </a>
            </>
          ) : null}
        </div>
      </form>

      {selection ? (
        <div className="flex flex-wrap items-center gap-3">
          {selections.map((x, i) => (
            <form key={x.name + x.action} id={formId(i)} method={x.method ?? "get"} action={x.action}>
              <button
                type="submit"
                className={cn(
                  "inline-flex min-h-11 items-center rounded-button px-4 text-ui font-medium",
                  i === 0 ? "bg-primary text-paper hov:bg-primary-hover" : "border border-ink-body text-ink-body hov:bg-ink/6 act:bg-ink/12",
                )}
              >
                {x.label}
              </button>
            </form>
          ))}
          <span className="text-ui text-ink-muted">{selections[0].hint ?? "Tick the rows first (at most 25)."}</span>
        </div>
      ) : null}

      {table}

      <div className="flex flex-wrap items-center justify-between gap-3 text-ui text-ink-muted">
        <p aria-live="polite">
          Showing {from}–{to} of {res.total}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            Rows:
            {PAGE_SIZES.map((n) => (
              <Link key={n} href={`${basePath}${qs(params, { size: String(n), page: "" })}`} aria-current={res.size === n ? "true" : undefined} scroll={false} className={cn("inline-flex min-h-11 min-w-11 items-center justify-center rounded-button", res.size === n ? "font-medium text-ink underline underline-offset-4" : "hov:text-ink")}>
                {n}
              </Link>
            ))}
          </span>
          <nav aria-label="Pages" className="flex items-center gap-1">
            {res.page > 1 ? (
              <Link href={`${basePath}${qs(params, { page: String(res.page - 1) })}`} scroll={false} className="inline-flex min-h-11 items-center rounded-button px-3 text-ink hov:bg-surface-2">
                Previous
              </Link>
            ) : null}
            <span className="px-2">
              Page {res.page} of {res.pages}
            </span>
            {res.page < res.pages ? (
              <Link href={`${basePath}${qs(params, { page: String(res.page + 1) })}`} scroll={false} className="inline-flex min-h-11 items-center rounded-button px-3 text-ink hov:bg-surface-2">
                Next
              </Link>
            ) : null}
          </nav>
        </div>
      </div>
    </div>
  );
}
