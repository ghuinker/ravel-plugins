import { currentMode } from "./picks.ts";
import { legacyAliasCss, privateVars } from "./convert.ts";
import { pathToFileURL } from "node:url";
import { currentTheme, themeClient, themeText } from "./site-theme.ts";

const MODES = ["light", "dark"] as const;

/**
 * The whole theme/theme.css: @import lines first (CSS requires it), the fixed backdrop layer, the old token names as aliases of --ui-*, the active theme's own variables
 * (`--rv-*` and the like, per mode) and its extra rules. The colours of the pages are the space themes, not this file.
 */
export function themeCss(theme = currentTheme()): string {
  const lines = themeText(theme, "extra.css").split("\n");
  const imports = lines.filter((line) => line.startsWith("@import"));
  const rules = lines.filter((line) => !line.startsWith("@import"));
  const vars = MODES.map((mode) => privateVars(themeText(theme, `vars.${mode}.css`))).map((block, i) => block && `:root[data-mode=${MODES[i]}] { ${block} }`);
  return [...imports, legacyAliasCss(), Deno.readTextFileSync(new URL("backdrop.css", import.meta.url)), ...vars, ...rules].filter(Boolean).join("\n");
}

/** `<folder>/` at the site root whichever folder the app sits in; the root is RAVEL_SITE, or the working folder, as in sdk/folder.ts. */
export function siteFolder(folder: string): URL {
  const site = (Deno.env.get("RAVEL_SITE") ?? Deno.cwd()).replace(/\/+$/, "");
  return new URL(`${folder}/`, pathToFileURL(`${site}/`));
}

function writeIfChanged(dir: URL, name: string, text: string | null) {
  const file = new URL(name, dir);
  let old: string | null = null;
  try {
    old = Deno.readTextFileSync(file);
  } catch {
    old = null;
  }
  if (old === text) return;
  if (text === null) Deno.removeSync(file);
  else Deno.writeTextFileSync(file, text);
}

/**
 * Writes theme/ (or `folder`, like `theme-preview`): `theme.css`, `tokens.json` (the site mode) and the theme's browser files.
 * Files that didn't change are left alone, so open pages only update when something did. Run it after editing a theme's files:
 * `RAVEL_SITE=$PWD deno run -A apps/theme/write.ts`.
 */
export function writeTheme(folder = "theme") {
  const dir = siteFolder(folder);
  Deno.mkdirSync(dir, { recursive: true });
  writeIfChanged(dir, "theme.css", themeCss());
  writeIfChanged(dir, "tokens.json", JSON.stringify({ mode: currentMode() }, null, 2) + "\n");
  const files = themeClient();
  let present: Deno.DirEntry[] = [];
  try {
    present = [...Deno.readDirSync(dir)];
  } catch {
    present = [];
  }
  for (const entry of present) {
    if (entry.name.endsWith(".client.ts") && !(entry.name in files)) writeIfChanged(dir, entry.name, null);
  }
  for (const [name, text] of Object.entries(files)) writeIfChanged(dir, name, text);
}

if (import.meta.main) writeTheme();
