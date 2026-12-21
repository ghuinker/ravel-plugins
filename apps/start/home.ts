import { action, argText } from "@ravel/action.ts";
import { clientScript, styles } from "@ravel/client.ts";
import { component } from "@ravel/component.ts";
import { html } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import { people } from "@ravel/people.ts";
import type { Ctx, Person } from "@ravel/types.ts";
import { homeCard, type HomeCard } from "@app/home/api.ts";
import { noteExists, readAboutText, readFacts, readPersonal, setupDone } from "./facts.ts";
import { has, mark, started, ticked } from "./state.ts";
import { done, parseAbout, pickSteps, refreshMessage, shouldWelcome, type Step, welcomeMessage } from "./steps.ts";

const TAP = "ravel.haptic('tap')";
const STEP_ID = /^[a-z][a-z0-9-]{0,47}$/;

const OPEN = (ctx: Ctx, text: string) =>
  `${TAP}; $chatOpen = true; const id = ${ctx.client === "ios" ? "ravelChat.ask('')" : "ravelChat.newTab()"}; ravelChat.send(id, ${JSON.stringify(text)}); setTimeout(() => document.querySelector('#claude-panel ravel-chat')?.focus(), 50)`;

const INVITE = `el.disabled = true; fetch('/_team/invites', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j) => { const out = document.getElementById('st-invite'); out.textContent = j.url || j.message || 'Could not make a link.'; out.hidden = false; el.disabled = false })`;

const memberOf = (ctx: Ctx) => (ctx.person?.member ? ctx.person : null);
/** A team site has more than one member; a site with one person (or no people list) is solo. */
export async function teamSite(list: () => Promise<Pick<Person, "member">[]> = people.list): Promise<boolean> {
  return (await list().catch(() => [])).filter((person) => person.member).length > 1;
}

/** What the card shows this member: the steps and what the site says about them. */
async function cardOf(ctx: Ctx, member: Person) {
  const about = parseAbout(readAboutText());
  const facts = await readFacts();
  const personal = readPersonal(member.id);
  const steps = pickSteps(about, { name: member.name, email: member.email, team: await teamSite(), owner: member.admin }, facts.stems, personal);
  return { about, facts, steps, personal };
}

/** The button on a step: chat, link, invite link or nothing. */
function open(ctx: Ctx, step: Step) {
  if (step.ask) return html`data-on:click="${OPEN(ctx, step.ask)}"`;
  return html``;
}

function row(ctx: Ctx, step: Step, ok: boolean, begun = false) {
  const tick = html`<span class="st-tick" data-done="${ok ? "1" : begun ? "s" : "0"}" aria-hidden="true"></span>`;
  const text = html`<span class="st-text"><b>${step.title}</b><small>${step.hint}</small></span>`;
  const finish = (step.manual || step.personal) && !ok ? html`<button type="button" class="st-done" data-on:click="${TAP}; ${action(ctx, "tick", { step: step.id })}">Done</button>` : "";
  if (step.link) return html`<li class="st-step"><a class="st-go" href="${step.link}" data-on:click="${TAP}">${tick}${text}</a></li>`;
  if (step.invite) return html`<li class="st-step"><button type="button" class="st-go" data-on:click="${TAP}; ${INVITE}">${tick}${text}</button><code id="st-invite" class="st-link" hidden></code>${ok ? "" : html`<small class="st-note">For a business, we recommend Claude Team: the company manages the accounts, and Anthropic's commercial terms cover its data.</small>`}</li>`;
  const begin = step.personal && !ok && !begun ? html`data-on:click="${OPEN(ctx, step.ask ?? "")}; ${action(ctx, "start", { step: step.id })}"` : open(ctx, step);
  return html`<li class="st-step"><button type="button" class="st-go" ${begin}>${tick}${text}</button>${finish}${step.more ? html`<a class="st-more" href="${step.more.href}" data-on:click="${TAP}">${step.more.label}</a>` : ""}</li>`;
}

/** Offered once every personal step of round 1 is finished. */
function refreshRow(ctx: Ctx) {
  const text = html`<span class="st-text"><b>Show me three more</b><small>Based on what you've built and used.</small></span>`;
  return html`<li class="st-step"><button type="button" class="st-go" data-on:click="${OPEN(ctx, refreshMessage())}"><span class="st-tick" data-done="0" aria-hidden="true"></span>${text}</button></li>`;
}

/** The Start here card: a few next steps for this member, ticked as the site shows them done. Draws nothing for visitors or once dismissed. */
export const StartCard = component(async (ctx: Ctx) => {
  const member = memberOf(ctx);
  if (!member || has(member.id, "dismissed")) return html``;
  const { about, facts, steps, personal } = await cardOf(ctx, member);
  const manual = ticked(member.id);
  const begun = started(member.id);
  const marks = steps.map((step) => done(step, facts, manual, about));
  const left = marks.filter((ok) => !ok).length;
  const finished = personal?.round === 1 && steps.every((step, n) => !step.personal || marks[n]);
  const last = steps.findLastIndex((step) => step.personal);
  const rows = steps.flatMap((step, n) => [row(ctx, step, marks[n], begun.has(step.id)), ...(finished && n === last ? [refreshRow(ctx)] : [])]);
  const welcome = shouldWelcome({ member: true, team: await teamSite(), setupDone: setupDone(), hasNote: noteExists(member.id), welcomed: has(member.id, "welcomed") });
  const kick = welcome ? html`<div hidden data-init="${action(ctx, "welcomed")}; $chatOpen = true; startWelcome.run(${JSON.stringify(welcomeMessage(member.name, member.id))}, ${ctx.client === "ios" ? "ravelChat.ask('')" : "ravelChat.newTab()"})"></div>` : "";
  const body = html`<ol class="st-list">${rows}</ol>
    <button type="button" class="st-dismiss" data-on:click="${TAP}; ${action(ctx, "dismiss")}">Hide this card</button>${kick}`;
  return html`<div style="display:contents">${await clientScript(import.meta.resolve("./welcome.client.ts"))}${homeCard(Number(ctx.props.i ?? 0), "Start here", body, { count: left ? `${left} to go` : "All done" })}</div>`;
});

/** A step the member ticks off by hand; only a step on their card counts. */
export async function tick(ctx: Ctx) {
  const step = argText(ctx, "step");
  const member = memberOf(ctx);
  if (!member || !STEP_ID.test(step)) return;
  if ((await cardOf(ctx, member)).steps.some((shown) => shown.id === step)) mark(member.id, `done:${step}`, ctx.at);
}

/** A personal step the member opened. */
export async function start(ctx: Ctx) {
  const step = argText(ctx, "step");
  const member = memberOf(ctx);
  if (!member || !STEP_ID.test(step)) return;
  if ((await cardOf(ctx, member)).steps.some((shown) => shown.personal && shown.id === step)) mark(member.id, `started:${step}`, ctx.at);
}

export function dismiss(ctx: Ctx) {
  const member = memberOf(ctx);
  if (member) mark(member.id, "dismissed", ctx.at);
}

/** Written before the welcome chat opens, so a second tab sends nothing. */
export function welcomed(ctx: Ctx) {
  const member = memberOf(ctx);
  if (member) mark(member.id, "welcomed", ctx.at);
}

export const actions = { tick, start, dismiss, welcomed };

export const cards: HomeCard[] = [
  { id: "start", order: 5, size: 12, render: (_ctx, index) => html`${styles(import.meta.resolve("./home.css"))}${slot(ref(import.meta, "./home.StartCard"), { i: String(index) }, { skeleton: html`<section class="h2-card"></section>` })}` },
];
