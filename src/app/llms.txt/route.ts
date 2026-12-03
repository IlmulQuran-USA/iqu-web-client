import { llmsText } from "@/content/llms";
import { siteUrl } from "@/lib/site-env";

/** /llms.txt: a plain summary of the site for language models (src/content/llms.ts). Prerendered at build. */
export async function GET() {
  return new Response(llmsText(siteUrl().origin), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
