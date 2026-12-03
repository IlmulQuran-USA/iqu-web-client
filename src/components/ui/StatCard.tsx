/*
 * StatCard (spec §6.3): one figure and what it counts. A plain server component: the figure is text, so it
 * reads the same with or without JavaScript and to a screen reader. Use inside a <dl> (StatList).
 */

export function StatCard({ value, label }: { value: string; label: string }) {
  return (
    // The figure reads first on screen; in the DOM the term comes first, as a <dl> needs. justify-end keeps
    // both at the top of the column-reversed card when a neighbour's label runs longer.
    <div className="flex flex-col-reverse justify-end border-t border-ink pt-5">
      <dt className="mt-2 text-body text-pretty text-ink-body">{label}</dt>
      <dd className="font-display text-heading-xl font-medium text-ink tabular-nums md:text-display-md">{value}</dd>
    </div>
  );
}

export function StatList({ items, className = "" }: { items: readonly { value: string; label: string }[]; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4 ${className}`}>
      {items.map((s) => (
        <StatCard key={s.label} value={s.value} label={s.label} />
      ))}
    </dl>
  );
}
