/* Loading state for every admin page: a quiet skeleton in the content's shape (no spinner, no layout jump). */
export default function AdminLoading() {
  return (
    <div className="mx-auto w-full max-w-300 px-4 py-8 sm:px-6 lg:px-8" aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading…</p>
      <div className="h-10 w-64 rounded-input bg-surface motion-safe:animate-pulse" />
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-card bg-surface motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="mt-8 space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-11 rounded-input bg-surface-2 motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  );
}
