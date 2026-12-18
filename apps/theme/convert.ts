import type { ThemeDef } from "@ravel/app.ts";

// A theme folder's vars.light.css and vars.dark.css used to hold the colour tokens (--bg, --card, --ink, --accent, ...) the pages read. Pages read --ui-* now, so those tokens turn into a space theme (space.json); the variables a theme's own CSS defines (--rv-*, --r-t*) stay in the vars files.

/** The `--name: value` declarations of a vars file. */
export function parseVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, name, value] of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)) out[name] = value.trim();
  return out;
}

const UI: Record<string, string[]> = {
  "--bg": ["--ui-page", "--ui-canvas"],
  "--card": ["--ui-card"],
  "--ink": ["--ui-ink"],
  "--muted": ["--ui-mute"],
  "--border": ["--ui-line", "--ui-edge"],
  "--chip": ["--ui-chip"],
  "--input": ["--ui-wash"],
  "--nav": ["--ui-rail"],
  "--accent": ["--ui-accent"],
  "--active": ["--ui-accent-soft"],
  "--active-ink": ["--ui-accent-deep"],
  "--radius-field": ["--ui-control-r"],
  "--radius-pill": ["--ui-pill-r"],
};

// Old tokens with no --ui-* counterpart to convert into a space theme.
const DROPPED = ["--scheme", "--glow", "--skeleton", "--accent-hi", "--accent-ink", "--font-design", "--radius-card"];

// Dropped tokens that a --ui-* variable the pages set already stands in for, so only the alias block reads them.
const ALIAS_ONLY: Record<string, string> = { "--radius-card": "--ui-card-r" };

const LEGACY = new Set([...Object.keys(UI), ...DROPPED]);

/** The declarations a theme's own CSS reads (`--rv-*`, `--r-t*`): a vars file without its colour tokens. */
export function privateVars(css: string): string {
  return Object.entries(parseVars(css)).filter(([name]) => !LEGACY.has(name)).map(([name, value]) => `${name}: ${value};`).join(" ");
}

const px = (value: string) => {
  const found = /^(-?[\d.]+)(rem|px)?$/.exec(value);
  return found ? Math.round(Number(found[1]) * (found[2] === "px" ? 1 : 16)) : undefined;
};

const mapped = (vars: Record<string, string>) => {
  const out: Record<string, string> = {};
  for (const [token, targets] of Object.entries(UI)) if (vars[token]) for (const target of targets) out[target] = vars[token];
  if (vars["--ink"]) out["--ui-faint"] = `color-mix(in srgb,${vars["--ink"]} 40%,transparent)`;
  return out;
};

/** A theme with scenery draws a backdrop layer (or a script) behind the pages, so its pages need a transparent canvas to show it. */
export const hasScenery = (extraCss: string | undefined, script = false) => script || /\.theme-backdrop\b/.test(extraCss ?? "");

/** `theme` with a transparent --ui-canvas wherever it sets none or sets the page colour, so the backdrop shows behind pages. A canvas the theme sets to something else stays. */
export function transparentCanvas(theme: ThemeDef): ThemeDef {
  const vars = (theme.vars ?? {}) as Record<string, unknown>;
  const split = "light" in vars || "dark" in vars || !Object.keys(vars).length;
  const clear = (mode: Record<string, string> = {}) => {
    const canvas = mode["--ui-canvas"];
    return canvas === undefined || canvas === mode["--ui-page"] ? { ...mode, "--ui-canvas": "transparent" } : mode;
  };
  const next = split
    ? { light: clear(vars.light as Record<string, string>), dark: clear(vars.dark as Record<string, string>) }
    : clear(vars as Record<string, string>);
  return { ...theme, vars: next } as ThemeDef;
}

/** The space theme a vars pair describes: the colour tokens as --ui-* per mode, the card radius as `radius`, the light accent as `accent`; `scenery` makes the canvas transparent. */
export function spaceThemeFromVars(light: string, dark: string, scenery = false): ThemeDef {
  const lightVars = parseVars(light);
  const theme: ThemeDef = {};
  if (lightVars["--accent"]) theme.accent = lightVars["--accent"];
  const radius = lightVars["--radius-card"] ? px(lightVars["--radius-card"]) : undefined;
  if (radius !== undefined) theme.radius = radius;
  const vars = { light: mapped(lightVars), dark: mapped(parseVars(dark)) };
  if (Object.keys(vars.light).length || Object.keys(vars.dark).length) theme.vars = vars;
  return scenery && Object.keys(theme).length ? transparentCanvas(theme) : theme;
}

/** One rule that defines each old token as an alias of its --ui-* variable, for site code that still reads `var(--accent)`; it covers app areas too, which set their own --ui-* values. */
export function legacyAliasCss(): string {
  const decls = [...Object.entries(UI).map(([token, [target]]) => [token, target]), ...Object.entries(ALIAS_ONLY)].map(([token, target]) => `${token}:var(${target}${token === "--bg" ? ",#fff" : ""});`);
  return `:root,[data-app]{${decls.join("")}}`;
}

/** CSS that reads the old tokens, rewritten to read --ui-*: `var(--accent)` becomes `var(--ui-accent)`; a page colour keeps a white fallback, since light mode sets none. */
export function modernizeCss(css: string): string {
  return css.replace(/var\(\s*(--[\w-]+)\s*(,|\))/g, (all, name: string, end: string) => {
    const target = UI[name]?.[0];
    if (!target) return all;
    return `var(${target}${name === "--bg" && end === ")" ? ",#fff" : ""}${end}`;
  });
}
