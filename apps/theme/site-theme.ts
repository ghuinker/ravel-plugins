import { state } from "@app/settings/api.ts";
import { lookedTheme, dialValues } from "./picks.ts";
import { installedThemes, themeFolder } from "./installed.ts";

/** The theme every site starts with: it ships in `themes/ravel/`. */
export const DEFAULT_THEME = "ravel";

const appsRel = /\/(spaces\/[^/]+\/apps)\/theme\//.exec(import.meta.url)?.[1] ?? "apps";

const appsUrl = (path: string) => new URL(`../${path}`, import.meta.url);
const exists = (path: string) => {
  try {
    Deno.statSync(appsUrl(path));
    return true;
  } catch {
    return false;
  }
};

// Every theme is an installed theme (installed.ts), Ravel included: `space.json` is the colours it puts on a space, `vars.light.css` and
// `vars.dark.css` the variables its own CSS reads, `extra.css` its rules (written for both modes) and `extra.client.ts` its scenery.
const themePath = (name: string, file: string) => `${themeFolder(name)}/${file}`;

/** A theme's file text, or "" when it has none. */
export const themeText = (name: string, file: string): string => {
  try {
    return Deno.readTextFileSync(appsUrl(themePath(name, file)));
  } catch {
    return "";
  }
};

/** Every theme, Ravel first. */
export function listThemes(): string[] {
  const names = installedThemes().map((theme) => theme.name);
  return [DEFAULT_THEME, ...names.filter((name) => name !== DEFAULT_THEME)];
}

/** The theme picked in Settings, when one was. */
export const pickedTheme = (): string | undefined => lookedTheme() ?? state(import.meta).get("name") ?? undefined;

export function currentTheme(): string {
  const stored = pickedTheme();
  return stored && listThemes().includes(stored) ? stored : DEFAULT_THEME;
}

export function setTheme(name: string): boolean {
  if (!listThemes().includes(name)) return false;
  state(import.meta).set("name", name);
  return true;
}

export const themeLabel = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

const extraScript = (theme: string) => themePath(theme, "extra.client.ts");

/** The browser files for theme/: `theme.client.ts` loads the page-change motion (`apps/shell/transition.client.ts`, when the shell is installed; which has to be listening before the first paint, so it can't live in the layout), and for a theme with scenery also `dials.client.ts` (sets `window.__themeDials`) and its `extra.client.ts`. */
export function themeClient(): Record<string, string> {
  const active = currentTheme();
  const motion = exists("shell/transition.client.ts") ? `import "../${appsRel}/shell/transition.client.ts";\n` : "";
  if (!exists(extraScript(active))) return { "theme.client.ts": motion };
  return {
    "dials.client.ts": `(globalThis as { __themeDials?: unknown }).__themeDials = ${JSON.stringify(dialValues(active))};\n`,
    "theme.client.ts": `${motion}import "./dials.client.ts";\nimport "../${appsRel}/${extraScript(active)}";\n`,
  };
}
