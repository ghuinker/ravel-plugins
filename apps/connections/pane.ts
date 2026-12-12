import { action, argText } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { badge, button } from "@ravel/ui/controls.ts";
import { leadIcon, row, group, sectionLabel } from "@ravel/ui/list.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { tile, tileGrid } from "@ravel/ui/tile.ts";
import type { SecretInfo } from "@ravel/secrets.ts";
import { secrets } from "@ravel/secrets.ts";
import { ask } from "./chat.ts";
import { connectAsk, groupOf, grouped, lastUsed, nameOf, platforms, reconnectAsk, statusOf, toolsFromAbout } from "./catalog.ts";
import { connectStems, listSecrets, readAbout, readServers, type ServerInfo } from "./facts.ts";

const FIELD = (text: string) => html`data-ask="${text}"`;

function secretRow(ctx: Ctx, info: SecretInfo, icon: "key" | "lock" | "mail") {
  const status = statusOf(info);
  const used = lastUsed(info);
  const name = nameOf(info);
  return html`<div data-ui="connection" data-key="${info.key}" class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
    ${leadIcon(icon, { filled: true })}
    <div class="min-w-0 flex-1 basis-40"><div class="${k.body} ${k.ink} font-medium">${name}</div>${used ? html`<div class="${k.small} ${k.mute}">Last used ${used}</div>` : ""}</div>
    <div class="ml-auto flex items-center gap-2">${badge({ label: status.label, tone: status.tone, size: "sm" })}
      <button type="button" ${FIELD(reconnectAsk(name))} data-on:click="${ask(ctx)}" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "outline", size: "sm", label: "Reconnect" })}</button>
      <button type="button" aria-label="Remove ${name}" data-on:click="confirm('Remove ${name.replaceAll("'", "")}? Claude will ask for it again if it needs it.') && (ravel.haptic('warning'), ${action(ctx, "remove", { key: info.key })})" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "outline", tone: "bad", size: "sm", label: "Remove" })}</button></div>
  </div>`;
}

function section(ctx: Ctx, title: string, rows: SecretInfo[], icon: "key" | "lock" | "mail") {
  if (!rows.length) return "";
  return html`<section data-section="${title}">${sectionLabel(title)}${group(rows.map((info) => secretRow(ctx, info, icon)))}</section>`;
}

function serverRows(list: ServerInfo[], secretList: SecretInfo[]) {
  return list.map((server) => {
    const secret = server.secret ? secretList.find((info) => info.key === server.secret) : undefined;
    const status = secret ? statusOf(secret) : { label: "No login needed", tone: "neutral" as const };
    return row({
      title: server.name,
      sub: server.remote ? server.host : "Runs inside your site",
      lead: leadIcon("code", { filled: true }),
      trail: badge({ label: status.label, tone: status.tone, size: "sm" }),
    });
  });
}

/** Everything the site is connected to: services, saved logins, email, Claude's tools, and tiles to connect more. */
export default async function Connections(ctx: Ctx) {
  if (!ctx.owner) return html``;
  const [list, servers] = await Promise.all([listSecrets(), readServers()]);
  const groups = grouped(list);
  const connected = list.filter((info) => groupOf(info.key) === "services" && info.status === "saved").map((info) => info.key);
  const tiles = platforms(connectStems(), toolsFromAbout(readAbout()), connected);
  const empty = !groups.services.length && !groups.logins.length && !groups.email.length;
  return html`<div data-ui="connections" class="flex flex-col gap-5">
    ${empty ? emptyCard({ title: "Nothing connected yet", text: "Connecting lets Ravel read from the services you use, like a store or a CRM, and build pages from them. Pick one below.", icon: "link" }) : ""}
    ${section(ctx, "Services", groups.services, "key")}
    ${section(ctx, "Saved logins", groups.logins, "lock")}
    ${section(ctx, "Email", groups.email, "mail")}
    ${servers.length ? html`<section data-section="Claude's tools">${sectionLabel("Claude's tools")}${group(serverRows(servers, list))}</section>` : ""}
    <section data-section="Connect something new">
      ${sectionLabel("Connect something new")}
      ${tileGrid({ cols: 3, items: tiles.map((item) => html`<button type="button" data-platform="${item.stem}" ${FIELD(connectAsk(item.label))} data-on:click="${ask(ctx)}" class="block h-full w-full cursor-pointer border-0 bg-transparent p-0 text-left">${tile({ kind: "card", title: item.label, text: item.yours ? "Listed in your about.md" : "Claude asks you for a key and does the rest", logo: html`<span class="grid place-items-center bg-[var(--ui-accent-soft)] text-[11px] font-semibold text-[var(--ui-accent)]">${item.label.charAt(0)}</span>`, connected: item.connected, class: "h-full" })}</button>`) })}
    </section>
  </div>`;
}

/** Removes a secret from the list the page shows. */
export async function remove(ctx: Ctx) {
  const key = argText(ctx, "key");
  const list = await listSecrets();
  if (ctx.owner && list.some((info) => info.key === key)) await secrets.delete(key);
}

export const actions = { remove };
