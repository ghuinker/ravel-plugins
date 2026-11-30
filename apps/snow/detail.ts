// One resort as an app page: the map on top (tap it for the full-screen map), then a sheet of lists: how skiing is today, the days ahead, getting there, the mountain, your own history and the snow story.
import { html, raw } from "@ravel/html.ts";
import { chartOnly, disclosure, list, nothing, section, stats } from "@app/design-system/api.ts";
import { addDays } from "../../lib/time.ts";
import { midFt, type Band } from "./db.ts";
import { dayBars, hourBars, inches, ring, seasonLines, type Hour } from "./charts.ts";
import { MODELS, type ResortReport } from "./sources.ts";
import { scenery } from "./scenery.ts";
import { seasonStart, sky, spread } from "./stats.ts";
import type { Snapshot } from "./snapshot.ts";
import type { SkiHistory } from "./garmin.ts";
import { mapPayload, runMap, runMapSvg, type RunMap } from "./runs.ts";
import { runsText } from "./text.ts";
import { arrivalLine, cap, coldBlock, dateText, dayTile, feelsFor, partTile, row, tripDates, verdict, WEEKDAY_SHORT, type Html } from "./parts.ts";
import { daysUntil } from "./trips.ts";

const MODEL_DAYS = 7;
const FORECAST_DAYS = 10;
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" });
const dayOf = (day: string, short = false) => (short ? WEEKDAY_SHORT : WEEKDAY).format(new Date(`${day}T12:00:00Z`));
const feetText = (feet: number) => `${feet.toLocaleString("en-US")} ft`;
const BAND_LABEL: Record<Band, string> = { summit: "Summit", mid: "Mid-mountain", base: "Base" };
const MAP_MARGIN_DEG = 0.012;
const AUTO_SAVE_DAYS = 10;

function forecastBody(snap: Snapshot): Html {
  const ahead = Array.from({ length: FORECAST_DAYS }, (_, index) => addDays(snap.today, index));
  const byDay = new Map(snap.days.map((row) => [row.day, row.snow_in]));
  return chartOnly(dayBars(ahead.map((day, index) => ({ label: index === 0 ? "Today" : dayOf(day), value: byDay.get(day) ?? 0 }))));
}

function hourlyBody(snap: Snapshot): Html {
  const first = snap.hours.findIndex((row) => row.time > snap.nowHour) - 24;
  const shown = snap.hours.slice(Math.max(0, first), Math.max(0, first) + 24 + 48);
  const hours: Hour[] = shown.map((row) => ({
    value: row.snow_in, past: row.time <= snap.nowHour,
    tick: row.time.endsWith("T00:00") ? dayOf(row.time.slice(0, 10), true) : undefined,
  }));
  if (!hours.length) return nothing("No hourly forecast yet.");
  return shown.some((row) => row.snow_in >= 0.05) ? chartOnly(hourBars(hours)) : nothing("No snow in the hours around now.");
}

function modelsBody(snap: Snapshot): Html {
  const days = Array.from({ length: MODEL_DAYS }, (_, index) => addDays(snap.today, index));
  const found = new Map(snap.models.map((row) => [`${row.day}|${row.model}`, row.snow_in]));
  if (!snap.models.length) return nothing("No model forecasts yet.");
  const scale = Math.max(1, ...snap.models.map((row) => row.snow_in));
  const header = html`<span></span>${days.map((day) => html`<span class="sn-mh t-muted">${dayOf(day)}</span>`)}`;
  const rows = MODELS.map((model) => html`<span class="sn-ml">${model.label}</span>${days.map((day) => {
    const value = found.get(`${day}|${model.id}`);
    return value === undefined ? html`<span class="sn-cell t-muted">–</span>` : html`<span class="sn-cell" style="--a:${Math.min(1, value / scale).toFixed(2)}">${Math.round(value * 10) / 10}</span>`;
  })}`);
  const mean = html`<span class="sn-ml">Range</span>${days.map((day) => {
    const values = MODELS.flatMap((model) => found.get(`${day}|${model.id}`) ?? []);
    const { min, max } = spread(values);
    return html`<span class="sn-cell sn-range t-muted">${values.length ? (max - min < 0.5 ? inches(max) : `${Math.round(min)}–${Math.round(max)}`) : "–"}</span>`;
  })}`;
  return html`<div class="sn-models" style="--n:${MODEL_DAYS}">${header}${rows}${mean}</div>`;
}

