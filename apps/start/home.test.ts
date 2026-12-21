import assert from "node:assert/strict";
import { teamSite } from "./home.ts";
import { parseAbout, pickSteps, shouldWelcome } from "./steps.ts";

const ABOUT = "## What this site is for\nWork.\n## People\n- Maya\n- Priya (cofounder)";
const people = (...members: boolean[]) => () => Promise.resolve(members.map((member) => ({ member })));

Deno.test("a one-person team is solo: no invite step, no welcome", async () => {
  const team = await teamSite(people(true));
  assert.equal(team, false);
  assert.equal(pickSteps(parseAbout(ABOUT), { name: "Maya", team, owner: true }).some((step) => step.id === "invite"), false);
  assert.equal(shouldWelcome({ member: true, team, setupDone: true, hasNote: false, welcomed: false }), false);
});

Deno.test("people outside the team do not make a team", async () => {
  assert.equal(await teamSite(people(true, false, false)), false);
});

Deno.test("a team with members invites the next person and welcomes", async () => {
  const team = await teamSite(people(true, true));
  assert.equal(team, true);
  assert.equal(pickSteps(parseAbout(ABOUT), { name: "Maya", team, owner: true }).find((step) => step.id === "invite")?.title, "Invite Priya");
  assert.equal(shouldWelcome({ member: true, team, setupDone: true, hasNote: false, welcomed: false }), true);
});

Deno.test("a failed people list counts as solo", async () => {
  assert.equal(await teamSite(() => Promise.reject(new Error("down"))), false);
});
