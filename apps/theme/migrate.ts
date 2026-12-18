import type { ThemeDef } from "@ravel/app.ts";
import { state } from "@app/settings/api.ts";
import { modernizeCss, spaceThemeFromVars } from "./convert.ts";
import { appsDir, installedThemes, themeSpace } from "./installed.ts";
import { pickedTheme } from "./site-theme.ts";
import { editable, saveTheme, spacesError } from "./spaces.ts";

// Themes used to put colour tokens (--bg, --accent, ...) in theme/theme.css, which the pages never read, so a theme picked in Settings changed nothing. This moves a site over once:
// every installed theme gets a space.json made from its tokens and its extra.css reads --ui-*, then a space without a theme gets the one picked in Settings.
// The next writeTheme() rewrites theme/theme.css and theme/tokens.json without the tokens.
const DONE = "ui-themes";

const text = (url: URL) => {
  try {
    return Deno.readTextFileSync(url);
  } catch {
    return undefined;
  }
};

/** Gives each theme folder a space.json (made from its vars files) and an extra.css that reads --ui-*. Returns what it changed. */
export function migrateFolders(folders: URL[]): string[] {
  const changed: string[] = [];
  for (const folder of folders) {
    const light = text(new URL("vars.light.css", folder));
    const dark = text(new URL("vars.dark.css", folder));
    if (text(new URL("space.json", folder)) === undefined && light !== undefined && dark !== undefined) {
      const theme = spaceThemeFromVars(light, dark);
      if (Object.keys(theme).length) {
        Deno.writeTextFileSync(new URL("space.json", folder), JSON.stringify(theme, null, 2) + "\n");
        changed.push(`${folder.pathname} space.json`);
      }
    }
    const extra = text(new URL("extra.css", folder));
    if (extra !== undefined && modernizeCss(extra) !== extra) {
      Deno.writeTextFileSync(new URL("extra.css", folder), modernizeCss(extra));
      changed.push(`${folder.pathname} extra.css`);
    }
  }
  return changed;
}

/** Puts `theme` on every space that has none; a space with a theme keeps it. Returns the spaces it changed. */
export async function fillSpaces(theme: ThemeDef | undefined): Promise<string[]> {
  const changed: string[] = [];
  if (!theme || spacesError()) return changed;
  for (const [id, space] of Object.entries(editable())) {
    if (space.theme && Object.keys(space.theme).length) continue;
    if (!await saveTheme(id, theme)) changed.push(`space ${id} theme`);
  }
  return changed;
}

/** Runs once per site; a second run does nothing. */
export async function migrateTheme(): Promise<void> {
  const kv = state(import.meta);
  if (kv.get(DONE)) return;
  const changed = migrateFolders(installedThemes().map((theme) => new URL(`${theme.path}/`, appsDir)));
  const picked = pickedTheme();
  changed.push(...await fillSpaces(picked ? themeSpace(picked) : undefined));
  kv.set(DONE, "done");
  if (changed.length) console.log("theme migrated to space themes:", changed.join(", "));
}
