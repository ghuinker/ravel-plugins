# shell

The layout every page renders inside (`layout` in the root `app.ts`), built from RavelUI. It gets the page as `ctx.page`, the nav entries as `ctx.nav` (only the current space's apps), `ctx.spaces` and the space theme as `ctx.page.theme`. Visitors get the page alone; in the iOS app the nav and chat are native, so they are left out there too.

- `frame.ts`: `side` (desktop sidebar: `sidebar` from `@ravel/ui/shell.ts` with the `spaceSwitcher` menu on top, every tab, then the More entries), `tabs` (the floating bar: the first four tabs plus More, which lists the rest and the extra entries), `spaceBar` (the `spaceSwitcher` segment at the top of a phone; hidden with one space and on pages that show Back).
- The space theme's `nav` picks the desktop form: `sidebar` (default) or `tabs` (the bar becomes a pill across the top and the segment moves to the top left). A phone always gets the bottom bar.
- `frame.css` styles both; links carry `aria-current="page"`, which `nav.client.ts` keeps current as Ravel's router swaps pages. The core wraps the layout in `main#page` (max-w-2xl, padded); `frame.css` clears it so the frame can span the window.
- The page pane (`data-page-pane`) paints `--ui-canvas` and pads itself by the sidebar width on a computer; in the iOS app it pads by the safe area (`env(safe-area-inset-top|bottom)`, at least 1rem on top, plus 1.5rem at the bottom). An element with `data-bleed` inside a page removes the top padding (Snow's resort page).
- `back.ts` (with `back.css`, `back.client.ts`) is the Back button at the top left, shown only on pages that register a parent with a `<span data-back-to="/parent" hidden>` (`backTo` in `apps/settings-page/ui.ts`). It goes back in history after in-site navigation, otherwise to the parent.
- The chat (`apps/ai`) and its top-right button come with the layout.
- `transition.client.ts` (loaded by `apps/theme`'s `theme.client.ts`) animates page changes: sideways toward the side the new tab sits on in the nav order, and a slight zoom going into or out of a page.
