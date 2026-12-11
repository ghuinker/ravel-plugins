import { themeClient, themeCss as siteCss, themeTokens } from "./site-theme.ts";

// What Ravel serves with every page comes from theme/: the default variables for both modes, then the active theme's.
const MODES = ["light", "dark"] as const;

const defaults = (mode: string) => Deno.readTextFileSync(new URL(`defaults.${mode}.css`, import.meta.url));

/** The whole theme/theme.css: @import lines first (CSS requires it), then the defaults, then the theme's variables and rules. */
export function themeCss(themed: string): string {
  const lines = themed.split("\n");
  const imports = lines.filter((line) => line.startsWith("@import"));
  const rest = lines.filter((line) => !line.startsWith("@import"));
  return [...imports, ...MODES.map((mode) => `:root[data-mode=${mode}] { ${defaults(mode)} }`), Deno.readTextFileSync(new URL("backdrop.css", import.meta.url)), ...rest].join("\n");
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
 * Writes theme/ (or `folder`, like `theme-preview`): `theme.css`, `tokens.json` (the site mode and the iOS tokens) and the
 * theme's browser files. Files that didn't change are left alone, so open pages only update when something did.
 */
export function writeTheme(folder = "theme") {
  const dir = new URL(`../../${folder}/`, import.meta.url);
  Deno.mkdirSync(dir, { recursive: true });
  writeIfChanged(dir, "theme.css", themeCss(siteCss()));
  writeIfChanged(dir, "tokens.json", JSON.stringify(themeTokens(), null, 2) + "\n");
  const files = themeClient();
  for (const entry of Deno.readDirSync(dir)) {
    if (entry.name.endsWith(".client.ts") && !(entry.name in files)) writeIfChanged(dir, entry.name, null);
  }
  for (const [name, text] of Object.entries(files)) writeIfChanged(dir, name, text);
}
