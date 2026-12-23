# Snow

`/snow` (and `/snow/<resort>`): snowfall, forecasts and snowpack for the resorts the owner follows, like OpenSnow but built on free data. It is a plugin: its code is shared with other sites, and everything about one owner (resorts, parking, outfit, the powder amount) is rows and settings. Never write those into the code.

## Names

This file writes names short. In the database and in code outside this plugin, put `ghuinker__ravel_plugins__` in front of each: tables (`snow_resorts` is `ghuinker__ravel_plugins__snow_resorts`), setting keys (`snow.powderInches`), the notification type (`snow.powder`), and the job, which is `ghuinker__ravel_plugins__snow/snow-refresh`.

## Adding a resort

A new site has no resorts. Call `addResort` from `@plugins/ghuinker/ravel-plugins/snow/db.ts` in a one-off script, or insert the row:

```ts
addResort({ name: "Winter Park", region: "Colorado", lat: 39.8868, lon: -105.7625, base_ft: 9000, summit_ft: 12060,
  snotel: "1186:CO:SNTL", snotel_name: "Fool Creek", tz: "America/Denver", status_url: "https://www.winterparkresort.com/the-mountain/mountain-report" });
```

`snotel` is the nearest USDA station (empty outside the US), `tz` is the resort's time zone (the site's when left out), `status_url` its public trail status page (may be empty). Then start the job `ghuinker__ravel_plugins__snow/snow-refresh` with `{ resort: id }`. Also worth filling, from the resort's own pages:

- `snow_resorts.aliases`: other names a calendar event may use, lowercase, comma separated ("wp,mary jane").
- `snow_resorts.parking_tip`, `parking_url`, `roads_label`, `roads_url`, and one `snow_parking` row per lot (`resort_id`, `name`, `price`, `note`, optional `lat`/`lon`, `position`).
- `snow_fits` (`name`, `gear`, `feels` in °F, `note`, `created_at`): what the owner wears and how cold it felt. Ask them; the first row is the baseline.

## Plugs

Snow reads nothing from other apps' tables. A site app offers what it has: `export const plugs = { snow: "./snow" }` in its `app.ts`, and `snow.ts` next to it exports either or both of:

```ts
export type CalEvent = { uid: string; title: string; location: string; start: number; end: number; allDay: boolean }; // start and end in ms
export type SkiTrack = { href: string; day: string; gainM: number; distanceM: number; route: { t: number[]; lat: number[]; lon: number[]; ele: (number | null)[] } };

export function events(from: number, to: number): CalEvent[];                       // calendar events overlapping the window
export function skiTracks(lat: number, lon: number, meters: number): SkiTrack[];    // ski and snowboard days recorded near the point
```

`href` is the page of that day, `day` is YYYY-MM-DD, and `t` counts seconds along the route. For a calendar with `eventsBetween` and a workouts app with `workouts` and `workout_tracks` tables:

```ts
// apps/calendar/snow.ts
export { eventsBetween as events } from "./db.ts";

// apps/workouts/snow.ts
import { db } from "@ravel/db.ts";

export function skiTracks(lat: number, lon: number, meters: number) {
  const degrees = meters / 111_320;
  const rows = db.prepare(`SELECT w.id, w.day, w.elevation_gain, w.distance_m, t.points FROM workouts w JOIN workout_tracks t ON t.id = w.id
    WHERE (w.type LIKE '%ski%' OR w.type LIKE '%snowboard%') AND w.type NOT LIKE '%mobil%' AND ABS(w.lat - ?) < ? AND ABS(w.lon - ?) < ?`)
    .all(lat, degrees, lon, degrees / Math.cos(lat * Math.PI / 180)) as { id: number; day: string; elevation_gain: number | null; distance_m: number; points: string }[];
  return rows.map((row) => ({ href: `/workouts/${row.id}`, day: row.day, gainM: row.elevation_gain ?? 0, distanceM: row.distance_m, route: JSON.parse(row.points) }));
}
```

## Settings, job and notification

Settings → Snow has `snow.powderInches`. The job is `snow-refresh`, the notification type `snow.powder`, and the Home card comes through `plugs.home`.

## How it works

