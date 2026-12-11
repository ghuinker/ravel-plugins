import { action, argText, js } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { group } from "@ravel/ui/list.ts";
import { stepperRow } from "@ravel/ui/stepper.ts";
import { dialValue, savePick } from "./picks.ts";
import { writeTheme } from "./write.ts";
import { currentTheme } from "./site-theme.ts";
import { themeDials } from "./theme-dials.ts";

// One dial of the active theme; the value must be one the theme offers.
export function pick(ctx: Ctx) {
  if (savePick(argText(ctx, "kind"), argText(ctx, "value"))) writeTheme();
}

// A fixed theme's numeric dials: a stepper row per dial. The change shows at once (the theme's script rebuilds its scenery), then it is saved.
const dialRows = (ctx: Ctx, theme: string) => group(themeDials(theme).map((dial) => {
  const name = `dial_${dial.kind}`;
  const save = `Object.assign(window.__themeDials ??= {}, {${dial.kind}: $${name}}); window.__themeRefresh?.(); ${action(ctx, "pick", { kind: dial.kind, value: js(`$${name}`) })}`;
  return html`<div data-on:click="queueMicrotask(() => { ${save} })" data-on:change="${save}">${stepperRow({ signal: name, label: dial.label, title: html`${dial.label}<span class="block text-[13px] font-normal text-[var(--ui-mute)]">${dial.hint}</span>`, min: dial.min, max: dial.max })}</div>`;
}));

export default (ctx: Ctx) => {
  const theme = currentTheme();
  const signals = JSON.stringify(Object.fromEntries(themeDials(theme).map((dial) => [`dial_${dial.kind}`, dialValue(dial.kind, dial.fallback, dial.min, dial.max)])));
  return html`<div data-signals="${signals}">${dialRows(ctx, theme)}</div>`;
};

export const actions = { pick };
