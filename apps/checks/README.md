# checks

Marks that show whether a number on a page matches its source. Each number is matched, off or not checked yet. Checks are plain code: Claude never sets a status.

## What the owner sees

- A mark right after a number: a green check (matches), an orange ! (off, or a rule broke), a grey ring (not checked yet) or a grey "Typed in" label (the page shows typed numbers). Only the icon shows. Hovering it, or focusing it with the keyboard, shows its words in a small tooltip ("Off by 110"; a big gap is short, "Off by 2.0M", and exact in the panel). Each mark has a name for screen readers, such as "SQLs: off by 110". A tap or click opens the panel.
- When a number is off against an outside total and a rule is also broken, the mark gives the gap and the panel lists the rule problem second. A code error always comes first.
- A calculated number whose only trouble comes from a number it uses shows "Uses SQLs" in grey with a small mark. It is not counted in "3 numbers to check".
- Tapping a mark opens a panel: the number and dates, the problem in one sentence, the source, the definition with an Approve button, each total from the source and who gave it, each rule's result, a form to type in the source's total for a finished month, "Copy the fix for my Claude", "Explain the gap" (opens a chat with the numbers filled in; nothing is sent until the owner sends it) and "Stop checking this".
- `/checks` lists every number with its value, status and who confirmed it, problems first, with a period picker, a list to confirm last month's totals, numbers that have no check and numbers that were stopped.
- Visitors see no marks and get no Checks page.

Approve, type a total, remove a total, stop or restart a check, and the Settings switch need a signed-in team member. Claude's own browser and agent runs are refused, and the person's name comes from the signed-in member.

## How an app adds checks

In `apps/<app>/app.ts`: `export const plugs = { checks: "./checks" }`. Then `apps/<app>/checks.ts` exports:

```ts
import { type Metric, noDoubleCount, noMissingDays } from "@app/checks/api.ts";

export const metrics: Metric[] = [{
  key: "funnel.sqls",              // app.name
  label: "SQLs",
  source: "HubSpot",
  definition: "Leads that sales accepted as a real business buyer.",
  unit: "count",                   // "count", "usd" or "percent"
  value: (from, to) => readFromTheSameFunctionThePageUses(from, to),
  rules: [noMissingDays(daysWithRows), noDoubleCount(channelsWithRows, "SQLs")],
}];
export const stored = () => ["funnel.sessions"]; // optional: numbers kept with no check yet
```

- `value(from, to)` returns `undefined` when the page has no number. Use the page's own function so the check and the page cannot differ.
- `typedIn(from, to)` is true while the page shows typed numbers. `uses: [key, ...]` makes a calculated number take the worst status of the numbers it uses.
- Rules: `noMissingDays`, `noDoubleCount`, `partsAddUp`, `sameAs`, `sameDates`. A rule returns a sentence or `undefined`.
- `noMissingDays(days, lag = 2, minRun = 3)` flags a hole of `minRun` days or more in a row, so a quiet weekend with no rows passes. A gap of one or two days shows up only through an outside total.
- `noDoubleCount` flags "all" beside split channels, and channel names that are the same once case, spaces, dashes and underscores are ignored ("google ads" and "google_ads").
- `perLoad(fn)` wraps a function that reads the app's tables so that one page load reads each set of arguments once. Wrap the app's query helpers in `checks.ts` with it; without it a page with many numbers repeats the same query for every number and month. Outside a load it reads every time.
- In a page: `const checks = await loadChecks(ctx, from, to)`, then `${checks.badge("funnel.sqls")}` and `${checks.notice(keys)}` for the "3 numbers to check" line.
- Placing marks: put the icon right after the number, centred on the number's height with a small gap, and keep the unit alone underneath in full. Give the number `shrink-0 whitespace-nowrap` so it never wraps or shrinks. Cards keep the height they have without checks. Never shorten the page's own words to fit the icon. The words ("Off by 176", "Uses SQLs") show as a tooltip on mouse hover and keyboard focus and are in the icon's name for screen readers; a tap or click opens the panel, whose first line gives the same words. Put the notice on the page title's line (`noticeLink` is a 16px pill inside a 40px tap target, so it adds no height). Month ranges end on `monthEnd(from)`. `loadChecks(ctx, from, to, { quiet: true })` hides the mark on numbers that are not checked yet.
- Ask the owner for each definition in their words. Never approve one yourself: the owner approves it in the panel.

## In a push

`pushReply(app, from, to)` returns the plain text to answer a push with: how many numbers matched, each problem with its numbers and dates and what to pull again, the totals still missing, one example totals row, and "Never change a number to make it match." `recordTotals(rows, who)` saves totals (every row is checked before any is written) and `TOTALS_INPUT` is the JSON Schema for an MCP tool.

Words for the owner's Claude: "Send the daily rows, including 0 for days with none. Also send one total per metric per finished month, taken from the source's own count or report, and say which list or report. Do not add up the rows you are sending."

## Turning checks off

Settings, Checks: "Show checks on my pages". Off means pages show no marks, the push reply says checks are off, and `/checks` says so with a button to turn them on. Totals sent while off are still saved, and saved totals and approvals are kept. Claude can still write the switch, the approvals and the stopped numbers straight into the site's database, and that is accepted; the site's Claude never writes those tables (`checks_approvals`, `checks_stopped`, `checks_totals` and the `checks.show` setting), and only the owner approves, stops or switches. "Stop checking this" in a panel stops one number: no mark, left out of the push reply, listed under "Not checked" with "Check again".

## Removing Checks

1. In every app that uses it: take out the `badge` and `notice` calls and the `loadChecks` line, delete `apps/<app>/checks.ts`, delete the `checks` line from the app's `plugs`, and take out any `recordTotals` or `pushReply` calls in its push tools.
2. Take `"checks"` out of the nav list in the root `app.ts` if it is there.
3. Publish and open those pages to see they work.
4. Delete `apps/checks` and its entry in `plugins/installed.json`.

The apps' own numbers stay.

## Tests

`deno test --allow-env --allow-read --allow-write --allow-net apps/checks`
