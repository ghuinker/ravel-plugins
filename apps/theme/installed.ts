import type { ThemeDef } from "@ravel/app.ts";
import type { Dial } from "./theme-dials.ts";
import { hasScenery, spaceThemeFromVars } from "./convert.ts";

// A fixed theme is a folder `<app>/themes/<name>/` in any app, with `space.json` (the space theme it puts on a space) and/or `vars.light.css` and `vars.dark.css`, and optionally `theme.json` (`name`, `dials`), `extra.css` and `extra.client.ts`. Read from disk each
// time, so a newly added theme shows up at once and this app never imports one.
export type InstalledTheme = { name: string; path: string; dials: Dial[] };

export const appsDir = new URL("../", import.meta.url);

const dirs = (url: URL) => {
  try {
    return [...Deno.readDirSync(url)].filter((entry) => entry.isDirectory).map((entry) => entry.name);
  } catch {
    return [];
  }
};

const readJson = (url: URL): Record<string, unknown> => {
  try {
    return JSON.parse(Deno.readTextFileSync(url));
  } catch {
    return {};
  }
};
const isFile = (url: URL) => {
  try {
    return Deno.statSync(url).isFile;
  } catch {
    return false;
  }
};
const hasVars = (url: URL) => ["light", "dark"].every((mode) => isFile(new URL(`vars.${mode}.css`, url)));

export function installedThemes(): InstalledTheme[] {
  const found: InstalledTheme[] = [];
  for (const app of dirs(appsDir)) {
    for (const dir of dirs(new URL(`${app}/themes/`, appsDir))) {
      const url = new URL(`${app}/themes/${dir}/`, appsDir);
      if (!hasVars(url) && !isFile(new URL("space.json", url))) continue;
      // theme.json is optional: a theme without one is named by its folder.
      const json = readJson(new URL("theme.json", url));
      const name = typeof json.name === "string" ? json.name : dir;
      if (!/^[a-z][a-z0-9-]*$/.test(name) || found.some((theme) => theme.name === name)) continue;
      found.push({
        name,
        path: `${app}/themes/${dir}`,
        dials: Array.isArray(json.dials) ? json.dials as Dial[] : [],
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

const readText = (url: URL) => {
  try {
    return Deno.readTextFileSync(url);
  } catch {
    return "";
  }
};

/** Whether a theme folder draws scenery: a backdrop layer in its extra.css or an extra.client.ts. */
export const sceneryFolder = (folder: URL) => hasScenery(readText(new URL("extra.css", folder)), isFile(new URL("extra.client.ts", folder)));

/** A theme's space theme (`ThemeDef`), which picking it puts on a space: its `space.json`, or what its colour tokens in the vars files translate to. */
export function themeSpace(name: string): ThemeDef | undefined {
  const path = installedThemes().find((theme) => theme.name === name)?.path;
  if (!path) return undefined;
  const folder = new URL(`${path}/`, appsDir);
  const found = readJson(new URL("space.json", folder));
  const theme = Object.keys(found).length ? found as ThemeDef : spaceThemeFromVars(readText(new URL("vars.light.css", folder)), readText(new URL("vars.dark.css", folder)), sceneryFolder(folder));
  return Object.keys(theme).length ? theme : undefined;
}

/** The path under apps/ of a theme's folder. */
export const themeFolder = (name: string) => installedThemes().find((theme) => theme.name === name)?.path;
