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

const none: Facts = { connected: [], extraApps: 0, noted: 1, shared: false, trackers: 0, stems: [] };
const STEMS = ["google", "hubspot", "instagram", "klaviyo", "shopify", "strava"];

Deno.test("about.md is read for kind, people, tools and wants", () => {
  const about = parseAbout(ABOUT);
  assert.equal(about.kind, "both");
  assert.deepEqual(about.people, ["Priya", "Sam"]);
  assert.deepEqual(about.tools, ["Shopify", "Klaviyo"]);
  assert.match(about.wants, /dashboard/);
  assert.deepEqual(parseAbout("Not filled in yet."), { name: undefined, kind: undefined, group: undefined, people: [], tools: [], wants: "", shares: false });
});

Deno.test("a team owner at a work site gets connect and invite first, then the steps for everyone", () => {
  const steps = pickSteps(parseAbout(ABOUT.replace("Mostly work: a small shop, plus the family calendar.", "Work.")), { name: "dana", team: true, owner: true }, STEMS);
  assert.deepEqual(steps.map((step) => step.id), ["connect", "invite", "phone", "change", "share", "gallery"]);
  assert.equal(steps[1].title, "Invite Priya");
  assert.equal(steps[0].more?.href, "/connections");
});

Deno.test("a solo life owner gets tracking and connect for a named service, no invite and no share", () => {
  const about = parseAbout("## What this site is for\nEveryday life, not work.\n## People\nJust Sam.\n## Tools they use\n- Strava (workouts)\n- Paper journal\n## What they want first\nHabit tracking with streaks.");
  assert.equal(about.kind, "life");
  assert.equal(about.group, "solo");
  const steps = pickSteps(about, { name: "sam", team: false, owner: true }, STEMS);
  assert.deepEqual(steps.map((step) => step.id), ["connect", "track", "phone", "change", "gallery"]);
  assert.equal(steps[0].title, "Connect Strava");
  assert.equal(steps.at(-1)?.link, "/gallery?kind=life&people=solo");
});

Deno.test("Everyday life, not work reads as life and paper tools are not connected", () => {
  const about = parseAbout("## What this site is for\n- Everyday life, not work. Mainly the garden.\n## Tools they use\n- Paper journal\n- Phone photo app\n- Weather app");
  assert.equal(about.kind, "life");
  assert.equal(pickSteps(about, { name: "ingrid", team: false, owner: true }, STEMS).some((step) => step.id === "connect"), false);
});

Deno.test("a service the first request names is connected even without a platform file", () => {
  const about = parseAbout("## What this site is for\nLife with school.\n## Tools they use\n- Canvas (deadlines)\n- Google Docs (notes)\n## What they want first\nA this-week view, pulled from Canvas later.");
  assert.equal(pickSteps(about, { name: "leo", team: false, owner: true }, STEMS)[0].title, "Connect Canvas");
});

Deno.test("tool names lose brackets and notes", () => {
  const about = parseAbout("## Tools they use\n- Etsy (prints, most online sales)\n- Instagram and TikTok - where people find me\n- Shopify (store and discount codes)");
  assert.deepEqual(about.tools, ["Etsy", "Instagram", "TikTok", "Shopify"]);
});

Deno.test("named family on a personal site get an Add step through people", () => {
  const about = parseAbout("## What this site is for\nEveryday family life.\n## People\n- Priya: owns the site.\n- Dev: Priya's partner, uses it too.\n- Anika (12): swim.\n## Tools they use\n- Google Calendar");
  assert.deepEqual(about.people, ["Priya", "Dev", "Anika"]);
  assert.equal(about.group, "family");
  const steps = pickSteps(about, { name: "Priya", team: false, owner: true }, STEMS);
  const add = steps.find((step) => step.id === "people");
  assert.equal(add?.title, "Add Dev and 1 more");
  assert.match(add?.ask ?? "", /Dev, Anika.*people\.md/);
  assert.equal(steps.some((step) => step.id === "invite"), false);
  assert.equal(steps[0].title, "Connect Google Calendar");
});

Deno.test("a team site invites the first named teammate; a team on a personal site is asked to add its people", () => {
  const text = "## People\n- Maya (owner)\n- Priya (cofounder)\n";
  assert.equal(pickSteps(parseAbout(text), { name: "Maya", team: true, owner: true }).find((step) => step.id === "invite")?.title, "Invite Priya");
  assert.equal(pickSteps(parseAbout(text), { name: "Maya", team: false, owner: true }).find((step) => step.id === "people")?.title, "Add Priya");
  assert.equal(pickSteps(parseAbout("## People\nHer two cleaners, names not given yet\n- About 40 clients"), { name: "Rosa", team: false, owner: true }).find((step) => step.id === "people")?.title, "Add your people");
});

