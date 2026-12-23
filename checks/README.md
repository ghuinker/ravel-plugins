# Data verification

Watches the numbers on a page and marks one that is wrong. A number that passes shows nothing. Read this before building or changing a page with business numbers, when the owner asks to check numbers, and when a message says a number is wrong.

## When checks are on

- Turn them on the first time a page shows real business numbers (sales, ad spend, invoices, a pipeline, anything reported to a boss, client or accountant), or when the owner asks to check numbers, on any kind of site. Just do it as part of the work.
- Habits, workouts, food logs and home budgets get checks only when the owner asks.
- A page whose rows are all typed in, with no order or invoice numbers, gets checks when its data starts coming from a service, file or sheet, or when the owner asks.
- Checks run while the `checks` plugin is on (`plugins.json`). Turning it off, when the owner asks, keeps saved totals and approvals.

## Listing the numbers

Each app with numbers has a `checks.ts`, named in its `app.ts` with `export const plugs = { checks: "./checks" }`. It only runs while the plugin is on, so it imports from `@plugins/ghuinker/ravel-plugins/checks/api.ts` directly:

```ts
import { type Metric, noRepeats } from "@plugins/ghuinker/ravel-plugins/checks/api.ts";
import { orderCount, repeatedOrders } from "./data.ts";

export const metrics: Metric[] = [{
  key: "sales.orders", // letters, digits, dots, dashes
  label: "Orders",
  source: "your shop's report", // reads after "What … says"
  definition: "Orders placed in these dates, each order number once, cancelled ones left out.",
  unit: "count",
  value: orderCount, // (from, to) => number | undefined
  rules: [noRepeats(repeatedOrders, "order")], // (from, to) => the order numbers that came in twice
}];
```

A page has to keep working with the plugin off, so it reaches the badge through `pluginApi`, declaring what it uses:

```ts
import type { Raw } from "@ravel/html.ts";
import { pluginApi } from "@ravel/plugins.ts";
import type { Ctx } from "@ravel/types.ts";

type Checks = { loadChecks(ctx: Ctx, from: string, to: string): Promise<{ badge(key: string): Raw | "" }> };

// in the page:
const checks = await (await pluginApi<Checks>("ghuinker/ravel-plugins/checks"))?.loadChecks(ctx, from, to);
```

Then `${checks?.badge("sales.orders")}` right after the number. It draws nothing with the plugin off.

- `value` and the page call the same function, so a check reads exactly what the owner sees.
- `unit`: "money" when `value` returns whole cents, "dollars" when it returns dollars, else "count" or "percent".
- `definition` is what the owner approves: plain words saying what is counted and what is left out. When the calculation changes, change the words to match.
- Dates are real: end a month with `monthEnd(from)`, and a range that is still running today. A number for one fixed period (a saved snapshot) returns undefined outside its dates.
- `uses: ["sales.orders"]` on a number worked out from others. `typedIn: () => true` on a figure the owner types in as the finished number. A total added up from typed rows is a calculation and gets its rules.

## Rules, by the mistake they catch

Give each number every rule that can fail for it. List a number only when it has a rule or a source total to compare with; without one of those nothing is checked.

| Mistake | Rule |
|---|---|
| The same order or invoice twice | `noRepeats(repeats, "order")` |
| Days with no data. A gap with nothing after it is late data, in a finished month too: silent up to 4 days, then the owner's | `noMissingDays(daysWithRows)` |
| An "all" row added to channel rows, or one channel spelled two ways | `noDoubleCount(channels, "ad spend")` |
| A rate counting results from a channel with no input (input with no results yet passes); results go first | `sameChannels({ label: "Conversions", channels }, { label: "Clicks", channels })` |
| Parts that miss the total | `partsAddUp(["sales.online", "sales.shop"], "sales.total")` |
| Two places showing different figures for one thing: the owner says which is right | `sameAs("home.revenue")` |
| A ratio of data that stops more than 3 days apart (`{ within: 7 }` changes that): late data when the early side has nothing later, a mistake when it went on | `sameDates({ label: "Spend", lastDay }, { label: "Sales", lastDay })` |

A figure dated once a month gets no day-by-day rules (`noMissingDays`, `sameDates`).

`noRepeats` takes an id that belongs to the order, such as an order or invoice number, and an import keeps the source's. Rows without one can be two real sales on the same day: leave them in, and ask the owner when they look alike.

With one row per order, a repeat is rows with the same order number and the same details (date, customer, items, total): count it once, publish, and name the order numbers in your reply so the owner can say if they were separate sales. Rows that share a number and differ can be the lines of one order or a correction: ask first. When an export has one row per item, an order number on several rows is one order: add every row, count distinct order numbers, and have `noRepeats` return only orders that came in twice. Two identical rows there can be two of the same item: ask before leaving one out.

