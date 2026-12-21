import type { ThemeDef } from "@ravel/app.ts";
import { state } from "@app/settings/api.ts";
import { modernizeCss, spaceThemeFromVars, transparentCanvas } from "./convert.ts";
import { appsDir, installedThemes, sceneryFolder, themeSpace } from "./installed.ts";
import { currentTheme, pickedTheme } from "./site-theme.ts";
import { editable, saveTheme, spacesError } from "./spaces.ts";

// Themes used to put colour tokens (--bg, --accent, ...) in theme/theme.css, which the pages never read, so a theme picked in Settings changed nothing. This moves a site over once:
// every installed theme gets a space.json made from its tokens and its extra.css reads --ui-*, then a space without a theme gets the one picked in Settings.
// The next writeTheme() rewrites theme/theme.css and theme/tokens.json without the tokens.
const DONE = "ui-themes";
const CANVAS = "ui-canvas";
const ROOT = "root-theme";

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
      const theme = spaceThemeFromVars(light, dark, sceneryFolder(folder));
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

/** A scenery theme's space.json made before canvases could be transparent hides its backdrop behind the pages: gives each its transparent canvas. Returns what it changed. */
export function clearCanvasFolders(folders: URL[]): string[] {
  const changed: string[] = [];
  for (const folder of folders) {
    const found = text(new URL("space.json", folder));
    if (found === undefined || !sceneryFolder(folder)) continue;
    const old = JSON.parse(found);
    const next = transparentCanvas(old);
    if (JSON.stringify(next) === JSON.stringify(old)) continue;
    Deno.writeTextFileSync(new URL("space.json", folder), JSON.stringify(next, null, 2) + "\n");
    changed.push(`${folder.pathname} canvas`);
  }
  return changed;
}

/** When the picked theme has scenery, each space's theme gets a transparent canvas unless it sets a canvas of its own. Returns the spaces it changed. */
export async function clearCanvasSpaces(scenery: boolean): Promise<string[]> {
  const changed: string[] = [];
  if (!scenery || spacesError()) return changed;
  for (const [id, space] of Object.entries(editable())) {
    if (!space.theme) continue;
    const next = transparentCanvas(space.theme);
    if (JSON.stringify(next) === JSON.stringify(space.theme)) continue;
    if (!await saveTheme(id, next)) changed.push(`space ${id} canvas`);
  }
  return changed;
}

async function clearCanvas(kv: ReturnType<typeof state>) {
  if (kv.get(CANVAS)) return;
  const folders = installedThemes().map((theme) => new URL(`${theme.path}/`, appsDir));
  const active = currentTheme();
  const pickedFolder = installedThemes().find((theme) => theme.name === active);
  const changed = clearCanvasFolders(folders);
  changed.push(...await clearCanvasSpaces(!!pickedFolder && sceneryFolder(new URL(`${pickedFolder.path}/`, appsDir))));
  kv.set(CANVAS, "done");
  if (changed.length) console.log("theme canvas made transparent:", changed.join(", "));
}

const STRAY = ["theme.css", "tokens.json", "theme.client.ts", "dials.client.ts"];

/** The theme app used to write theme/ next to its own app folder, which put it at spaces/<id>/theme/ and left the core's theme/ unwritten. Removes the files it wrote there, and the folder when nothing else is in it. Returns what it removed. */
export function removeStrayFolders(site: string): string[] {
  const removed: string[] = [];
  let spaces: Deno.DirEntry[] = [];
  try {
    spaces = [...Deno.readDirSync(`${site}/spaces`)].filter((entry) => entry.isDirectory);
  } catch {
    return removed;
  }
  for (const { name } of spaces) {
    const dir = `${site}/spaces/${name}/theme`;
    for (const file of STRAY) {
      try {
        Deno.removeSync(`${dir}/${file}`);
        removed.push(`spaces/${name}/theme/${file}`);
      } catch {
        continue;
      }
    }
    try {
      Deno.removeSync(dir);
    } catch {
      continue;
    }
  }
  return removed;
}

/** Runs each step once per site; a second run does nothing. */
export async function migrateTheme(): Promise<void> {
  const kv = state(import.meta);
  await convert(kv);
  await clearCanvas(kv);
  strays(kv);
}

function strays(kv: ReturnType<typeof state>) {
  const site = Deno.env.get("RAVEL_SITE");
  if (kv.get(ROOT) || !site) return;
  const removed = removeStrayFolders(site);
  kv.set(ROOT, "done");
  if (removed.length) console.log("theme files moved to theme/ at the site root; removed:", removed.join(", "));
}

async function convert(kv: ReturnType<typeof state>) {
  if (kv.get(DONE)) return;
  const changed = migrateFolders(installedThemes().map((theme) => new URL(`${theme.path}/`, appsDir)));
  const picked = pickedTheme();
  changed.push(...await fillSpaces(picked ? themeSpace(picked) : undefined));
  kv.set(DONE, "done");
  if (changed.length) console.log("theme migrated to space themes:", changed.join(", "));
}
