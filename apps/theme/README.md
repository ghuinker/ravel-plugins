# theme

The site's look. The behaviour lives in the SDK (`@ravel/theme.ts`: picks, the writer of `theme/`, space themes, Auto appearance; the Settings and account pieces in `@ravel/ui/theme_*.ts`); this folder mounts it.

- `app.ts`: the `settings` and `account` plugs; writes `theme/` (`theme.css`, `tokens.json`, the theme's browser files) whenever the worker starts.
- `settings.ts`, `appearance.ts`, `picker.ts`, `dials.ts`: Settings → Appearance (mode and theme list, a theme's dials, the Schedule switch).
- `account.ts`: the Light / Dark / Auto buttons in the account menu.
- `backdrop.ts`: the layer behind every page (`backdrop` in the root `app.ts`); `.theme-backdrop` is painted by the SDK and a theme's scenery draws into it. Design it for the site.
- `write.ts`, `preview.ts`: command lines. After editing a theme's files run `RAVEL_SITE=$PWD deno run -A spaces/main/apps/theme/write.ts`. To try a look without changing the owner's pages: `RAVEL_SITE=$PWD deno run -A spaces/main/apps/theme/preview.ts <theme> mode=light <dial>=2` writes `theme-preview/`, then reload; `--clear` deletes it. Use it for every check; save picks only when the owner asks.

**Themes.** Ravel ships in the SDK. A site's own theme is a folder `themes/<name>/` in any app (this one, or e.g. `apps/my-themes`) with `theme.json` (`name`, optional `dials`: `{kind,label,hint,min,max,fallback}`), `space.json` (the space theme picking it puts on a space: `accent`, `radius`, `vars` of `--ui-*` per mode) or `vars.light.css` and `vars.dark.css`, optional `extra.css` and `extra.client.ts` (scenery; reads `window.__themeDials`, rebuilds on `window.__themeRefresh()`). A site theme named `ravel` replaces the built-in one. Both modes must define the same variables.

**Space themes.** `theme/spaces.json` is the root `app.ts`'s `spaces` (`spaces()` from `@ravel/theme.ts`); `saveTheme(id, theme)` validates, writes it and makes the worker reload the root `app.ts`. Picking a theme in Settings puts its space theme on the space the tab is in. In the root `app.ts`, `followSun()` from `@ravel/theme.ts` runs when the app reports the device's time zone.
