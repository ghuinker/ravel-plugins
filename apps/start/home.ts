import { action, argText } from "@ravel/action.ts";
import { clientScript, styles } from "@ravel/client.ts";
import { component } from "@ravel/component.ts";
import { html } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { homeCard, type HomeCard } from "@app/home/api.ts";
import { noteExists, readAboutText, readFacts, setupDone } from "./facts.ts";
import { has, mark, ticked } from "./state.ts";
import { done, parseAbout, pickSteps, shouldWelcome, type Step, welcomeMessage } from "./steps.ts";

const TAP = "ravel.haptic('tap')";
const STEP_ID = /^[a-z]+$/;

const OPEN = (ctx: Ctx, text: string) =>
  `${TAP}; $chatOpen = true; const id = ${ctx.client === "ios" ? "ravelChat.ask('')" : "ravelChat.newTab()"}; ravelChat.send(id, ${JSON.stringify(text)}); setTimeout(() => document.querySelector('#claude-panel ravel-chat')?.focus(), 50)`;

const INVITE = `el.disabled = true; fetch('/_team/invites', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j) => { const out = document.getElementById('st-invite'); out.textContent = j.url || j.message || 'Could not make a link.'; out.hidden = false; el.disabled = false })`;

const memberOf = (ctx: Ctx) => ctx.member ?? null;
const teamSite = (ctx: Ctx) => (ctx.member?.sites.find((site) => site.current)?.seats ?? 0) > 1;

/** The button on a step: chat, link, invite link or nothing. */
function open(ctx: Ctx, step: Step) {
  if (step.ask) return html`data-on:click="${OPEN(ctx, step.ask)}"`;
  return html``;
}

function row(ctx: Ctx, step: Step, ok: boolean) {
  const tick = html`<span class="st-tick" data-done="${ok ? "1" : "0"}" aria-hidden="true"></span>`;
  const text = html`<span class="st-text"><b>${step.title}</b><small>${step.hint}</small></span>`;
  const manual = step.manual && !ok ? html`<button type="button" class="st-done" data-on:click="${TAP}; ${action(ctx, "tick", { step: step.id })}">Done</button>` : "";
  if (step.link) return html`<li class="st-step"><a class="st-go" href="${step.link}" data-on:click="${TAP}">${tick}${text}</a></li>`;
  if (step.invite) return html`<li class="st-step"><button type="button" class="st-go" data-on:click="${TAP}; ${INVITE}">${tick}${text}</button><code id="st-invite" class="st-link" hidden></code>${ok ? "" : html`<small class="st-note">For a business, we recommend Claude Team: the company manages the accounts, and Anthropic's commercial terms cover its data.</small>`}</li>`;
  return html`<li class="st-step"><button type="button" class="st-go" ${open(ctx, step)}>${tick}${text}</button>${manual}${step.more ? html`<a class="st-more" href="${step.more.href}" data-on:click="${TAP}">${step.more.label}</a>` : ""}</li>`;
}

/** The Start here card: a few next steps for this member, ticked as the site shows them done. Draws nothing for visitors or once dismissed. */
export const StartCard = component(async (ctx: Ctx) => {
  const member = memberOf(ctx);
  if (!member || has(member.id, "dismissed")) return html``;
  const about = parseAbout(readAboutText());
  const facts = await readFacts();
  const steps = pickSteps(about, { name: member.name, email: member.email, team: teamSite(ctx), owner: member.role === "owner" }, facts.stems);
  const manual = ticked(member.id);
  const marks = steps.map((step) => done(step, facts, manual, about));
  const left = marks.filter((ok) => !ok).length;
  const welcome = shouldWelcome({ member: true, team: teamSite(ctx), setupDone: setupDone(), hasNote: noteExists(member.id), welcomed: has(member.id, "welcomed") });
  const kick = welcome ? html`<div hidden data-init="${action(ctx, "welcomed")}; $chatOpen = true; startWelcome.run(${JSON.stringify(welcomeMessage(member.name, member.id))}, ${ctx.client === "ios" ? "ravelChat.ask('')" : "ravelChat.newTab()"})"></div>` : "";
  const body = html`<ol class="st-list">${steps.map((step, n) => row(ctx, step, marks[n]))}</ol>
    <button type="button" class="st-dismiss" data-on:click="${TAP}; ${action(ctx, "dismiss")}">Hide this card</button>${kick}`;
  return html`<div style="display:contents">${await clientScript(import.meta.resolve("./welcome.client.ts"))}${homeCard(Number(ctx.props.i ?? 0), "Start here", body, { count: left ? `${left} to go` : "All done" })}</div>`;
});

/** A step the member ticks off by hand. */
export function tick(ctx: Ctx) {
  const step = argText(ctx, "step");
  if (ctx.member && STEP_ID.test(step)) mark(ctx.member.id, `done:${step}`, ctx.at);
}

export function dismiss(ctx: Ctx) {
  if (ctx.member) mark(ctx.member.id, "dismissed", ctx.at);
}

/** Written before the welcome chat opens, so a second tab sends nothing. */
export function welcomed(ctx: Ctx) {
  if (ctx.member) mark(ctx.member.id, "welcomed", ctx.at);
}

export const actions = { tick, dismiss, welcomed };

export const cards: HomeCard[] = [
  { id: "start", order: 5, size: 12, render: (_ctx, index) => html`${styles(import.meta.resolve("./home.css"))}${slot(ref(import.meta, "./home.StartCard"), { i: String(index) }, { skeleton: html`<section class="h2-card"></section>` })}` },
];