function packBody(snap: Snapshot): Html {
  if (!snap.resort.snotel) return nothing("No SNOTEL station is linked to this resort.");
  if (!snap.pack) return nothing("Waiting for the first station reading.");
  const { pack } = snap;
  return html`<div class="sn-pack">
    ${ring(pack.percent, pack.percent === null ? "–" : `${pack.percent}%`)}
    <div class="sn-packnums">
      ${pack.depth !== null ? html`<div><b>${Math.round(pack.depth)}″</b> <span class="t-muted">deep</span></div>` : ""}
      ${pack.swe !== null ? html`<div><b>${pack.swe}″</b> <span class="t-muted">of water</span></div>` : ""}
    </div></div>`;
}

const MOUNTAIN = "0,100 22,52 34,64 60,4 76,38 88,28 100,100";
const MARKER_TOP: Record<Band, string> = { summit: "6%", mid: "42%", base: "76%" };

/** The three heights drawn on a mountain: temperature, wind and the next day's snow at each. */
function bandsBody(snap: Snapshot): Html {
  const markers = snap.bands.map(({ band, feet, now, next24 }) => {
    const wind = now?.wind_mph != null ? `wind ${Math.round(now.wind_mph)} mph` : "";
    const detail = [feetText(feet), wind, next24 > 0 ? `${inches(next24)} in 24h` : ""].filter(Boolean).join(" · ");
    return html`<div class="sn-mk" style="top:${MARKER_TOP[band]}">
      <div class="sn-mk-text"><div class="sn-mk-name">${BAND_LABEL[band]}</div><div class="sn-mk-detail t-muted">${detail}</div></div>
      <span class="sn-mk-line"></span><b class="sn-mk-temp">${!now || now.temp_f === null ? "–" : `${Math.round(now.temp_f)}°`}</b><span class="sn-mk-dot"></span>
    </div>`;
  });
  return html`<div class="sn-mtn"><svg class="sn-mtn-shape" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${MOUNTAIN}"/></svg>${markers}</div>`;
}

/** What the resort itself reports, read from its status page. */
function reportBody(snap: Snapshot): Html {
  let report: ResortReport | null = null;
  try { report = snap.resort.report ? JSON.parse(snap.resort.report) as ResortReport : null; } catch { report = null; }
  if (!report) return nothing("The resort's page hasn't been read yet.");
  const count = (value: { open: number; total: number } | null) => (value ? `${value.open} of ${value.total}` : null);
  const inchesOrNull = (value: number | null) => (value === null ? null : `${value}″`);
  const items = [
    { label: "Lifts open", big: count(report.lifts) }, { label: "Runs open", big: count(report.runs) },
    { label: "Base depth", big: inchesOrNull(report.baseIn) }, { label: "Last 24 hours", big: inchesOrNull(report.in24) },
    { label: "Last 48 hours", big: inchesOrNull(report.in48) }, { label: "Season total", big: inchesOrNull(report.seasonIn) },
  ];
  if (items.every((item) => item.big === null)) return nothing("The resort's page didn't report any numbers.");
  return stats(items.map((item) => ({ label: item.label, big: html`${item.big ?? "–"}` })));
}


const temp = (value: number | null) => (value === null ? "–" : `${Math.round(value)}°`);
const chartBox = (body: Html) => html`<div class="sn-chartbox">${body}</div>`;
const card = (body: Html, cls = "") => html`<div class="t-widget sn-pad ${cls}">${body}</div>`;

/** Hour by hour for one ski day, 8am to 4pm: temperature, gusts and snow. */
function hourStrip(snap: Snapshot): Html | "" {
  const day = snap.focus?.day ?? snap.weekend?.days[0]?.day;
  if (!day) return "";
  const hours = snap.hours.filter((row) => row.time.startsWith(day) && Number(row.time.slice(11, 13)) >= 8 && Number(row.time.slice(11, 13)) <= 16);
  if (!hours.length) return "";
  const label = (time: string) => { const hour = Number(time.slice(11, 13)); return `${(hour + 11) % 12 + 1}${hour < 12 ? "a" : "p"}`; };
  return html`<div class="sn-hours" role="list">${hours.map((hour) => html`<div class="sn-h" role="listitem"><span class="sn-h-t t-muted">${label(hour.time)}</span><b>${temp(hour.temp_f)}</b><span class="sn-h-w t-muted">${hour.gust_mph === null ? "" : Math.round(hour.gust_mph)}</span><span class="sn-h-s">${hour.snow_in >= 0.05 ? inches(hour.snow_in) : ""}</span></div>`)}</div>
    <div class="sn-h-key t-muted"><span>Temp</span><span>Gusts mph</span></div>`;
}

