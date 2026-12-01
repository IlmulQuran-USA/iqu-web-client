import Link from "next/link";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { HeroEditor } from "@/components/admin/HeroEditor";
import { PageHeader } from "@/components/admin/Panel";

/* /a/settings/home: the Home hero editor (PRODUCT decision 5). */

export const instant = false;
export const metadata = adminMeta("Home page hero", "/a/settings/home");

export default async function HomeHeroSettingsPage() {
  const ctx = await adminContext("/a/settings/home");
  return (
    <AdminShell ctx={ctx} title="Home page hero" current="/a/settings">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/settings" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Settings
        </Link>{" "}
        / Home page hero
      </nav>
      <PageHeader title="Home page hero" lead="The first thing families read. Keep it short and true." />
      <HeroEditor initial={ctx.snap.settings.homeHero} />
    </AdminShell>
  );
}
