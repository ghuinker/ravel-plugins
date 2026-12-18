import { action, argText, js } from "@ravel/action.ts";
import { html, type Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { appChanged } from "@ravel/app.ts";
import { icon } from "@ravel/ui/icons.ts";
import { k } from "@ravel/ui/base.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { currentMode } from "./picks.ts";
import { writeTheme } from "./write.ts";
import { currentTheme, listThemes, setTheme, themeLabel } from "./site-theme.ts";
import { themeSpace } from "./installed.ts";
import { editable, saveTheme, spacesError } from "./spaces.ts";
import { mode } from "./account.ts";

// The space the tab shows (`data-space` on <html>) when it is one of the site's, else the first.
const spaceId = (hint: string) => {
  const ids = Object.keys(editable());
  return ids.includes(hint) ? hint : ids[0];
};

// A theme picked in Settings goes on the space the owner is in and keeps that space's apps and nav. The pick is saved only once the space theme is.
export async function use(ctx: Ctx) {
  const name = argText(ctx, "name");
  if (!listThemes().includes(name)) return;
  const id = spaceId(argText(ctx, "space"));
  const chosen = themeSpace(name) ?? {};
  const nav = editable()[id].theme?.nav;
  const error = await saveTheme(id, nav ? { ...chosen, nav } : chosen);
  if (error) throw new Error(error);
  setTheme(name);
  writeTheme();
  await appChanged().catch(() => {});
}

const MODES = [["dark", "Dark"], ["light", "Light"]] as const;

const choice = (ctx: Ctx, name: string, args: Record<string, string>, label: string, on: boolean): Raw => html`
  <button type="button" class="block w-full cursor-pointer text-left" data-on:click="ravel.haptic('select'); ${action(ctx, name, { ...args, space: js("document.documentElement.dataset.space ?? ''") })}.then(() => location.reload())">
    ${row({ title: label, trail: on ? html`<span class="${k.accent}">${icon("tick", "", 20)}</span>` : undefined })}
  </button>`;

export default (ctx: Ctx) => {
  const active = currentTheme();
  const current = currentMode();
  const themes = listThemes();
  const broken = spacesError();
  return html`
    <div class="flex flex-col gap-4">
      ${broken ? html`<p class="px-1 text-[length:var(--ui-small)] ${k.bad}">${broken}. Themes can't be changed until it is fixed; ask Claude to repair it.</p>` : ""}
      <div>
        ${sectionLabel("Mode")}
        ${group(MODES.map(([value, label]) => choice(ctx, "mode", { value }, label, current === value)))}
      </div>
      ${themes.length > 1 ? html`<div>
        ${sectionLabel("Theme")}
        ${group(themes.map((name) => choice(ctx, "use", { name }, themeLabel(name), name === active)))}
      </div>` : ""}
    </div>`;
};

export const actions = { mode, use };
