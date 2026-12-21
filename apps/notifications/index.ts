import { action, argText } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { switchRow } from "@ravel/ui/stepper.ts";
import { rowKey, swipeList, swipeRow } from "@ravel/ui/swipe.ts";
import { initialValues, saveSetting as save, settingsPanel } from "@ravel/ui/settings_panel.ts";
import { userZone } from "@ravel/settings.ts";
import { settings } from "./settings.ts";
import { logAge, groupByApp } from "./view.ts";
import { type LogRow, recentLog, setTypeEnabled, typeEnabled } from "./db.ts";
import { send } from "./send.ts";
import { type NotificationType, notificationTypes } from "./types.ts";

// Dots are Datastar modifiers, so a type's signal is lowercase with underscores.
const signalOf = (id: string) => `notify_${id.replace(/[.-]/g, "_")}`;

export async function toggle(ctx: Ctx) {
  const id = argText(ctx, "id");
  await setTypeEnabled(id, ctx.signals[signalOf(id)] === true);
}

export async function turnOff(ctx: Ctx) {
  await setTypeEnabled(argText(ctx, "id"), false);
}

export function test() {
  return send("test", { title: "Test notification", body: "Notifications are working on this device.", path: "/settings/notifications" });
}

const typeRow = (ctx: Ctx, type: NotificationType) =>
  html`<div data-on:click="${action(ctx, "toggle", { id: type.id })}">${switchRow({ signal: signalOf(type.id), title: type.label })}</div>`;

const typesPanel = (ctx: Ctx, groups: [string, NotificationType[]][]) => groups.map(([app, types]) => html`
  <div>${sectionLabel(app)}${group(types.map((type) => typeRow(ctx, type)))}</div>`);

const logRow = (ctx: Ctx, row_: LogRow, now: number, types: NotificationType[]) => {
  const type = types.find((candidate) => candidate.id === row_.type);
  const actions = [
    ...(type && !type.asked && typeEnabled(type) ? [{ label: "Turn this type off", icon: "alarm" as const, run: action(ctx, "turnOff", { id: type.id }) }] : []),
    { label: "Ask AI", icon: "sparkle" as const, run: `ravelAsk(el, 'notification', '${row_.type.replace(/[^\w.-]/g, "")}')` },
  ];
  return swipeRow({
    key: rowKey("notify"),
    actions,
    content: row({
      lead: html`<i class="block size-2 rounded-full ${row_.sent ? "bg-[var(--ui-accent)]" : "bg-[var(--ui-faint)]"}"></i>`,
      title: row_.title,
      sub: `${row_.sent ? "Sent" : `Blocked: ${row_.reason}`} · ${type?.label ?? "unregistered"} · ${logAge(row_.at, now, userZone())}`,
    }),
  });
};

const recentPanel = (ctx: Ctx, types: NotificationType[]) => {
  const now = Date.now();
  const rows = recentLog();
  return html`
    <div>
      ${sectionLabel("Recent")}
      ${rows.length ? swipeList(rows.map((entry) => logRow(ctx, entry, now, types))) : html`<div class="${k.card} px-5 py-4 ${k.small} ${k.mute}">Nothing has tried to notify you yet.</div>`}
    </div>`;
};

const devicePanel = (ctx: Ctx) => html`
  <div data-signals="{pushstatus: ''}" data-init="ravelPush.status().then((s) => $pushstatus = s).catch(() => $pushstatus = 'unsupported')">
    ${sectionLabel("This device")}
    <div class="${k.card} space-y-3 p-4">
      <p class="${k.body}" data-text="{on: 'Notifications are on here.', off: 'Notifications are off here.', denied: 'Blocked in this browser\\'s settings.', unsupported: 'Not supported here (on an iPhone, use the Ravel app or add the site to your Home Screen).'}[$pushstatus] ?? 'Checking…'"></p>
      <div class="flex flex-wrap gap-2">
        <button type="button" data-show="$pushstatus === 'off'" data-on:click="ravelPush.enable().then(() => ravelPush.status()).then((s) => $pushstatus = s).catch((err) => alert(err.message))" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "primary", label: "Turn on here" })}</button>
        <button type="button" data-on:click="ravel.haptic('tap'); ${action(ctx, "test")}" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "outline", label: "Send test" })}</button>
      </div>
    </div>
  </div>`;

const initialSignals = (groups: [string, NotificationType[]][]) => JSON.stringify({
  ...initialValues(settings),
  ...Object.fromEntries(groups.flatMap(([, types]) => types.filter((type) => !type.asked).map((type) => [signalOf(type.id), typeEnabled(type)]))),
});

export default async (ctx: Ctx) => {
  const types = await notificationTypes();
  const groups = groupByApp(types);
  return html`
  <div data-signals="${initialSignals(groups)}" class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div class="min-w-0 space-y-6">
      ${settingsPanel(ctx, settings, "Delivery", true)}
      ${typesPanel(ctx, groups)}
    </div>
    <div class="min-w-0 space-y-6">
      ${devicePanel(ctx)}
      ${recentPanel(ctx, types)}
    </div>
  </div>`;
};

export const actions = { save, test, toggle, turnOff };
