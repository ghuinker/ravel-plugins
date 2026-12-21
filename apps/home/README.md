# home

`/`: a RavelUI greeting header ("Good morning", or afternoon, evening, with a small loop and the date), the ask box, and a grid of cards (each a RavelUI `panel`). Home itself draws only that head and the grid; **every card comes from another app**, so installing or deleting an app adds or removes its card and Home never imports it. Colours come from the space theme (`--ui-*` tokens). Visitors get an empty page.

## Putting a card on Home

An app lists `home: "./home"` in its `plugs` (`apps/goals` uses `"./spark/home"`); that file exports `cards: HomeCard[]` (type `HomeCard` in `@ravel/ui/home_card.ts`):

- `id` (unique), `order` (lowest first; a phone is one column in this order; the apps leave gaps of ten), `size` (4, 6, 8 or 12 of 12 columns from 1100px wide) and `tall` (two rows high).
- `render(ctx, index)`: the card's HTML, usually `homeCard(index, title, body, { href, sheet, count, tone, className })` from `@ravel/ui/home_card.ts` (a panel whose title links or opens a sheet, a muted count, the body). `index` is its place in the rise-in stagger. A slow card returns a `slot()` with a skeleton (`apps/dev/home.ts`, `apps/tasks/home.ts`). A card that throws is logged and left out.
- Pieces for the body: `dots`, `stepDots`, `CHEV` and the `h2-*` classes in `home.css` (tables with a header of muted labels and rows on one grid, chips `h2-chip` / `h2-ok` / `h2-hot` / `h2-warn`, short lists `h2-list` / `h2-line`, `h2-empty`). A card's own parts are styled in its app (`apps/<app>/home.css`, loaded with `styles()` in the card).
- Actions a card posts live in the same file (`export const actions`).

Who adds what (`order`, `size`): Assistant `apps/assistant/home.ts` (Your day 10/8, Upcoming 20/4, For you 40/4, Next steps 50/4), Tasks `apps/tasks/home.ts` (Tasks 30/8 tall, with the add field and checks), Habits 60/6, Days since 70/6, Workouts 80/6, Spark (`apps/goals/spark/home.ts`) 90/6, Finances 100/4, System (`apps/dev/home.ts`) 110/4, Planit 120/4, Notes 130/12.

## Files

- `index.ts`: the page (inside `screen({ inline: true })`): `pageHeader`, in the iOS app also the buttons apps plug into the shell's `top` plug (a Today popover, say) at the top right (the native bars have no such group), ask box and the grid of cells (one per card, `--span` and `--rows` set from `size` and `tall`).
- `cards.ts`: `homeCards()`, every installed app's `home` plug, one per id, in order (`plugModules` from `@ravel/plugs.ts`).
- The card type and what cards draw with (`homeCard`, `dots`, `stepDots`, `CHEV`) are in the SDK: `@ravel/ui/home_card.ts`, styled by `home_card.css`.
- `hello.ts`: the greeting and the date in the owner's current zone.
- `ask.ts`: `askBox()`, the one-line input under the greeting (a pill form; `.bt-ask` in `home.css` adds the focus glow). Enter sends the text to a new chat tab and opens the chat panel (`$chatOpen`); `task:` still adds tasks without the AI.
- `home.css`: the frame, head, grid and the shared card, table, chip, dot and list styles. `home.test.ts`: the greeting, card order and the card frame.
