import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { when } from "@/components/admin/format";
import { Kpis, PageHeader } from "@/components/admin/Panel";
import { waitlistTable } from "@/lib/admin/tables";

/*
 * /a/waitlist (live plugin P20): families outside the US and Canada who asked
 * to hear when classes open for them. Cards, search, country, program and
 * date filters, and a CSV that follows them. No delete (live parity).
 */

export const instant = false;
export const metadata = adminMeta("Waitlist", "/a/waitlist");

export default async function WaitlistPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/waitlist");
  const w = ctx.snap.waitlist;
  const ym = ctx.snap.anchor.slice(0, 7);
  const byCountry = new Map<string, number>();
  for (const x of w) byCountry.set(x.countryName, (byCountry.get(x.countryName) ?? 0) + 1);
  const top = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const byProgram = ["monthly", "weekend", "summer"].map((p) => `${p} ${w.filter((x) => x.program === p).length}`).join(" · ");
  return (
    <AdminShell ctx={ctx} title="Waitlist" current="/a/waitlist">
      <PageHeader title="Waitlist" lead="Families outside the US and Canada who asked to hear from us when classes open where they live." />
      <Kpis
        items={[
          { label: "On the waitlist", value: w.length },
          { label: "Joined this month", value: w.filter((x) => x.joinedAt.startsWith(ym)).length },
          { label: "Top countries", value: <span className="text-body">{top.map(([c, n]) => `${c} (${n})`).join(", ") || "—"}</span> },
          { label: "By program", value: <span className="text-body">{byProgram}</span> },
        ]}
      />
      <div className="mt-6">
        <DataTable def={waitlistTable} snap={ctx.snap} params={params} basePath="/a/waitlist" empty="Nobody is on the waitlist yet." render={{ joined: (x) => when(x.joinedAt) }} />
      </div>
    </AdminShell>
  );
}
