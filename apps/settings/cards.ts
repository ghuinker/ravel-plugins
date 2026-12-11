import { action, argText } from "@ravel/action.ts";
import { html, raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { group, sectionLabel } from "@ravel/ui/list.ts";
import { stepperRow, switchRow } from "@ravel/ui/stepper.ts";
import { type NumberValue, type Settings, setValue, type SwitchValue } from "./define.ts";

// Dots are Datastar modifiers, attribute names are lowercased and dashes turn into camelCase, so signals are lowercase with underscores.
const signalName = (key: string) => `setting_${key.replace(/[^A-Za-z0-9]/g, "_").toLowerCase()}`;

const entries = (settings: Settings) => Object.entries(settings.spec.values).map(([name, value]) => ({ key: settings.key(name), name, value }));

/** The `save` action of any fragment that shows setting cards: `export const actions = { save: saveSetting }`. */
export async function saveSetting(ctx: Ctx) {
  const key = argText(ctx, "key");
  await setValue(key, ctx.signals[signalName(key)]);
}

/** The signals the cards bind to, for the `data-signals` of the element around them. */
export const initialValues = (...all: Settings[]): Record<string, number | boolean> =>
  Object.fromEntries(all.flatMap((settings) => entries(settings).map(({ key, name }) => [signalName(key), settings.get(name)])));

// The stepper and the switch only change their signal; the wrapper saves after the tap bubbles up (big ranges step by 10).
const numberCard = (ctx: Ctx, key: string, setting: NumberValue) => {
  const step = setting.max - setting.min > 200 ? 10 : 1;
  const signal = signalName(key);
  const stepped = stepperRow({ signal, label: setting.label, min: setting.min, max: setting.max, step }).value;
  const shown = setting.format === "hour" ? stepped.replace(`data-text="$${signal}"`, `data-text="($${signal} % 12 || 12) + ($${signal} < 12 ? ' AM' : ' PM')"`).replace("min-w-[40px]", "min-w-[64px]") : stepped;
  return html`<div data-on:click="evt.target.closest('button') && ${action(ctx, "save", { key })}">${raw(shown)}</div>`;
};

const switchCard = (ctx: Ctx, key: string, setting: SwitchValue) =>
  html`<div data-on:click="${action(ctx, "save", { key })}">${switchRow({ signal: signalName(key), title: setting.label })}</div>`;

/** One app's values as a group of rows under a small heading. The fragment needs `initialValues` in its signals and `saveSetting` as its `save` action. */
export const settingsPanel = (ctx: Ctx, settings: Settings, title = settings.spec.label, switchesFirst = false) => {
  const all = entries(settings);
  const numbers = all.flatMap(({ key, value }) => value.type === "number" ? [numberCard(ctx, key, value)] : []);
  const switches = all.flatMap(({ key, value }) => value.type === "switch" ? [switchCard(ctx, key, value)] : []);
  return html`<div>${sectionLabel(title)}${group(switchesFirst ? [...switches, ...numbers] : [...numbers, ...switches])}</div>`;
};
