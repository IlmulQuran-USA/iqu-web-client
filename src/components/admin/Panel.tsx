import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Detail panels (spec §6.3 Drawer / detail; the live student page's cards):
 * a titled section, facts as a definition list (system facts, never disabled
 * inputs: ReadOnlyFact treatment, spec §7C.3), KPI cards and a simple,
 * accessible bar chart with a "View as table" fallback (no client code).
 */

export function Panel({ title, children, actions, className, id }: { title: string; children: ReactNode; actions?: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id ? `${id}-title` : undefined} id={id} className={cn("rounded-card border border-rule p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id={id ? `${id}-title` : undefined} className="font-display text-heading-md text-ink">
          {title}
        </h2>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Facts({ items, columns = 2 }: { items: [string, ReactNode][]; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-3")}>
      {items.map(([label, value]) => (
        <div key={label} className="rounded-input bg-surface-2 px-3 py-2">
          <dt className="text-ui-xs text-ink-muted">{label}</dt>
          <dd className="mt-0.5 text-ui [overflow-wrap:anywhere] text-ink">{value === null || value === undefined || value === "" ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Kpis({ items }: { items: { label: string; value: ReactNode; note?: string; tone?: "danger" }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {items.map((k) => (
        <div key={k.label} className="rounded-card bg-surface p-4">
          <dt className="text-ui text-ink-muted">{k.label}</dt>
          <dd className={cn("mt-1 font-display text-heading-lg tabular-nums", k.tone === "danger" ? "text-danger" : "text-ink")}>{k.value}</dd>
          {k.note ? <dd className="text-ui-xs text-ink-muted">{k.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** A horizontal bar chart in plain HTML, with its numbers as a table under "View as table". */
export function Bars({ title, rows, format = (n) => String(n) }: { title: string; rows: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="space-y-3">
      <figcaption className="text-ui font-medium text-ink">{title}</figcaption>
      <ul aria-hidden="true" className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-ui-xs">
            <span className="truncate text-ink-muted">{r.label}</span>
            <span className="h-3 rounded-chip bg-surface">
              <span className="block h-3 rounded-chip bg-ink-body" style={{ width: `${(r.value / max) * 100}%` }} />
            </span>
            <span className="tabular-nums text-ink">{format(r.value)}</span>
          </li>
        ))}
      </ul>
      <details className="text-ui">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-link underline underline-offset-2">View as table</summary>
        <table className="mt-2 w-full text-left text-ui">
          <caption className="sr-only">{title}</caption>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-rule">
                <th scope="row" className="py-1.5 pr-4 font-normal text-ink-body">
                  {r.label}
                </th>
                <td className="py-1.5 text-right tabular-nums text-ink">{format(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-display-md font-medium text-ink">{title}</h1>
        {lead ? <p className="mt-2 max-w-measure text-body text-ink-body">{lead}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