/** How skiing is today (or tomorrow, or this weekend): the parts of the day, how cold, hour by hour. */
function todaySection(snap: Snapshot): Html {
  const { focus, weekend } = snap;
  const title = focus ? (focus.tomorrow ? "Tomorrow" : "Today") : weekend?.label ?? "This weekend";
  const best = weekend?.best;
  const tiles = focus ? focus.parts.map(partTile) : (weekend?.days ?? []).map((day) => dayTile(day, day.day === best?.day));
  const arrive = arrivalLine(snap);
  return section(title, html`<div class="t-widget sn-pad sn-today">
    ${tiles.length ? html`<div class="sn-dayts">${tiles}</div>` : html`<p class="text-sm t-muted">The weekend isn't in the forecast yet.</p>`}
    ${coldBlock(feelsFor(snap), snap)}
    ${hourStrip(snap)}
    <div class="sn-arrive"><b>${arrive.text}</b><span class="t-muted">${arrive.note}</span></div>
  </div>`);
}

/** The days ahead, one row each: what skiing is like, snow and temperatures. */
function daysSection(snap: Snapshot): Html | "" {
  if (!snap.outlook.length) return "";
  const best = snap.best?.day;
  return section("Next days", list(snap.outlook.slice(0, 7).map((day) => row(day.day === snap.today ? "Today" : `${dayOf(day.day, true)} ${dateText(day.day)}`, day.label,
    html`<span class="${day.day === best ? "t-accent font-semibold" : ""}">${day.snow >= 0.1 ? html`<b>${inches(day.snow)}</b> ` : ""}<span class="t-muted">${day.hi !== null && day.lo !== null ? `${Math.round(day.hi)}°/${Math.round(day.lo)}°` : ""}</span></span>`))));
}

/** Where to park (price on the right, the rule under it), the road to check, and the map saved on the device. */
function gettingSection(snap: Snapshot, map: RunMap | null): Html {
  const { resort, lots } = snap;
  const link = (href: string, title: string, note: string, value: string) => html`<a class="sn-row sn-row-link" href="${href}" target="_blank" rel="noopener" data-on:click="ravel.haptic('tap')"><div class="min-w-0 flex-1"><div class="sn-row-title">${title}</div><div class="sn-row-note t-muted">${note}</div></div><div class="sn-row-value t-accent">${value}</div></a>`;
  const rows: Html[] = [
    ...lots.map((lot) => row(lot.name, lot.note, html`<span class="${/^free/i.test(lot.price) ? "sn-free" : ""}">${lot.price}</span>`)),
  ];
  const links: Html[] = [
    ...(resort.roads_url ? [link(resort.roads_url, "Roads and passes", resort.roads_label, "Conditions ↗")] : []),
    ...(resort.parking_url ? [link(resort.parking_url, "Parking rules", "From the resort", "Open ↗")] : []),
  ];
  const trip = snap.nextTrip && daysUntil(snap.nextTrip, snap.today) <= AUTO_SAVE_DAYS;
  const box = map ? mapBox(map) : null;
  const offline = box ? [html`<div class="sn-row sn-offline" data-slug="${resort.slug}" data-box="${box.join(",")}" data-auto="${trip ? "1" : "0"}" data-init="snowMap.offlineRow(el)"><div class="min-w-0 flex-1"><div class="sn-row-title">Map for no signal</div><div class="sn-row-note t-muted sn-offline-note">Not saved on this device yet</div></div><button type="button" class="sn-btn t-pill" data-on:click="snowMap.saveOffline(el); ravel.haptic('tap')">Save</button></div>`] : [];
  return section("Getting there", list([rows, [...links, ...offline]].filter((part) => part.length)));
}

/** Lifts and runs open, what the resort reports, the snowpack. */
function mountainSection(snap: Snapshot): Html {
  const { resort, pack, totals } = snap;
  const share = resort.runs_open !== null && resort.runs_total ? resort.runs_open / resort.runs_total : null;
  let report: ResortReport | null = null;
  try { report = resort.report ? JSON.parse(resort.report) as ResortReport : null; } catch { report = null; }
  const open = snap.lifts.filter((lift) => lift.open).length;
  const rows: Html[] = [
    ...(share !== null ? [row(`${resort.runs_open} of ${resort.runs_total} runs open`, share < 0.01 ? "Not open yet" : `${Math.round(share * 100)}% of the mountain`, "", html`<div class="sn-bar"><span style="width:${share > 0 ? Math.max(2, Math.round(share * 100)) : 0}%"></span></div>`)] : []),
    ...(report && (report.baseIn !== null || report.in24 !== null || report.seasonIn !== null) ? [row("Reported by the resort", [report.baseIn !== null ? `${report.baseIn}″ base` : "", report.in24 !== null ? `${report.in24}″ in 24h` : "", report.in48 !== null ? `${report.in48}″ in 48h` : "", report.seasonIn !== null ? `${report.seasonIn}″ season` : ""].filter(Boolean).join(" · "))] : []),
    ...(pack ? [row("Snowpack", `${pack.depth !== null ? `${Math.round(pack.depth)}″ deep · ` : ""}${pack.swe !== null ? `${pack.swe}″ of water` : ""}`, pack.percent === null ? "" : html`<b>${pack.percent}%</b> <span class="t-muted">of median</span>`)] : []),
    row("Season", `${inches(totals.last7)} this week`, html`<b>${Math.round(totals.season)}″</b>`),
  ];
  const lifts = snap.lifts.length ? html`<div data-signals="{snlifts: false}">${disclosure({ title: "Lifts", note: snap.chairs ? `Chairs ${snap.chairs.first} – ${snap.chairs.last}` : "", value: `'${open} of ${snap.lifts.length} open'`, open: "$snlifts", toggle: "$snlifts = !$snlifts", chevron: true,
    body: html`<div class="sn-liftlist">${snap.lifts.map((lift) => html`<div class="sn-lift ${lift.open ? "" : "sn-lift-closed"}"><span class="sn-lift-name">${lift.name}</span><span class="sn-lift-state t-muted">${lift.open ? lift.hours || "Open" : "Closed"}</span></div>`)}</div>` })}</div>` : "";
  return section("On the mountain", list([rows, ...(lifts ? [[lifts]] : [])]));
}

const MONTHS = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const signed = (value: number) => { const size = Math.round(Math.abs(value) * 10) / 10; return size === 0 ? "same" : `${value > 0 ? "+" : "−"}${size}″`; };

/** This season's snowpack against the same date last year, with both curves from Oct 1. */
function lastYearSection(snap: Snapshot): Html | "" {
  const cmp = snap.packLast;
  if (!cmp) return "";
  const start = seasonStart(snap.today);
  const dayIndex = (day: string, from: string) => Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
  const curve = (rows: Snapshot["packRows"], from: string) => rows.filter((row) => row.depth_in !== null).map((row) => ({ x: dayIndex(row.day, from), y: row.depth_in as number, d: row.day }));
  const lastStart = addDays(start, -365);
  const XMAX = 240;
  const chart = seasonLines([{ points: curve(snap.lastPackRows, lastStart).filter((point) => point.x <= XMAX), faint: true, name: "Last year" }, { points: curve(snap.packRows, start), name: "This year" }], XMAX,
    MONTHS.slice(0, 8).map((text, index) => ({ x: dayIndex(`${Number(start.slice(0, 4)) + (index < 3 ? 0 : 1)}-${String(((index + 9) % 12) + 1).padStart(2, "0")}-01`, start), text })));
  const compare = (title: string, now: number | null, then: number | null) => now === null || then === null ? [] : [row(title, `${Math.round(then * 10) / 10}″ a year ago`, html`<b>${Math.round(now * 10) / 10}″</b> <span class="t-muted">${signed(now - then)}</span>`)];
  return section("Snowpack vs last year", html`${list([[...compare("Snow depth", cmp.depth, cmp.lastDepth), ...compare("Water in the pack", cmp.swe, cmp.lastSwe)]])}${card(chartBox(chart))}`, { menu: dateText(cmp.day) });
}

/** Your Garmin ski days here: days, vertical, how much of the mountain you've skied. */
function youSection(history: SkiHistory, hasMap: boolean): Html | "" {
  if (!history.days.length) return "";
  const share = (part: { skied: number; total: number }) => (part.total ? Math.round(part.skied / part.total * 100) : 0);
  const rows = [
    row(`${history.days.length} ${history.days.length === 1 ? "day" : "days"} skied here`, `${history.miles} mi on the watch`, html`<b>${history.verticalFt.toLocaleString("en-US")}</b> <span class="t-muted">ft vertical</span>`),
    ...(history.runs.total ? [row(`${history.runs.skied} of ${history.runs.total} runs skied`, "Runs your tracks followed downhill", "", html`<div class="sn-bar"><span style="width:${Math.max(2, share(history.runs))}%"></span></div>`)] : []),
    ...(history.lifts.total ? [row(`${history.lifts.skied} of ${history.lifts.total} lifts ridden`, "", "", html`<div class="sn-bar"><span style="width:${Math.max(2, share(history.lifts))}%"></span></div>`)] : []),
    ...(hasMap ? [html`<button type="button" class="sn-row sn-row-link w-full text-left" data-on:click="snowMap.open(el, 'skied')"><div class="min-w-0 flex-1"><div class="sn-row-title t-accent">See where you've skied</div></div><div class="sn-row-value t-accent">Map ›</div></button>`] : []),
  ];
  const days = history.days.slice(0, 4).map((day) => html`<a class="sn-row sn-row-link" href="/workouts/${day.id}" data-on:click="ravel.haptic('tap')"><div class="min-w-0 flex-1"><div class="sn-row-title">${dateText(day.day)}</div><div class="sn-row-note t-muted">${day.miles} mi</div></div><div class="sn-row-value">${day.verticalFt.toLocaleString("en-US")} ft</div></a>`);
  return section("You here", list([rows, days]));
}

