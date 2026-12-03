import Link from "next/link";
import { Search } from "lucide-react";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { PageHeader } from "@/components/admin/Panel";
import { globalSearch } from "@/lib/admin/search";

/*
 * /a/search (plan §4.5 shell, wireframe A0 "global search"): the results of the top bar's search box, by
 * kind, each linking to the page that holds it. A plain GET form: it works without client code, and the URL
 * can be shared with a colleague.
 */

export const metadata = adminMeta("Search", "/a/search");

export default async function SearchPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/search");
  const q = (params.q ?? "").trim().slice(0, 80);
  const { groups, total } = globalSearch(ctx.snap, q);
  return (
    <AdminShell ctx={ctx} title="Search" current="/a/search">
      <PageHeader title="Search" lead="Find a student, a family, a teacher or an enrolment by name, email, WhatsApp number or IQU number." />
      <form action="/a/search" role="search" className="flex max-w-form flex-wrap items-end gap-3">
        <label htmlFor="a-search-q" className="w-full text-ui font-medium text-ink">
          Search
        </label>
        <input
          id="a-search-q"
          name="q"
          type="search"
          defaultValue={q}
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          className="min-h-11 min-w-0 flex-1 rounded-input border border-field-border bg-paper px-3 py-2 text-body text-ink hov:border-ink"
        />
        <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-button border border-rule px-4 text-ui font-medium text-ink hov:bg-surface-2">
          <Search aria-hidden="true" strokeWidth={1.5} className="size-4" />
          Search
        </button>
      </form>

      <div aria-live="polite" className="mt-8">
        {q.length < 2 ? (
          <p className="text-body text-ink-muted">Type at least two letters, or four digits of a phone number.</p>
        ) : total === 0 ? (
          <p className="text-body text-ink-body">
            Nothing matches “{q}”. Check the spelling, or try the email address or the IQU number.
          </p>
        ) : (
          <>
            <p className="text-ui text-ink-muted">
              {total} {total === 1 ? "result" : "results"} for “{q}”
            </p>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              {groups.map((g) => (
                <section key={g.label} aria-labelledby={`hits-${g.label}`} className="rounded-card border border-rule p-5">
                  <h2 id={`hits-${g.label}`} className="font-display text-heading-md text-ink">
                    {g.label}
                  </h2>
                  <ul className="mt-3 divide-y divide-rule">
                    {g.hits.map((h) => (
                      <li key={`${h.kind}-${h.href}-${h.title}`} className="py-1">
                        <Link href={h.href} className="flex min-h-11 flex-col justify-center rounded-button py-1 underline-offset-2 hov:underline">
                          <span className="font-medium text-link">{h.title}</span>
                          <span className="text-ui-xs [overflow-wrap:anywhere] text-ink-muted">{h.detail}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {g.more ? <p className="mt-2 text-ui-xs text-ink-muted">{g.more} more: add a word to narrow the search.</p> : null}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
