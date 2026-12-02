import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { FeedbackForm } from "@/components/family/LearnerForms";
import { MoreLink, PageHead, PreviewNote } from "@/components/family/ui";

/*
 * /s/feedback (spec §7D.3; plan §4.2): considered feedback for our team,
 * text and an optional file. It shows on the admin's Feedback page with her
 * name. A question that needs an answer goes to Messages instead.
 */

export const instant = false;
export const metadata = learnerMeta("Feedback", "/s/feedback", "Tell our team what is working and what could be better.");

export default async function FeedbackPage() {
  const ctx = await learnerContext("/s/feedback");
  return (
    <FamilyShell ctx={ctx} title="Feedback" current="/s/feedback">
      <div className="max-w-form space-y-6">
        <PageHead title="Feedback" lead="Tell us what is working and what could be better: your classes, the portal, anything. Our team reads every message." />
        {ctx.preview ? <PreviewNote>Preview: your feedback reaches the admin’s Feedback page in this preview. Nothing is emailed.</PreviewNote> : null}
        <FeedbackForm preview={ctx.preview} />
        <p className="text-ui text-ink-body">
          Need an answer?{" "}
          <MoreLink href="/s/messages/new" className="align-middle">
            Send our team a message
          </MoreLink>
        </p>
      </div>
    </FamilyShell>
  );
}
