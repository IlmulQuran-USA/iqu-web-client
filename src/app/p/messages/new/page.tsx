import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { MessageForm } from "@/components/family/MessageForms";
import { MoreLink, PageHead } from "@/components/family/ui";
import { shortDayIn, timeWithZone } from "@/components/portal/format";

/*
 * /p/messages/new: a message to our team (owner answer 7). Opened from a
 * child's page ("Report a problem" with a class, or "Message our team about
 * …"), it starts filled in: the child, and the class's day and time in the
 * family's zone. The child and the class are looked up in the family's own
 * view only. Nothing is sent by email in the preview.
 */

export const instant = false;
export const metadata = familyMeta("New message", "/p/messages/new");

export default async function NewMessagePage({ searchParams }: PageProps<"/p/messages/new">) {
  const sp = await searchParams;
  const ctx = await familyContext("/p/messages/new");
  const { view, zone } = ctx;
  const child = view.children.find((c) => c.id === sp.child);
  const session = child ? view.sessions.find((s) => s.id === sp.class && s.studentId === child.id) : undefined;
  let subject: string | undefined;
  let text: string | undefined;
  if (child && session) {
    const when = `${shortDayIn(new Date(session.startsAt), zone)} at ${timeWithZone(new Date(session.startsAt), zone)}`;
    subject = `Problem with the class on ${shortDayIn(new Date(session.startsAt), zone)}`;
    text = `About ${child.firstName}’s class on ${when} (${session.minutes} min): `;
  } else if (sp.topic === "billing") subject = "A question about fees";

  return (
    <FamilyShell ctx={ctx} title="New message" current="/p/messages">
      <div className="max-w-form space-y-6">
        <MoreLink href="/p/messages">All messages</MoreLink>
        <PageHead title={session ? "Report a problem" : "New message"} lead="It goes to our team, who reply within 2 working days and pass on anything your child’s teacher needs to know." />
        <MessageForm kids={view.children} child={child?.id} subject={subject} text={text} />
      </div>
    </FamilyShell>
  );
}
