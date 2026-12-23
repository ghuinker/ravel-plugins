import assert from "node:assert/strict";
import { getResort, markFetched, addResort, daysBetween, listResorts, removeResort, saveDays, saveHourly, slugify } from "./db.ts";
import { baseline, lotsFor } from "./parking.ts";
import { setSetting } from "@ravel/settings.ts";
import { parseDays, parseHourly, parseModels, parsePack, parseReport, parseRunsOpen } from "./sources.ts";
import { focusDay, vsBaseline, feelsOf, bestDay, dayOutlook, parseSkiDays, skiWindows, trips, windowLabel, depthGain, hourAround, localHour, packNow, powderRating, seasonStart, sky, totals } from "./stats.ts";
import { snapshot } from "./snapshot.ts";
import { agoText, runsText } from "./text.ts";

const mountain = (name: string) => ({ name, lat: 39.9, lon: -105.8, base_ft: 9000, summit_ft: 12060 });

Deno.test("a new site has no resorts, outfit or parking, and new resorts get unique slugs", () => {
  assert.deepEqual(listResorts(), []);
  assert.equal(baseline(), null);
  const first = addResort({ ...mountain("Winter Park"), tz: "America/Denver" });
  assert.deepEqual(lotsFor(first.id), []);
  const added = addResort(mountain("Winter Park"));
  assert.equal(added.slug, "winter-park-2");
  removeResort(added.id);
  assert.equal(listResorts().length, 1);
});

Deno.test("a resort added without a time zone takes the site's", () => {
  setSetting("tz.home", "America/Chicago");
  const added = addResort(mountain("Loveland"));
  assert.equal(added.tz, "America/Chicago");
  removeResort(added.id);
});

Deno.test("slugs are lowercase words joined by dashes", () => {
  assert.equal(slugify("Arapahoe Basin!"), "arapahoe-basin");
});

Deno.test("Open-Meteo hours and days parse, with negative snow clamped to zero", () => {
  const hours = parseHourly({ hourly: { time: ["2026-11-21T00:00", "2026-11-21T01:00"], snowfall: [0.2, -0.03], temperature_2m: [20, null] } }, "mid");
  assert.deepEqual(hours.map((row) => row.snow_in), [0.2, 0]);
  assert.equal(hours[1].temp_f, null);
  assert.deepEqual(parseDays({ daily: { time: ["2026-11-21", "2026-11-22"], snowfall_sum: [1.234, null] } }), [{ day: "2026-11-21", snow_in: 1.23 }]);
  const models = parseModels({ daily: { time: ["2026-11-21"], snowfall_sum_gfs_seamless: [0.6], snowfall_sum_ecmwf_ifs025: [1.1] } });
  assert.deepEqual(models.map((row) => row.model), ["gfs_seamless", "ecmwf_ifs025"]);
});

Deno.test("SNOTEL readings join depth and water by day and give the percent of median", () => {
  const rows = parsePack([{ data: [
    { stationElement: { elementCode: "SNWD" }, values: [{ date: "2026-11-19", value: 10 }, { date: "2026-11-20", value: 14 }] },
    { stationElement: { elementCode: "WTEQ" }, values: [{ date: "2026-11-19", value: 2, median: 4 }, { date: "2026-11-20", value: 3, median: 4 }] },
  ] }]);
  assert.equal(rows.length, 2);
  const now = packNow(rows)!;
  assert.deepEqual([now.depth, now.swe, now.percent], [14, 3, 75]);
  assert.equal(depthGain(rows, 1), 4);
  assert.equal(packNow([]), null);
});

Deno.test("the stats read local hours and windows", () => {
  const instant = Date.parse("2026-11-21T19:30:00Z");
  assert.equal(localHour(instant, "America/Denver"), "2026-11-21T12:00");
  assert.equal(hourAround(instant, "America/Denver", 12), "2026-11-22T00:00");
  assert.equal(seasonStart("2026-11-21"), "2026-10-01");
  assert.equal(seasonStart("2027-03-01"), "2026-10-01");
  assert.equal(sky(73, 0), "Snow");
  assert.equal(agoText(Date.now() - 5 * 60_000), "5 min ago");
});

