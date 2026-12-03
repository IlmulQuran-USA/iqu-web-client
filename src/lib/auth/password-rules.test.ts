import assert from "node:assert/strict";
import { test } from "node:test";
import { resetLinkClaims, signLink, verifyLink } from "../family/signed-link.ts";
import { passwordMeetsRules, passwordProblem, passwordStrength } from "./password-rules.ts";
import { markResetUsed, resetPageState, resetUsed } from "./reset-link.ts";

/* Sign-up and reset (W-AUTH-03/05, parity audit 3 Dec 2026). Dummy secrets only. */

test("password rules: 8 or more characters, a number and a symbol; the message names what is missing", () => {
  assert.equal(passwordMeetsRules("abcdefg1!"), true);
  assert.equal(passwordMeetsRules("abcdefgh!"), false);
  assert.equal(passwordMeetsRules("abc1!"), false);
  assert.equal(passwordProblem(""), "Choose a password.");
  assert.equal(passwordProblem("abcdefgh"), "The password needs a number, a symbol, like ! # or ?.");
  assert.equal(passwordProblem("abcdefg1!"), undefined);
  assert.match(passwordProblem("a1!".repeat(50)) ?? "", /under 128/);
});

test("strength: too weak below the rules, then weak, good and strong by length and mixed case", () => {
  assert.equal(passwordStrength("abc").label, "Too weak");
  assert.equal(passwordStrength("abcdefg1!").label, "Weak");
  assert.equal(passwordStrength("abcdefghij1!").label, "Good");
  assert.equal(passwordStrength("Abcdefghij1!").label, "Strong");
});

test("reset links: set new, expired, not valid, missing, and used once", async () => {
  const secret = "dummy-secret-for-reset-link-tests-0123456789";
  const now = Date.UTC(2026, 11, 3, 15, 0);
  const token = await signLink(resetLinkClaims("acc-parent", now), secret);
  const ok = await verifyLink(token, "password-reset", secret, now + 30 * 60_000);
  assert.equal(resetPageState(token, ok, false), "set");
  const late = await verifyLink(token, "password-reset", secret, now + 61 * 60_000);
  assert.equal(resetPageState(token, late, false), "expired");
  // A confirmation link is never a reset link.
  const other = await verifyLink(token, "week-confirm", secret, now);
  assert.equal(resetPageState(token, other, false), "invalid");
  assert.equal(resetPageState(null, null, false), "missing");
  assert.equal(resetUsed(token), false);
  assert.ok(ok.ok);
  markResetUsed(token, ok.claims.exp, now);
  assert.equal(resetUsed(token), true);
  assert.equal(resetPageState(token, ok, resetUsed(token)), "used");
});