/** The longer-range story: next 10 days, the hours, the weather models, up the mountain. */
function storySection(snap: Snapshot): Html {
  return html`${section("Next 10 days", card(chartBox(forecastBody(snap))), { menu: `${inches(snap.totals.next10)} total` })}
    ${section("Hour by hour", card(chartBox(hourlyBody(snap))))}
    ${section("Weather models", card(modelsBody(snap)), { menu: "inches a day" })}
    ${section("Up the mountain", card(html`<div class="sn-bandbox">${bandsBody(snap)}</div>`))}`;
}

/** [south, west, north, east] around everything on the map, with a margin, for saving tiles. */
export function mapBox(map: RunMap): [number, number, number, number] {
  const points = [...map.runs, ...map.lifts, ...map.pins].flatMap((line) => line.points);
  const lats = points.map((point) => point[0]), lons = points.map((point) => point[1]);
  return [Math.min(...lats) - MAP_MARGIN_DEG, Math.min(...lons) - MAP_MARGIN_DEG * 1.4, Math.max(...lats) + MAP_MARGIN_DEG, Math.max(...lons) + MAP_MARGIN_DEG * 1.4].map((value) => Math.round(value * 1e5) / 1e5) as [number, number, number, number];
}

/** The top of the page: the map (a button that opens the full-screen map) with the trip over it; ridges when there is no map. */
function hero(snap: Snapshot, map: RunMap | null, history: SkiHistory): Html {
  const trip = snap.nextTrip;
  const chip = trip ? html`<span class="sn-chip ${snap.here ? "sn-chip-on" : ""}">${snap.here ? "Here now" : daysUntil(trip, snap.today) === 0 ? "Trip starts today" : `Trip in ${daysUntil(trip, snap.today)} days`} · ${tripDates(trip.start, trip.end)}</span>` : "";
  if (!map) return html`<div class="sn-hero sn-hero-plain t-accent-grad">${scenery(Math.max(snap.totals.next24, snap.totals.last24))}<div class="sn-hero-chips">${chip}</div></div>`;
  const data = JSON.stringify(mapPayload(snap.resort.id, map, history)).replace(/</g, "\\u003c");
  return html`<div class="sn-hero"><div class="sn-mapwrap"><button type="button" class="sn-mapopen" aria-label="Open the map" data-on:click="snowMap.open(el)">${runMapSvg(map, true)}<span class="sn-mapexpand" aria-hidden="true">⤢</span></button>
    <script type="application/json" class="sn-mapdata">${raw(data)}</script></div><div class="sn-hero-chips">${chip}${map.unknown && map.runs.length ? html`<span class="sn-chip">Every run shown · open status not published</span>` : ""}</div></div>`;
}

/** The resort page: map over a sheet of lists. */
export function resortPage(snap: Snapshot, history: SkiHistory): Html {
  const map = runMap(snap.resort.id, snap.lots);
  const line = verdict(snap);
  return html`<div class="sn-split">
    ${hero(snap, map, history)}
    <div class="sn-sheet">
      <div class="sn-verdict"><h2 class="sn-verdict-title">${line.title}</h2>${line.sub ? html`<p class="sn-verdict-sub t-muted">${line.sub}</p>` : ""}</div>
      ${todaySection(snap)}
      ${daysSection(snap)}
      ${gettingSection(snap, map)}
      ${mountainSection(snap)}
      ${lastYearSection(snap)}
      ${youSection(history, map !== null)}
      ${storySection(snap)}
    </div>
  </div>`;
}