Deno.test("a snapshot adds up what fell and what's coming", () => {
  const resort = listResorts()[0];
  const now = Date.parse("2026-11-21T19:30:00Z");
  const hour = (offset: number, snow: number) => ({ band: "mid" as const, time: hourAround(now, resort.tz, offset), snow_in: snow, temp_f: 20, wind_mph: 10, gust_mph: 20, freeze_ft: 9000, pop: 50, code: 73 });
  saveHourly(resort.id, [hour(-30, 9), hour(-2, 1), hour(0, 0.5), hour(3, 2), hour(40, 4)]);
  saveDays(resort.id, [{ day: "2026-11-20", snow_in: 1 }, { day: "2026-11-21", snow_in: 2 }, { day: "2026-11-22", snow_in: 3 }]);
  assert.equal(daysBetween(resort.id, "2026-11-21", "2026-11-22").length, 2);
  const snap = snapshot(resort, now);
  const expected = totals(snap.hours, snap.days, snap.today, (hours) => hourAround(now, resort.tz, hours));
  assert.deepEqual([snap.totals.last24, snap.totals.next24, snap.totals.next48], [1.5, 2, 6]);
  assert.equal(snap.totals.season, 3);
  assert.deepEqual(snap.totals, expected);
});

Deno.test("powder ratings step up with the inches", () => {
  assert.deepEqual([0, 0.9, 1, 4, 8, 12, 20].map((inches) => powderRating(inches).level), [0, 0, 1, 2, 3, 4, 4]);
});

Deno.test("a clear day after a storm is a bluebird powder day, and the best day wins", () => {
  const hoursOf = (day: string, snow: number, code: number, gust = 10) => Array.from({ length: 24 }, (_, hour) => ({
    band: "mid" as const, time: `${day}T${String(hour).padStart(2, "0")}:00`, snow_in: snow / 24, temp_f: 20, wind_mph: 5, gust_mph: gust, freeze_ft: 9000, pop: 0, code,
  }));
  const hours = [...hoursOf("2026-11-22", 6, 73), ...hoursOf("2026-11-23", 0, 0), ...hoursOf("2026-11-24", 0, 3), ...hoursOf("2026-11-25", 0, 0, 55)];
  assert.equal(dayOutlook(hours, "2026-11-22", 0)!.label, "Powder day");
  assert.equal(dayOutlook(hours, "2026-11-23", 6)!.label, "Bluebird powder");
  assert.equal(dayOutlook(hours, "2026-11-23", 0)!.label, "Bluebird");
  assert.equal(dayOutlook(hours, "2026-11-24", 0)!.label, "Cloudy");
  assert.equal(dayOutlook(hours, "2026-11-25", 0)!.label, "Windy");
  assert.equal(dayOutlook(hours, "2026-12-30", 0), null);
  const week = [dayOutlook(hours, "2026-11-22", 0)!, dayOutlook(hours, "2026-11-23", 6)!, dayOutlook(hours, "2026-11-24", 0)!];
  assert.equal(bestDay(week)!.day, "2026-11-23");
  assert.equal(bestDay([dayOutlook(hours, "2026-11-24", 0)!]), null);
});