- **Data**: Open-Meteo (hourly forecast at base, mid and summit elevation, daily snowfall for the season so far and ten days ahead, four weather models side by side: GFS, ECMWF, ICON, GEM) and USDA SNOTEL stations (measured snow depth, water in the pack, 1991-2020 median). What the resort itself reports (lifts, runs, base depth, 24/48-hour and season snow) comes from its status page, below.
- **Network**: the refresh job calls Open-Meteo and SNOTEL directly.
- `db.ts`: tables `snow_resorts` (name, slug, coordinates, base/summit feet, linked SNOTEL station, time zone, alerts switch), `snow_trip_pins`, `snow_hourly` (per band), `snow_days` (mid-mountain daily snowfall: season history and forecast), `snow_models`, `snow_pack`. Adding a resort is a row; everything else follows from it. A new site has none.
- `sources.ts`: fetchers and parsers (parsers take raw JSON so tests can feed samples).
- `refresh.ts`: job `snow-refresh`, at 5am, noon and 5pm where the owner is (and on Refresh now), or for one resort when started with `{ resort }`. Each source fails on its own (`snow_resorts.error`). Sends the `snow.powder` notification (once per resort per day) when the next 24 hours at mid-mountain reach Settings → Snow → Powder alert (default 8″; 0 = off; each resort has its own switch).
- **Look**: `/snow` (`overview.ts`) is Up next (the next calendar ski trip, or with none the best bet for the weekend: a big countdown over the resort's own map, flakes when it's snowing), Your season (this season against last: days, vertical, runs skied, lifts ridden, and a bar for each recent ski day, all from the offered ski days), the Storm tracker (snow per day for eight days at every resort, your trip days outlined), Where to ski (a map card per resort ordered by `score` for the weekend: feels vs baseline, weekend snow, lifts or runs open, how much of it you've skied) and Coming up. A resort page (`detail.ts`, `resortPage`) is the map on top (tap it for the full-screen map; from 1100px the map is sticky on the left) over a sheet of lists: a verdict sentence, Today/Tomorrow/This weekend (morning and afternoon, the cold gauge against the baseline, hour by hour), Next days, Getting there, On the mountain (lifts open with hours), You here (your ski days) and the snow story (10 days, hours, models, up the mountain). `powderRating`, `dayOutlook` and `bestDay` name each day. Shared pieces (day tiles, `coldBlock`, `verdict`, `row`) are in `parts.ts`. `runMapSvg(map, fill, aspect)` draws the small maps; pass the box's aspect so the picture is framed for it.
- **Which day it shows**: `focusDay` (`stats.ts`): on a ski day (Saturday, Sunday, or any day of a calendar trip to that resort) the page shows today's morning (9–12) and afternoon (12–4) until 5pm and tomorrow's after it, when tomorrow is a ski day too; otherwise the coming weekend (`trips([6, 0], …)`). `snowArrival` finds when the next real snow starts (0.3″ within six hours). The cold gauge is the lowest 9–4 temperature less wind chill (`feelsOf`); `snow_fits` (first row = the baseline outfit; none to start with, and with no rows the comparison hides; add one when the owner says what they wear) is compared as +/− degrees, with the outfit in a hover/tap note.
- **Trips** (`trips.ts`): events a site app offers (see Plugs; without them there are no trips) whose title or place names a resort (its name or `snow_resorts.aliases`, as whole words: WP, Mary Jane) are trips; events at the same resort within two days merge. Ski events that match no resort ("Ski trip with friends") stay as unmatched trips. The ⋮ on Up next points an event at another resort (`snow_trip_pins`, by calendar uid). No "I'm here" button: the calendar says where you are.
- **Getting there** (`parking.ts`): `snow_parking` rows per resort (name, price, rule, optional pin), a one-line `parking_tip`, `parking_url`, the road or pass to check (`roads_label`, `roads_url`, a state road conditions link; live conditions are not read) and `snow_fits`. None to start with: read them from the resort's own pages when adding it. Rates change every season.
- **Your ski days** (`garmin.ts`): from the ski day routes a site app offers (see Plugs; without them the history is empty), within 10 km of a resort. Each route is split into descents and climbs (elevation drop between points); a run counts as skied when half its OSM points are within 45 m of a descent, a lift as ridden within 60 m of a climb. The watch route is thinned (about 500 points a day), so a few runs can be missed or over-counted. Shown in "You here", the overview and the map's Skied view; results are cached in memory by the days' links.
- **Map** (`runs.ts` payload, `snow.client.ts`): the small map is server-drawn SVG over OpenTopoMap tiles; tapping opens a full-screen map drawn in the browser (drag, pinch, wheel, +/−, a locate button, parking pins that open their rule, a Today/Skied switch). "Map for no signal" saves the tiles around the resort (zoom 12–16, about 400 tiles, 8 MB) in the browser's Cache Storage (`snow-tiles-v1`), which both maps read first; it saves itself when a trip is within 10 days. Cache Storage needs https, so it can't be tried on the plain http test address.
- **Resort report**: `parseReport` also reads lifts open, base depth, last 24/48 hours and season total from the same rendered page text (whatever that page shows; Big Sky only gives 24 hours), stored as JSON in `snow_resorts.report` and shown in the "Reported by the resort" row.
- **Runs open**: each resort has a `status_url` (its public trail status page; empty until set when the resort is added). The refresh loads it with `browser.page()` (needs Docker), waiting for the trail count to appear (Steamboat never fires `load`; a fixed 8 s wait is the fallback), and `parseRunsOpen` reads the rendered text ("5 / 171 OPEN TRAILS", or "TRAILS OPEN 0 of 318"). The count shows as "N of M runs open" on the resort card and hero. A page that fails to load or parse clears the count and never counts as a refresh failure. Columns `runs_open`, `runs_total`, `runs_at` on `snow_resorts`.
- **Runs map**: `runs.ts`. `parseRunList` reads each trail's name and OPEN/CLOSED from the status page text (pages that list trails: Winter Park, Steamboat). Copper and Big Sky read their own JSON feeds instead (`feeds.ts`: Copper's `api.coppercolorado.com/api/v1/dor/drupal/trails` and `/lifts`, Big Sky's `/api/reportpal`), which name every run and lift with hours; the page is still read for the snow report. The run lines are fetched for every resort. A resort with no per-run status at all (`RunMap.unknown`) draws every run in its difficulty colour with a chip saying open status isn't published. Tables `snow_runs` (status per run, replaced each refresh) and `snow_pistes` (downhill run lines from OpenStreetMap via Overpass, kept 30 days, mirrors tried in turn; `snow_pistes_at`). `runMap` joins them by `runKey` (lowercase, no punctuation, no trailing "trail"); unmatched runs aren't drawn. Lifts (`snow_lifts`, OSM aerialways; their status and hours are stored in `snow_runs` under `lift:<key>`, read by `parseLiftList`; `chairHours` gives first and last chair) are drawn as dark lines. `runMapSvg` lays OpenTopoMap tiles (Web Mercator, zoom picked to stay under 30 tiles, framed on what is open) under the lines: closed runs dashed and faint, open runs in their difficulty colour (no names on the small map), only when a map exists. An empty or failed page read keeps the last run list.
- **Snowpack vs last year**: the refresh also stores last season's SNOTEL readings in `snow_pack` (days before this season's Oct 1); `packVsLast` (`stats.ts`) pairs the newest reading with the same date a year ago, shown as "Snowpack vs last year" on the resort page (`lastYearSection`) with both depth curves (`seasonLines`).
- **Home card** (`home.ts`, `plugs.home`): the next trip (or the weekend's best bet) over its map with the countdown, and a tile with last and next 24 hours for up to three resorts.
- **iOS**: the page bars are native. `/snow` has a ⋮ menu (Refresh now, "It's <resort>" pins for the next trip, Ask AI) and the up-next kebab is hidden. A resort page has Back / Close map on the left and, with the full-screen map open, a locate button and Today's runs / Where I've skied in the ⋮; the map's own close, mode and zoom controls hide (`sn-fs-native`) and `snowMap.close`, `snowMap.mode` and `snowMap.locate` drive it through the signals `snmap`, `snmode` and `snhas`.
- `stats.ts` (windows, season start, pack percent, ratings, outlook), `snapshot.ts` (what one resort's pages read), `charts.ts` (SVG bars), `detail.ts` (the resort page), `overview.ts` (the Snow page), `actions.ts` (`refresh`, `alerts`, `remove`, `pin`), `index.ts` (the two pages), `stale.ts` (opening a page on data more than 6 hours old queues one refresh), `plugs.ts` (what the site offers).
- Forecast snow is Open-Meteo's own water-to-snow ratio; mountain snow can differ, so the model grid shows how much the models agree.