## The definition card

Once the owner's own data is in (sample rows get no card), add `spaces/main/apps/sales/checks-card.ts` to the app with this one line, publish, and run `ravel chat show spaces/main/apps/sales/checks-card`:

```ts
export { actions, card as default } from "@plugins/ghuinker/ravel-plugins/checks/api.ts";
```

A definition says what the number should count, so fix the calculation first and show the card after. When the owner's data arrives after the page is built (a paste, a sync), show the card in your next reply. The owner approves there. Approval is theirs alone. When they answer "Not quite", change the calculation and its definition to what they describe, publish and show the card again.

## Totals from the source

A total is the source's own figure for a finished period, from its count or report rather than a sum of the rows you synced. Money is in dollars.

- Connected service: the sync job pulls totals and calls `recordTotals(rows, { by: "claude" })`, reached through `pluginApi("ghuinker/ravel-plugins/checks")` like the badge, so the sync works with the plugin off; each row is `{ metric, from, to, value, how: "list" | "report" | "query", note }`.
- A report the owner uploaded that carries the source's own totals counts: record them with `how: "report"` and a note naming the report and its date.
- Otherwise ask for the figure for one finished month. Record what they say under their name, with `recordTotals([row], { by: "person", name: "Dana" })`, run like the command below.

## Running checks yourself

From the site folder (in a worktree use `RAVEL_SPACES="$(realpath data)"`, which runs your new code on the live data):

```sh
RAVEL_SPACES="$PWD/../spaces" deno eval 'import { evaluate } from "@plugins/ghuinker/ravel-plugins/checks/api.ts";
for (const e of await evaluate("2026-01-01", "2026-11-30")) console.log(e.mark.key, e.mark.status, e.forClaude, e.forOwner)'
```

`forClaude` is a calculation mistake for you to fix. `forOwner` is the owner's to settle: a difference from the source, two places that disagree, or data that hasn't arrived.

## Messages about a wrong number

- "calculated wrong" after publishing: fix a clear mistake (a repeat, a rate over different channels), publish, and give the old and new figure in the reply. For a rate over different channels, say what you left out so they can have it back. When the fix turns on what the number should mean (gross or net, which leads count, which spend is included), or two pages disagree and either could be right, ask the owner first and leave the figure as it is.
- "still wrong after a fix": tell the owner in one sentence which number is wrong.
- "Explain what is wrong with …" from a mark's panel: explain, and change nothing.
- Data, rules and definitions stay as they are when a number fails: editing them to pass hides the mistake. A repeated row is fixed where it is counted or imported.

## After new data arrives

Ravel re-reads the numbers every morning. A sync job starts a check when it finishes, as its last line, with `job` from `@ravel/job.ts`:

```ts
await job.start("ghuinker__ravel_plugins__checks/checks-watch").catch(() => {});
```

The catch keeps the sync working when the plugin is off. Each call starts its own check, so a sync that ends during a check is still read the same day. A new calculation mistake gets one run of yours to fix and publish it; the owner is told the old and new figure, or that it still fails. What the owner settles goes to them once.

## Checking a page that already exists

"Could you check my numbers?" is about the page they have open, starting with the dates on it.

1. Read how each number is calculated. Turn the plugin on and write its rules through the page's own functions.
2. Run them over all past data, and over the dates they're looking at.
3. Fix a clear mistake (a repeat, a rate over different channels) and publish, saying which channels you left out so they can have them back. Ask first in the other cases: what the number should mean (gross or net, which leads count, which spend is included), or two pages that disagree where either could be right. Leave those figures as they are.
4. Tell them in a sentence or two: what was wrong, the old and new figure, what is still unknown. With more findings than fit, give the most important ones, say how many other differences there are and offer the list.
5. Show the definition card.
6. Pull the source's total when the service is connected, else ask for it for one finished month.

Until a source total agrees, say that nothing else looks wrong but it hasn't been compared with the source. Call numbers right only after a total agrees.

## When the owner asks

Keys are in the app's `checks.ts`. From the site folder (`data/main/data.db` in a worktree):

- "Stop checking orders": `sqlite3 ../spaces/main/data.db "INSERT OR REPLACE INTO ghuinker__ravel_plugins__checks_stopped VALUES ('sales.orders', 'Dana', unixepoch() * 1000)"`, with their name.
- "Check it again": `sqlite3 ../spaces/main/data.db "DELETE FROM ghuinker__ravel_plugins__checks_stopped WHERE metric = 'sales.orders'"`
