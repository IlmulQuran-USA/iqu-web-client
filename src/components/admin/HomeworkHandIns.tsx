import Link from "next/link";
import { when } from "@/components/admin/format";
import { AttachmentLine } from "@/components/family/ui";
import type { AdminSnapshot } from "@/data/contracts";
import { getData } from "@/data";

/*
 * Homework handed in by an adult learner, or by a parent for their child
 * (owner, 2 Dec 2026), labelled "Handed in by <name>": it comes to our team
 * like a message (answer 7), never to a teacher inbox. Shown in the
 * admin inbox (/a/messages, every family) and on the family's admin page
 * (/a/billing/families/[id], that family only). Newest first. The homework's
 * title is read through the progress contract (SOURCE PENDING); the answer
 * and its file come from the hand-in itself.
 */

export async function HomeworkHandIns({
  snap,
  familyId,
  preview,
}: {
  snap: AdminSnapshot;
  familyId?: string;
  preview: boolean;
}) {
  const items = snap.homework
    .filter((h) => !familyId || h.familyId === familyId)
    .sort((a, b) => b.at.localeCompare(a.at));
  if (items.length === 0)
    return <p className="text-ui text-ink-muted">No homework handed in yet.</p>;

  const data = getData();
  const titles = new Map<string, string>();
  const all = await Promise.all(
    [...new Set(items.map((h) => h.studentId))].map((id) =>
      data.progress.forStudent(id),
    ),
  );
  for (const progress of all)
    progress?.homework.forEach((h) => titles.set(h.id, h.title));
  const student = (id: string) => snap.students.find((s) => s.id === id);

  return (
    <ul className="divide-y divide-rule">
      {items.map((h) => {
        const s = student(h.studentId);
        return (
          <li key={h.id} className="py-3 first:pt-0 last:pb-0">
            <p className="text-ui text-ink">
              <span className="font-medium">
                {s ? `${s.firstName} ${s.lastName}` : "Student"}
              </span>{" "}
              · {titles.get(h.homeworkId) ?? "Homework"}
            </p>
            <p className="text-ui-xs text-ink-muted">
              Handed in by {h.by.name}
              {h.by.role === "parent" ? " (parent)" : ""} · {when(h.at)}
            </p>
            {h.text ? (
              <p className="mt-1 max-w-prose text-body break-words whitespace-pre-wrap text-ink">
                {h.text}
              </p>
            ) : null}
            <AttachmentLine file={h.file} preview={preview} />
            {familyId ? null : (
              <Link
                href={`/a/billing/families/${h.familyId}#homework`}
                className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2"
              >
                Family page
                <span className="sr-only">
                  {" "}
                  for {s ? `${s.firstName} ${s.lastName}` : "this student"}
                </span>
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