Deno.test("a study group or a band is a team, a husband who only eats the tomatoes is not", () => {
  assert.equal(parseAbout("## People\nLeo is the main user. A study group sometimes uses the site.").group, "team");
  assert.equal(parseAbout("## People\n- Just Ingrid. Her husband enjoys the tomatoes.").group, "solo");
  assert.equal(parseAbout("## People\nMostly just Jonas. Clients peek at their piece.").group, "solo");
});

Deno.test("share shows for a solo owner only when the notes mention sharing", () => {
  const solo = { name: "nat", team: false, owner: true };
  assert.equal(pickSteps(parseAbout("## People\nJust Nat. Nobody else looks."), solo).some((step) => step.id === "share"), false);
  assert.equal(pickSteps(parseAbout("## What this site is for\nA public gallery.\n## People\nJust Jonas."), solo).some((step) => step.id === "share"), true);
});

Deno.test("everyone gets the gallery link last, filtered to kind and people", () => {
  const steps = pickSteps(parseAbout(ABOUT), { name: "dana", team: true, owner: true });
  assert.equal(steps.at(-1)?.id, "gallery");
  assert.equal(steps.at(-1)?.link, "/gallery?people=family");
  assert.equal(pickSteps(parseAbout("## What this site is for\nWork.\n## People\n- Maya\n- Priya (cofounder)"), { name: "Maya", team: true, owner: true }).at(-1)?.link, "/gallery?kind=work&people=team");
  assert.equal(pickSteps(parseAbout("Not filled in yet."), { name: "x", team: false, owner: true }).at(-1)?.link, "/gallery");
});

Deno.test("ticks come from what the site shows, or from the member's own Done", () => {
  const about = parseAbout(ABOUT);
  const steps = Object.fromEntries(["connect", "invite", "dashboard", "share", "phone"].map((id) => [id, { id, title: "", hint: "" }]));
  assert.equal(done(steps.connect, none, new Set(), about), false);
  assert.equal(done(steps.connect, { ...none, connected: ["shopify-admin"] }, new Set(), about), true);
  assert.equal(done(steps.invite, { ...none, noted: 2 }, new Set(), about), true);
  assert.equal(done(steps.dashboard, { ...none, extraApps: 1 }, new Set(), about), true);
  const track = { id: "track", title: "", hint: "" };
  assert.equal(done(track, { ...none, extraApps: 2 }, new Set(), about), false);
  assert.equal(done(track, { ...none, extraApps: 2, trackers: 1 }, new Set(), about), true);
  assert.equal(done({ id: "connect", tool: "Canvas", title: "", hint: "" }, { ...none, connected: ["canvas-token"] }, new Set(), about), true);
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

const STARTUP = `# About the owner

## Who
Maya. Runs a skincare brand with three teammates (cofounders, roughly), who will all use this site. Prefers to be called Maya.

## What this site is for
Mostly work. First, organizing the brand ambassador program: tracking each ambassador's discount code and the orders and revenue it brings in, then applications.

## People
- Maya (owner)
- Three teammates, who will use the site too
- Brand ambassadors: people approved to promote the brand and send content.

## Tools they use
- Shopify (source of truth for orders)
- Google Sheets

## What they want first
Stop the monthly half-day of tracking discount codes and sales by hand, pulled from Shopify automatically.
`;

Deno.test("the owner never gets a step to add herself", () => {
  const about = parseAbout(STARTUP);
  assert.equal(about.name, "Maya");
  assert.deepEqual(about.people, []);
  const steps = pickSteps(about, { name: "gabe", email: "gabe@example.com", team: false, owner: true }, STEMS);
  const people = steps.find((step) => step.id === "people");
  assert.equal(people?.title, "Add your people");
  assert.doesNotMatch(JSON.stringify(steps), /Maya/);
});

Deno.test("the signed-in member's own name or email is skipped, others are named", () => {
  const about = parseAbout("## Who\nDana.\n## People\n- Dana\n- Priya - runs the program\n- Sam (my partner)\n- Jo");
  assert.equal(about.name, "Dana");
  const steps = pickSteps(about, { name: "jo", email: "jo@x.com", team: false, owner: true }, STEMS);
  assert.equal(steps.find((step) => step.id === "people")?.title, "Add Priya and 1 more");
  assert.match(steps.find((step) => step.id === "people")!.ask!, /^Add Priya, Sam as/);
});
