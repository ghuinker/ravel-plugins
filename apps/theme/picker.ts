import { action, argText } from "@ravel/action.ts";
import { html, type Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { appChanged } from "@ravel/app.ts";
import { icon } from "@ravel/ui/icons.ts";
import { k } from "@ravel/ui/base.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { currentMode, savePick } from "./picks.ts";
import { writeTheme } from "./write.ts";
import { currentTheme, listThemes, setTheme, themeLabel } from "./site-theme.ts";
import { themeSpace } from "./installed.ts";
import { editable, saveTheme } from "./spaces.ts";

// The site-wide choices: light or dark (every theme has both), and which theme, when there is more than one.
export async function use(ctx: Ctx) {
  const name = argText(ctx, "name");
  if (!setTheme(name)) return;
  writeTheme();
  const space = themeSpace(name);
  if (space) await saveTheme(Object.keys(editable())[0], space);
  appChanged(); // the tab bar and the home page can differ per theme, so open pages reload
}

export function mode(ctx: Ctx) {
  if (savePick("mode", argText(ctx, "value"))) writeTheme();
}

const MODES = [["dark", "Dark"], ["light", "Light"]] as const;

const choice = (ctx: Ctx, name: string, args: Record<string, string>, label: string, on: boolean): Raw => html`
  <button type="button" class="block w-full cursor-pointer text-left" data-on:click="ravel.haptic('select'); ${action(ctx, name, args)}.then(() => location.reload())">
    ${row({ title: label, trail: on ? html`<span class="${k.accent}">${icon("tick", "", 20)}</span>` : undefined })}
  </button>`;

export default (ctx: Ctx) => {
  const active = currentTheme();
  const current = currentMode();
  const themes = listThemes();
  return html`
    <div class="flex flex-col gap-4">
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
