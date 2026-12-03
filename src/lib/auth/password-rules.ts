/*
 * The password rules (plan frontend-portal-admin-plan.md §4.1 /signup: "live rules (8+ characters, a number, a
 * symbol) and strength meter"; spec §7D.2 "password with live strength meter and stated rules"). One source for the
 * sign-up form, the new-password form and the server actions, so what the page says is what the server checks.
 * Pure: shared by client and server.
 */

export type PasswordRule = { id: "length" | "number" | "symbol"; label: string; test: (pw: string) => boolean };

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const PASSWORD_RULES: readonly PasswordRule[] = [
  { id: "length", label: `At least ${PASSWORD_MIN} characters`, test: (pw) => pw.length >= PASSWORD_MIN },
  { id: "number", label: "A number", test: (pw) => /\d/.test(pw) },
  { id: "symbol", label: "A symbol, like ! # or ?", test: (pw) => /[^A-Za-z0-9\s]/.test(pw) },
];

export const passwordMeetsRules = (pw: string) => pw.length <= PASSWORD_MAX && PASSWORD_RULES.every((r) => r.test(pw));

/** The one message for a password that misses a rule (on blur and from the server). */
export function passwordProblem(pw: string): string | undefined {
  if (!pw) return "Choose a password.";
  if (pw.length > PASSWORD_MAX) return `Keep the password under ${PASSWORD_MAX} characters.`;
  const missing = PASSWORD_RULES.filter((r) => !r.test(pw)).map((r) => r.label.toLowerCase());
  return missing.length ? `The password needs ${missing.join(", ")}.` : undefined;
}

export type Strength = { score: 0 | 1 | 2 | 3; label: "Too weak" | "Weak" | "Good" | "Strong" };

/**
 * The meter. Below the rules it is "Too weak" whatever else is true; meeting them is "Weak"
 * to "Strong" by length and by mixing upper and lower case. A hint, never a gate beyond the rules.
 */
export function passwordStrength(pw: string): Strength {
  if (!passwordMeetsRules(pw)) return { score: 0, label: "Too weak" };
  let points = 0;
  if (pw.length >= 12) points++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) points++;
  if (pw.length >= 16) points++;
  return points >= 2 ? { score: 3, label: "Strong" } : points === 1 ? { score: 2, label: "Good" } : { score: 1, label: "Weak" };
}