Deno.test("ski days: windows of consecutive days, labelled weekend or range", () => {
  assert.deepEqual(parseSkiDays("0,3,4,5,6"), [0, 3, 4, 5, 6]);
  assert.deepEqual(parseSkiDays("nope"), [6, 0]);
  // 2026-11-21 is a Saturday
  assert.deepEqual(skiWindows([6, 0], "2026-11-21", 2, 10), [["2026-11-21", "2026-11-22"], ["2026-11-28", "2026-11-29"]]);
  assert.deepEqual(skiWindows([6, 0], "2026-11-22", 1, 10), [["2026-11-22"]]);
  assert.deepEqual(skiWindows([3, 4, 5, 6, 0], "2026-11-23", 1, 10), [["2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]]);
  assert.equal(windowLabel(["2026-11-21", "2026-11-22"], "2026-11-19"), "This weekend");
  assert.equal(windowLabel(["2026-11-28", "2026-11-29"], "2026-11-19"), "Next weekend");
  assert.equal(windowLabel(["2026-11-25", "2026-11-26", "2026-11-27"], "2026-11-23"), "This Wed–Fri");
});

Deno.test("a trip sums the snow, the temperature range and the wind over its days", () => {
  const day = (date: string, snow: number, hi: number, lo: number, gust: number, rank: number) => ({ day: date, snow, hi, lo, gust, feels: lo, label: "x", emoji: "x", rank });
  const [trip] = trips([6, 0], [day("2026-11-21", 3, 30, 10, 20, 3), day("2026-11-22", 5, 25, 5, 45, 4)], "2026-11-21", 10);
  assert.deepEqual([trip.snow, trip.hi, trip.lo, trip.gust, trip.best?.day], [8, 30, 5, 45, "2026-11-22"]);
  assert.deepEqual(trips([6, 0], [], "2026-11-21", 10), []);
});

// Excerpts of each resort's trail status page as the browser rendered it (innerText), 2026-11-22.
const WINTER_PARK = "SEASON TOTAL\n18\"\n5 / 171\nOPEN TRAILS\n5 / 24\nOPEN LIFTS\n0 / 9\nMOUNTAIN ACTIVITIES\n1 %\nOPEN TERRAIN";
const COPPER = "TRAILS & LIFTS\n> View full trail & lift report\n2\n/23\nOPEN LIFTS\n4\n/157\nOPEN TRAILS\nFORECAST\n> View full weather forecast";
const BIG_SKY = "LIFT STATUS\n\nLast updated: Sunday 05:00 PM\n\nLIFTS OPEN\n0\n\nof 40\n\nTRAIL STATUS\n\nLast updated: Sunday 04:00 PM\n\nTRAILS OPEN\n0\n\nof 318\n\nACRES OPEN\n\n0 of 5,850";

Deno.test("runs open reads each resort's rendered status text", () => {
  assert.deepEqual(parseRunsOpen(WINTER_PARK), { open: 5, total: 171 });
  assert.deepEqual(parseRunsOpen(COPPER), { open: 4, total: 157 });
  assert.deepEqual(parseRunsOpen(BIG_SKY), { open: 0, total: 318 });
  assert.deepEqual(parseRunsOpen("TRAILS OPEN\n1,204\nof 2,000"), { open: 1204, total: 2000 });
});

Deno.test("runs open is null when the page has no count or an impossible one", () => {
  assert.equal(parseRunsOpen("PAGE NOT FOUND"), null);
  assert.equal(parseRunsOpen("9 / 4\nOPEN TRAILS"), null);
  assert.equal(parseRunsOpen("0 / 0\nOPEN TRAILS"), null);
});

Deno.test("runsText is empty until a count is known", () => {
  assert.equal(runsText({ runs_open: null, runs_total: null }), "");
  assert.equal(runsText({ runs_open: 4, runs_total: 157 }), "4 of 157 runs open");
});

Deno.test("the resort's report reads lifts, base, new snow and season total", () => {
  const winterPark = "18\nIN\nCM\nBASE\nConditions: Machine Made\nSeason Total: 18\"\nLast 24 Hour: 0\"\nLast 48 Hour: 3\"\n5 / 171\nOPEN TRAILS\n5 / 24\nOPEN LIFTS";
  assert.deepEqual(parseReport(winterPark), { runs: { open: 5, total: 171 }, lifts: { open: 5, total: 24 }, baseIn: 18, in24: 0, in48: 3, seasonIn: 18 });
  const copper = "3\n/23\nOPEN LIFTS\n6\n/157\nOPEN TRAILS\nBase-Depth\n\n18\"\n\nOvernight\n\n0\"\n\n24 Hour\n\n0\"\n\nTotal\n\n13\"";
  assert.deepEqual(parseReport(copper), { runs: { open: 6, total: 157 }, lifts: { open: 3, total: 23 }, baseIn: 18, in24: 0, in48: null, seasonIn: 13 });
  const bigSky = "4\"\nSnow 24 Hrs.\nLIFTS OPEN\n0\n\nof 40\nTRAILS OPEN\n0\n\nof 318";
  assert.deepEqual(parseReport(bigSky), { runs: { open: 0, total: 318 }, lifts: { open: 0, total: 40 }, baseIn: null, in24: 4, in48: null, seasonIn: null });
});

Deno.test("the card shows today on a ski day until 5pm, then tomorrow only when tomorrow is a ski day too", () => {
  // 2026-11-28 is a Saturday.
  assert.deepEqual(focusDay("2026-11-28", "2026-11-28T09:00", [6, 0], null), { day: "2026-11-28", tomorrow: false });
  assert.deepEqual(focusDay("2026-11-28", "2026-11-28T18:00", [6, 0], null), { day: "2026-11-29", tomorrow: true });
  assert.equal(focusDay("2026-11-29", "2026-11-29T18:00", [6, 0], null), null, "Sunday evening goes back to the weekend view");
  assert.equal(focusDay("2026-12-02", "2026-12-02T09:00", [6, 0], null), null, "a weekday is not a ski day");
});

Deno.test("a trip on the calendar makes its days ski days", () => {
  const trip = { start: "2026-12-01", end: "2026-12-03" };
  assert.deepEqual(focusDay("2026-12-02", "2026-12-02T08:00", [6, 0], trip), { day: "2026-12-02", tomorrow: false });
  assert.deepEqual(focusDay("2026-12-02", "2026-12-02T19:00", [6, 0], trip), { day: "2026-12-03", tomorrow: true });
  assert.equal(focusDay("2026-12-03", "2026-12-03T19:00", [6, 0], trip), null, "the last evening looks ahead to the weekend");
  assert.equal(focusDay("2026-12-07", "2026-12-07T09:00", [6, 0], trip), null, "after the trip it is a plain weekday");
});

Deno.test("feels like is the lowest temperature less the wind chill of the strongest gust", () => {
  const hour = (temp_f: number, gust_mph: number) => ({ band: "mid", time: "x", snow_in: 0, temp_f, wind_mph: 0, gust_mph, freeze_ft: null, pop: null, code: 0 }) as const;
  assert.equal(feelsOf([hour(24, 18), hour(28, 31)]), 16);
  assert.equal(feelsOf([hour(30, 5)]), 30);
  assert.equal(feelsOf([]), null);
  assert.equal(vsBaseline(14, 16), "−2°");
  assert.equal(vsBaseline(19, 16), "+3°");
  assert.equal(vsBaseline(16, 16), "±0°");
});

Deno.test("calendar events become trips: nicknames match, nearby events merge, other ski events stay unmatched", async () => {
  const { buildTrips, resortFor } = await import("./trips.ts");
  const resorts = [
    { id: 1, name: "Winter Park", aliases: "winter park,wp" }, { id: 2, name: "Big Sky", aliases: "big sky,big sky mt" },
  ] as never[];
  assert.equal(resortFor("Ski day at WP", resorts), 1);
  assert.equal(resortFor("BIG SKY MT", resorts), 2);
  assert.equal(resortFor("Swap meeting", resorts), null, "wp must be a whole word");
  const day = (date: string, days = 1) => Date.parse(`${date}T00:00:00Z`) + (days - 1) * 86_400_000;
  const ev = (uid: string, title: string, date: string, days = 1, location = "") => ({ uid, title, location, start: day(date), end: day(date) + days * 86_400_000, allDay: true });
  const trips = buildTrips([
    ev("a", "BIG SKY MT", "2030-03-11"), ev("b", "Lodge near Big Sky", "2030-03-12", 3, "Big Sky"), ev("c", "Ski trip with friends", "2030-04-11"), ev("d", "Dentist", "2030-03-20"),
  ], resorts as never, "America/Denver");
  assert.deepEqual(trips.map((trip) => [trip.resort?.id ?? null, trip.start, trip.end]), [[2, "2030-03-11", "2030-03-14"], [null, "2030-04-11", "2030-04-11"]]);
  assert.deepEqual(buildTrips([ev("e", "Dinner", "2030-03-11")], resorts as never, "America/Denver", () => 1).map((trip) => trip.resort?.id), [1], "a pinned event is a trip");
});

Deno.test("on a ski day the resort page shows today's morning and afternoon, then tomorrow in the evening", async () => {
  const { resortPage } = await import("./detail.ts");
  const noHistory = { days: [], verticalFt: 0, miles: 0, tracks: [], runs: { skied: 0, total: 0 }, lifts: { skied: 0, total: 0 }, skiedRuns: new Set<string>(), skiedLifts: new Set<string>() };
  const resort = listResorts()[0];
  const hours = ["2026-11-21", "2026-11-22"].flatMap((day) => Array.from({ length: 24 }, (_, hour) => ({
    band: "mid" as const, time: `${day}T${String(hour).padStart(2, "0")}:00`, snow_in: 0, temp_f: day === "2026-11-21" ? 24 : 12, wind_mph: 5, gust_mph: 10, freeze_ft: 9000, pop: 0, code: 0,
  })));
  saveHourly(resort.id, hours);
  markFetched(resort.id, "");
  const page = (iso: string) => { const snap = snapshot(getResort(resort.id)!, Date.parse(iso), []); return { snap, text: resortPage(snap, noHistory).value }; };
  const morning = page("2026-11-21T16:00:00Z"); // Saturday 9:00 in Denver
  assert.equal(morning.snap.focus?.day, "2026-11-21");
  assert.match(morning.text, /Morning/);
  assert.match(morning.text, /Afternoon/);
  assert.match(morning.text, /Bluebird today/);
  const evening = page("2026-11-22T01:30:00Z"); // Saturday 18:30
  assert.equal(evening.snap.focus?.day, "2026-11-22");
  assert.match(evening.text, /tomorrow/);
  assert.match(evening.text, /Feels 12°/);
});
