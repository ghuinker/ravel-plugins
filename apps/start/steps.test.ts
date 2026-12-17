import assert from "node:assert/strict";
import { accessShared, readPersonal } from "./facts.ts";
import { parsePersonal } from "./personal.ts";
import { done, type Facts, parseAbout, pickSteps, refreshMessage, shouldWelcome, welcomeMessage } from "./steps.ts";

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
  assert.match(welcomeMessage("dana", "abc"), /about\/start\/abc\.json.*"round": 1/);
  const refresh = refreshMessage();
  assert.doesNotMatch(refresh, /[{}]|about\/start|json/i);
  assert.match(refresh, /apps\/start\/README\.md/);
  const readme = Deno.readTextFileSync(new URL("./README.md", import.meta.url));
  assert.match(readme, /Writing three more[\s\S]*about\/start\/<member id>\.json[\s\S]*round 2[\s\S]*exactly 3 steps/);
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

const file = (steps: unknown[], round: unknown = 1) => JSON.stringify({ round, steps });
const mine = [
  { id: "first-photos", title: "Add your first five photos", hint: "Your gallery is ready for them.", ask: "Help me add my first five photos to the gallery." },
  { id: "pick-a-cover", title: "Pick a cover photo", hint: "It shows on Home.", ask: "Help me pick a cover photo." },
  { id: "share-it", title: "Share your gallery", hint: "Send one link.", ask: "Show me how to share my gallery." },
];

Deno.test("a valid personal file keeps its round and steps in order", () => {
  const personal = parsePersonal(file(mine));
  assert.equal(personal?.round, 1);
  assert.deepEqual(personal?.steps.map((step) => step.id), ["first-photos", "pick-a-cover", "share-it"]);
  assert.equal(parsePersonal(file(mine, 2))?.round, 2);
});

Deno.test("a personal file that is not usable is undefined", () => {
  for (const text of ["", "nope", "[]", "null", "{}", file([]), file([{ id: "x" }]), file(mine, 3), file(mine, "1"), JSON.stringify({ round: 1, steps: "no" })]) {
    assert.equal(parsePersonal(text), undefined, text);
  }
});

Deno.test("malformed and duplicate personal steps are dropped, the rest stay", () => {
  const bad = [
    null,
    "text",
    { ...mine[0], id: "Has Caps" },
    { ...mine[0], id: "a".repeat(41) },
    { ...mine[0], id: "-lead" },
    { ...mine[0], title: " " },
    { ...mine[0], ask: 5 },
    mine[1],
    { ...mine[1], title: "Same id again" },
    mine[2],
  ];
  const personal = parsePersonal(file(bad));
  assert.deepEqual(personal?.steps.map((step) => step.id), ["pick-a-cover", "share-it"]);
  assert.equal(personal?.steps[0].title, "Pick a cover photo");
});

Deno.test("personal steps are trimmed, capped in length and limited to four", () => {
  const long = { id: "long", title: "  " + "t".repeat(200), hint: "h".repeat(300), ask: "a".repeat(900) };
  const personal = parsePersonal(file([long, ...mine, { ...mine[0], id: "fifth" }]));
  assert.equal(personal?.steps.length, 4);
  assert.equal(personal?.steps[0].title.length, 80);
  assert.equal(personal?.steps[0].hint.length, 140);
  assert.equal(personal?.steps[0].ask?.length, 600);
});

Deno.test("an unsafe member id reads no personal file", () => {
  for (const id of ["", "../about", "a/b", "short", "x".repeat(65)]) assert.equal(readPersonal(id), undefined);
});

const PERSONAL = parsePersonal(file(mine))!;
const ids = (steps: { id: string }[]) => steps.map((step) => step.id);

Deno.test("personal steps come first, marked and prefixed by round, with phone last", () => {
  const about = parseAbout("## Who\nIris.\n## What this site is for\nMy photography.\n## People\n- Just me");
  const steps = pickSteps(about, { name: "iris", team: false, owner: true }, STEMS, PERSONAL);
  assert.deepEqual(ids(steps), ["p1-first-photos", "p1-pick-a-cover", "p1-share-it", "phone"]);
  assert.ok(steps.slice(0, 3).every((step) => step.personal && step.ask));
  const second = pickSteps(about, { name: "iris", team: false, owner: true }, STEMS, parsePersonal(file(mine, 2)));
  assert.equal(second[0].id, "p2-first-photos");
});

Deno.test("an owner on a team site gets Invite between the personal steps and phone", () => {
  const about = parseAbout(ABOUT);
  const steps = pickSteps(about, { name: "dana", team: true, owner: true }, STEMS, PERSONAL);
  assert.deepEqual(ids(steps), ["p1-first-photos", "p1-pick-a-cover", "p1-share-it", "invite", "phone"]);
  const member = pickSteps(about, { name: "lee", team: true, owner: false }, STEMS, PERSONAL);
  assert.deepEqual(ids(member), ["p1-first-photos", "p1-pick-a-cover", "p1-share-it", "phone"]);
});

Deno.test("an owner with family on a personal site gets Add people between them and phone", () => {
  const about = parseAbout("## Who\nIris.\n## People\n- Sam (my partner)\n- the kids");
  const steps = pickSteps(about, { name: "iris", team: false, owner: true }, STEMS, PERSONAL);
  assert.deepEqual(ids(steps), ["p1-first-photos", "p1-pick-a-cover", "p1-share-it", "people", "phone"]);
});

Deno.test("personal steps never take their tick from the site's facts", () => {
  const about = parseAbout(ABOUT);
  const step = pickSteps(about, { name: "dana", team: true, owner: true }, STEMS, PERSONAL)[0];
  assert.equal(done(step, { ...none, extraApps: 3, shared: true, connected: ["shopify"] }, new Set(), about), false);
  assert.equal(done(step, none, new Set([step.id]), about), true);
});

Deno.test("without personal steps the card is the same rules as before", () => {
  const about = parseAbout(ABOUT);
  const who = { name: "dana", team: true, owner: true };
  assert.deepEqual(pickSteps(about, who, STEMS, undefined), pickSteps(about, who, STEMS));
  assert.deepEqual(ids(pickSteps(about, who, STEMS)), ["connect", "invite", "phone", "change", "share", "gallery"]);
});
