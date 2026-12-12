import assert from "node:assert/strict";
import { accessShared } from "./facts.ts";
import { done, type Facts, parseAbout, pickSteps, shouldWelcome, welcomeMessage } from "./steps.ts";

const ABOUT = `# About the owner

## Who
Dana, call me Dana.

## What this site is for
Mostly work: a small shop, plus the family calendar.

## People
- Priya - runs the ambassador program
- Sam (my partner)

## Tools they use
- Shopify
- Klaviyo

## What they want first
A dashboard of this month's sales.

## Feel
Calm.
`;

const none: Facts = { connected: [], extraApps: 0, noted: 1, shared: false };

Deno.test("about.md is read for kind, people, tools and wants", () => {
  const about = parseAbout(ABOUT);
  assert.equal(about.kind, "both");
  assert.deepEqual(about.people, ["Priya", "Sam"]);
  assert.deepEqual(about.tools, ["Shopify", "Klaviyo"]);
  assert.match(about.wants, /dashboard/);
  assert.deepEqual(parseAbout("Not filled in yet."), { kind: undefined, people: [], tools: [], wants: "" });
});

Deno.test("a team owner at a work site gets connect and invite first, then the steps for everyone", () => {
  const steps = pickSteps(parseAbout(ABOUT.replace("Mostly work: a small shop, plus the family calendar.", "Work.")), { name: "dana", team: true, owner: true });
  assert.deepEqual(steps.map((step) => step.id), ["connect", "invite", "phone", "change", "share", "gallery"]);
  assert.equal(steps[1].title, "Invite Priya");
  assert.equal(steps[0].more?.href, "/connections");
});

Deno.test("a life site on a personal plan gets tracking, no invite and no connect", () => {
  const steps = pickSteps({ kind: "life", people: ["Mum"], tools: ["Strava"], wants: "habits" }, { name: "sam", team: false, owner: true });
  assert.deepEqual(steps.map((step) => step.id), ["track", "phone", "change", "share", "gallery"]);
});

Deno.test("everyone gets the gallery link last, however much else applies", () => {
  const steps = pickSteps(parseAbout(ABOUT), { name: "dana", team: true, owner: true });
  assert.equal(steps.at(-1)?.id, "gallery");
  assert.equal(steps.at(-1)?.link, "/gallery");
});

Deno.test("ticks come from what the site shows, or from the member's own Done", () => {
  const about = parseAbout(ABOUT);
  const steps = Object.fromEntries(["connect", "invite", "dashboard", "share", "phone"].map((id) => [id, { id, title: "", hint: "" }]));
  assert.equal(done(steps.connect, none, new Set(), about), false);
  assert.equal(done(steps.connect, { ...none, connected: ["shopify-admin"] }, new Set(), about), true);
  assert.equal(done(steps.invite, { ...none, noted: 2 }, new Set(), about), true);
  assert.equal(done(steps.dashboard, { ...none, extraApps: 1 }, new Set(), about), true);
  assert.equal(done(steps.share, { ...none, shared: true }, new Set(), about), true);
  assert.equal(done(steps.phone, none, new Set(["phone"]), about), true);
});

Deno.test("access shares a page only when it lists one beside the front page", () => {
  assert.equal(accessShared("export default app({ access: {}, ios: 1 });"), false);
  assert.equal(accessShared('export default app({\n  access: {\n    "/": "public",\n  },\n});'), false);
  assert.equal(accessShared('export default app({\n  access: {\n    "/": "public",\n    "/menu": "public",\n  },\n});'), true);
});

Deno.test("the welcome runs once, on a team site, after setup, for a member with no note", () => {
  const base = { member: true, team: true, setupDone: true, hasNote: false, welcomed: false };
  assert.equal(shouldWelcome(base), true);
  assert.equal(shouldWelcome({ ...base, team: false }), false);
  assert.equal(shouldWelcome({ ...base, setupDone: false }), false);
  assert.equal(shouldWelcome({ ...base, hasNote: true }), false);
  assert.equal(shouldWelcome({ ...base, welcomed: true }), false);
  assert.equal(shouldWelcome({ ...base, member: false }), false);
  assert.match(welcomeMessage("dana", "abc"), /^\[Ravel welcome\].*about\/people\/abc\.md/);
});
