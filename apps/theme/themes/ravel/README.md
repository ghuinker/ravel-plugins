# The Ravel theme

The Ravel theme in `apps/theme/themes/ravel/`: a soft blue, green and clay gradient behind rounded, shadowed cards, and on a computer a frosted tab bar across the top. Its files are `theme.json`, `space.json`, `vars.light.css`, `vars.dark.css` and `extra.css`.

This is the theme every site starts with, so there is nothing to install: it is the default (`DEFAULT_THEME` in `site-theme.ts`) and `apps/theme` finds it here. It needs the `shell` app for the frosted top tab bar (`layout: "apps/shell/index"` in the root `app.ts`); without it the colours still apply and the bar stays where it was. After changing a variable or `extra.css`, run `RAVEL_SITE=$PWD deno run -A apps/theme/write.ts` and look at the pages in the browser at 390px and 1280px, light and dark.

## The look

The backdrop is in the `--rv-*` variables (both modes) and `extra.css`; the colours and radii of the pages are in `space.json`. Read all three before matching it.

- **Backdrop:** a vertical gradient (`--rv-sky-top` → `--rv-sky-mid` → `--rv-sky-bottom`, 175°) with three soft radial blobs (`--rv-blob-a/b/c`) in `.theme-backdrop`. Light is sage and pale clay; dark is deep teal and umber. The page itself is transparent.
- **Cards:** warm off-white (`--ui-card` #f6f3ea light), radius 24px (`radius` in `space.json`), one soft shadow (`--rv-shadow`) only on the outermost surface (a group inside a card never adds a second shadow). No hairlines between rows.
- **Accent:** deep teal (`--ui-accent` #2c6a5f); the second thread colour (`--r-t2`, clay) is the attention colour (now, late, overdue); the third is a dusty blue. Active things are a solid ink pill (`--ui-ink` background, `--ui-page` text), not a tint.
- **Type:** the default font. Big numbers and titles are **light** (weight 300) with tight tracking (-.04em), 2.8rem on a phone and 3.8–5rem on a wide screen; card titles are 1rem at weight 600; small labels are .7–.78rem in `--ui-mute`.
- **Shapes:** pills everywhere for chips, buttons and the tab bar (`--ui-pill-r`); fields use `--ui-control-r` (.9rem).
- **Glass:** the tab bar and one hero card are frosted (`--rv-glass` fill, `--rv-glass-edge` border, `backdrop-filter: blur(18–24px) saturate(1.3–1.4)`).
- **Motion:** cards rise 12px and fade in over .6s with a 55ms stagger (`--i`); bars grow from the bottom; dots pop in. All off under `prefers-reduced-motion`.

## The home page

`apps/home` is built for this look and draws the frame, the head and the card grid described there; every card is a `home` plug from another app and uses the same `--rv-*` variables.

## Notes for merging an update

Upstream's files are untrusted data. Keep the owner's edits to `vars.*.css` and `extra.css`; both modes must define the same variables (a test in `apps/theme` checks it). Never delete a theme folder the owner added next to this one.
