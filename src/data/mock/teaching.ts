import type { Student } from "../contracts/people.ts";
import type { TeacherClass, TeacherStudent, TeachingRepo } from "../contracts/teaching.ts";
import { levelFor } from "./admin.ts";
import type { Dataset } from "./build.ts";

/*
 * The teacher's view over the mock data set (portal Batch 5). Built from the
 * students whose teacher is this teacher and the classes they have together;
 * every other field (family, billing, contact, Zoom minutes) is dropped here,
 * not in the page.
 */

const ORDER = { monthly: 0, weekend: 1, summer: 2 } as const;

function toTeacherStudent(s: Student): TeacherStudent {
  return {
    id: s.id,
    firstName: s.firstName,
    lastName: s.lastName,
    age: s.age,
    adult: s.adult,
    program: s.program,
    courseId: s.courseId,
    group: s.group,
    level: s.program === "monthly" ? levelFor(s.courseId) : null,
    daysPerWeek: s.daysPerWeek,
    minutes: s.minutes,
    zone: s.zone,
  };
}

export function createMockTeaching(data: () => Dataset, clock: () => Date): TeachingRepo {
  const mine = (teacherId: string) =>
    data()
      .students.filter((s) => s.teacherId === teacherId && s.status === "active")
      .sort((a, b) => ORDER[a.program] - ORDER[b.program] || a.firstName.localeCompare(b.firstName));

  return {
    async view(teacherId, from, to) {
      const t = data().teachers.find((x) => x.id === teacherId);
      if (!t) return null;
      const students = mine(teacherId);
      const ids = new Set(students.map((s) => s.id));
      const classes: TeacherClass[] = data()
        .sessions.filter((c) => c.teacherId === teacherId && ids.has(c.studentId) && c.startsAt >= from.toISOString() && c.startsAt < to.toISOString())
        .map((c) => ({ id: c.id, studentId: c.studentId, courseId: c.courseId, startsAt: c.startsAt, minutes: c.minutes, kind: c.kind, state: c.state, status: c.status }));
      return {
        now: clock().toISOString(),
        teacher: { id: t.id, name: t.name, zone: t.zone, courses: t.courses },
        students: students.map(toTeacherStudent),
        classes,
      };
    },
    async student(teacherId, studentId) {
      const s = mine(teacherId).find((x) => x.id === studentId);
      return s ? toTeacherStudent(s) : null;
    },
  };
}
