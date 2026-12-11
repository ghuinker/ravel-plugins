import { action, argText } from "@ravel/action.ts";
import type { ThemeDef } from "@ravel/app.ts";
import { html, type Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { row } from "@ravel/ui/list.ts";
import { panel } from "@ravel/ui/data.ts";
import { editable, saveTheme } from "./spaces.ts";

const FONTS: Record<string, string> = {
  "": "",
  serif: "'New York',ui-serif,Georgia,'Times New Roman',serif",
  rounded: "ui-rounded,'SF Pro Rounded',-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',sans-serif",
  mono: "ui-monospace,'SF Mono',Menlo,monospace",
};
const fontKey = (stack?: string) => Object.entries(FONTS).find(([, v]) => v === (stack ?? ""))?.[0] ?? "";
const slug = (id: string) => id.replace(/[^A-Za-z0-9_]/g, "_");
const FIELDS = ["preset", "accent", "radius", "density", "mode", "font", "headingFont"] as const;
const sig = (id: string, f: string) => `st_${slug(id)}_${f}`;

// One space's look, from the signals the pane's controls are bound to.
export async function save(ctx: Ctx) {
  const id = argText(ctx, "id");
  const get = (f: string) => String(ctx.signals[sig(id, f)] ?? "").trim();
  const theme: ThemeDef = {};
  if (get("preset")) theme.preset = get("preset") as ThemeDef["preset"];
  if (get("accent")) theme.accent = get("accent");
  if (get("radius") !== "") theme.radius = Number(get("radius"));
  if (get("density")) theme.density = get("density") as ThemeDef["density"];
  if (get("mode")) theme.mode = get("mode") as ThemeDef["mode"];
  if (FONTS[get("font")]) theme.font = FONTS[get("font")];
  if (FONTS[get("headingFont")]) theme.headingFont = FONTS[get("headingFont")];
  const err = await saveTheme(id, theme);
  if (err) throw new Error(err);
}

const seg = (name: string, options: [string, string][]): Raw => html`
  <div class="inline-flex gap-[2px] rounded-[calc(var(--ui-control-r,8px)+1px)] bg-[var(--ui-wash)] p-[2px]">${options.map(([value, label]) => html`
    <button type="button" data-on:click="$${name} = '${value}'" data-class="{'bg-[var(--ui-card)] text-[var(--ui-ink)] shadow-sm': $${name} === '${value}', 'text-[var(--ui-mute)]': $${name} !== '${value}'}" class="h-[30px] rounded-[var(--ui-control-r,8px)] px-3 text-[13px] font-medium">${label}</button>`)}</div>`;

const select = (name: string, options: [string, string][]): Raw => html`
  <select data-bind="${name}" class="h-[34px] rounded-[var(--ui-control-r,8px)] bg-[var(--ui-card)] px-2 text-[14px] text-[var(--ui-ink)] shadow-[0_0_0_1px_var(--ui-line)]">${options.map(([value, label]) => html`<option value="${value}">${label}</option>`)}</select>`;

const FONT_OPTIONS: [string, string][] = [["", "Default"], ["serif", "Serif"], ["rounded", "Rounded"], ["mono", "Mono"]];

export default (ctx: Ctx) => {
  const all = Object.entries(editable());
  const signals: Record<string, string | number> = {};
  for (const [id, def] of all) {
    const t = def.theme ?? {};
    Object.assign(signals, {
      [sig(id, "preset")]: t.preset ?? "", [sig(id, "accent")]: t.accent ?? "", [sig(id, "radius")]: t.radius ?? "",
      [sig(id, "density")]: t.density ?? "", [sig(id, "mode")]: t.mode ?? "",
      [sig(id, "font")]: fontKey(t.font), [sig(id, "headingFont")]: fontKey(t.headingFont),
    });
  }
  const line = (title: string, control: Raw, sub?: string) => row({ title, sub, trail: control, flush: true });
  return html`<div data-signals='${JSON.stringify(signals)}' class="flex flex-col gap-4">${all.map(([id, def]) => panel({
    head: all.length > 1 ? `${def.label} space` : "Site look",
    sub: "How this space's pages and navigation look",
    trail: html`<button type="button" data-on:click="ravel.haptic('select'); ${action(ctx, "save", { id })}.then(() => location.reload())" class="h-[34px] rounded-[var(--ui-control-r,8px)] bg-[var(--ui-accent)] px-4 text-[14px] font-medium text-white">Apply</button>`,
    children: html`<div class="px-4 pb-2">      ${line("Preset", seg(sig(id, "preset"), [["", "None"], ["work", "Work"], ["personal", "Personal"]]), "Work is a dense sidebar look, Personal a roomy tab bar look")}
      ${line("Accent", html`<span class="flex items-center gap-2"><input type="color" data-bind="${sig(id, "accent")}" class="h-[34px] w-[44px] rounded-[8px] bg-transparent"><button type="button" data-on:click="$${sig(id, "accent")} = ''" class="text-[13px] text-[var(--ui-mute)]">Reset</button></span>`)}
      ${line("Corner radius", html`<span class="flex items-center gap-3"><input type="range" min="0" max="32" data-bind="${sig(id, "radius")}" class="w-[140px] accent-[var(--ui-accent)]"><span class="w-8 text-right text-[13px] text-[var(--ui-mute)]" data-text="$${sig(id, "radius")} === '' ? 'auto' : $${sig(id, "radius")}"></span></span>`)}
      ${line("Density", seg(sig(id, "density"), [["", "Preset"], ["compact", "Compact"], ["regular", "Regular"], ["roomy", "Roomy"]]))}
      ${line("Mode", seg(sig(id, "mode"), [["", "Follow site"], ["light", "Light"], ["dark", "Dark"]]), "Pins this space to light or dark")}
      ${line("Font", select(sig(id, "font"), FONT_OPTIONS))}
      ${line("Heading font", select(sig(id, "headingFont"), FONT_OPTIONS))}</div>`,
  }))}</div>`;
};

export const actions = { save };
