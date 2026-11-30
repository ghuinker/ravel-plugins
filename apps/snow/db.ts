import { db, ensureColumn } from "@ravel/db.ts";
import { state } from "@app/settings/api.ts";

const kv = state(import.meta);

db.exec(`CREATE TABLE IF NOT EXISTS snow_resorts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, region TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL, lon REAL NOT NULL, base_ft INTEGER NOT NULL, summit_ft INTEGER NOT NULL,
  snotel TEXT NOT NULL DEFAULT '', snotel_name TEXT NOT NULL DEFAULT '', tz TEXT NOT NULL DEFAULT 'America/Denver',
  alerts INTEGER NOT NULL DEFAULT 1, alerted_for TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0,
  fetched_at INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
)`);
// The weekdays the owner skis (0 = Sunday), comma separated; the outlook looks ahead to the next run of them.
ensureColumn("snow_resorts", "ski_days", "TEXT NOT NULL DEFAULT '6,0'");
// The resort's public trail status page, read in the browser for how many runs are open; empty for none.
ensureColumn("snow_resorts", "status_url", "TEXT NOT NULL DEFAULT ''");
ensureColumn("snow_resorts", "runs_open", "INTEGER");
ensureColumn("snow_resorts", "runs_total", "INTEGER");
ensureColumn("snow_resorts", "runs_at", "INTEGER NOT NULL DEFAULT 0");
// What the resort itself reports (lifts, base depth, new snow, season total) as JSON; empty when unknown.
ensureColumn("snow_resorts", "report", "TEXT NOT NULL DEFAULT ''");
// Getting there: a one-line parking tip, where its rules are published, and the road or pass to check (with a conditions link).
ensureColumn("snow_resorts", "parking_tip", "TEXT NOT NULL DEFAULT ''");
ensureColumn("snow_resorts", "parking_url", "TEXT NOT NULL DEFAULT ''");
ensureColumn("snow_resorts", "roads_label", "TEXT NOT NULL DEFAULT ''");
ensureColumn("snow_resorts", "roads_url", "TEXT NOT NULL DEFAULT ''");
// Other names a calendar event may call the resort ("WP", "A-Basin"), comma separated, lowercase; matched as whole words in the event's title and place.
ensureColumn("snow_resorts", "aliases", "TEXT NOT NULL DEFAULT ''");
// Hourly weather at three heights for the days around now; times are the resort's local "YYYY-MM-DDTHH:00".
db.exec(`CREATE TABLE IF NOT EXISTS snow_hourly (
  resort_id INTEGER NOT NULL, band TEXT NOT NULL, time TEXT NOT NULL, snow_in REAL NOT NULL, temp_f REAL, wind_mph REAL, gust_mph REAL,
  freeze_ft REAL, pop INTEGER, code INTEGER, PRIMARY KEY (resort_id, band, time)
)`);
// Each weather model's daily snowfall at mid-mountain, so the page can show how much they agree.
db.exec(`CREATE TABLE IF NOT EXISTS snow_models (
  resort_id INTEGER NOT NULL, day TEXT NOT NULL, model TEXT NOT NULL, snow_in REAL NOT NULL, PRIMARY KEY (resort_id, day, model)
)`);
// One snowfall total per day at mid-mountain: the season's history plus the days ahead (overwritten as forecasts firm up).
db.exec(`CREATE TABLE IF NOT EXISTS snow_days (
  resort_id INTEGER NOT NULL, day TEXT NOT NULL, snow_in REAL NOT NULL, PRIMARY KEY (resort_id, day)
)`);
// What the nearest SNOTEL station measured: snow depth, water in the pack and the 1991-2020 median for that date.
db.exec(`CREATE TABLE IF NOT EXISTS snow_pack (
  resort_id INTEGER NOT NULL, day TEXT NOT NULL, depth_in REAL, swe_in REAL, median_swe_in REAL, PRIMARY KEY (resort_id, day)
)`);

export const BANDS = ["base", "mid", "summit"] as const;
export type Band = typeof BANDS[number];

export type Resort = {
  id: number; slug: string; name: string; region: string; lat: number; lon: number; base_ft: number; summit_ft: number;
  snotel: string; snotel_name: string; tz: string; alerts: boolean; ski_days: string; alerted_for: string; position: number; fetched_at: number; error: string;
  status_url: string; runs_open: number | null; runs_total: number | null; runs_at: number; report: string;
  aliases: string; parking_tip: string; parking_url: string; roads_label: string; roads_url: string;
};
type Row = Omit<Resort, "alerts"> & { alerts: number };
const COLUMNS = "id, slug, name, region, lat, lon, base_ft, summit_ft, snotel, snotel_name, tz, alerts, ski_days, alerted_for, position, fetched_at, error, status_url, runs_open, runs_total, runs_at, report, aliases, parking_tip, parking_url, roads_label, roads_url";
const toResort = (row: Row): Resort => ({ ...row, alerts: row.alerts === 1 });

export const midFt = (resort: Pick<Resort, "base_ft" | "summit_ft">) => Math.round((resort.base_ft + resort.summit_ft) / 2);
export const bandFt = (resort: Pick<Resort, "base_ft" | "summit_ft">, band: Band) =>
  band === "base" ? resort.base_ft : band === "summit" ? resort.summit_ft : midFt(resort);

const NAME_MAX = 60;
export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "resort";

export type NewResort = { name: string; region?: string; lat: number; lon: number; base_ft: number; summit_ft: number; snotel?: string; snotel_name?: string; tz?: string; status_url?: string };

export function addResort(fields: NewResort): Resort {
  const base = slugify(fields.name);
  let slug = base;
  for (let n = 2; db.prepare("SELECT 1 FROM snow_resorts WHERE slug = ?").get(slug); n++) slug = `${base}-${n}`;
  const next = (db.prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM snow_resorts").get() as { next: number }).next;
  const result = db.prepare(`INSERT INTO snow_resorts (slug, name, region, lat, lon, base_ft, summit_ft, snotel, snotel_name, tz, position, created_at, status_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(slug, fields.name.trim().slice(0, NAME_MAX), (fields.region ?? "").trim().slice(0, NAME_MAX), fields.lat, fields.lon, Math.round(fields.base_ft), Math.round(fields.summit_ft),
      fields.snotel ?? "", fields.snotel_name ?? "", fields.tz || "America/Denver", next, Date.now(), fields.status_url ?? "");
  return getResort(Number(result.lastInsertRowid))!;
}

export const listResorts = () => (db.prepare(`SELECT ${COLUMNS} FROM snow_resorts WHERE archived = 0 ORDER BY position, id`).all() as Row[]).map(toResort);
export const getResort = (id: number) => {
  const row = db.prepare(`SELECT ${COLUMNS} FROM snow_resorts WHERE id = ? AND archived = 0`).get(id) as Row | undefined;
  return row ? toResort(row) : null;
};
export const resortBySlug = (slug: string) => {
  const row = db.prepare(`SELECT ${COLUMNS} FROM snow_resorts WHERE slug = ? AND archived = 0`).get(slug) as Row | undefined;
  return row ? toResort(row) : null;
};

/** Hides a resort and drops what was fetched for it; its row stays so a re-add of the same name gets a fresh slug. */
export function removeResort(id: number) {
  db.prepare("UPDATE snow_resorts SET archived = 1 WHERE id = ?").run(id);
  for (const tableName of ["snow_hourly", "snow_models", "snow_days", "snow_pack"]) db.prepare(`DELETE FROM ${tableName} WHERE resort_id = ?`).run(id);
}

export const setAlerts = (id: number, on: boolean) => void db.prepare("UPDATE snow_resorts SET alerts = ? WHERE id = ?").run(on ? 1 : 0, id);
export const markAlerted = (id: number, day: string) => void db.prepare("UPDATE snow_resorts SET alerted_for = ? WHERE id = ?").run(day, id);
export const saveRuns = (id: number, runs: { open: number; total: number } | null) =>
  void db.prepare("UPDATE snow_resorts SET runs_open = ?, runs_total = ?, runs_at = ? WHERE id = ?").run(runs?.open ?? null, runs?.total ?? null, runs ? Date.now() : 0, id);
export const saveReport = (id: number, report: object | null) =>
  void db.prepare("UPDATE snow_resorts SET report = ? WHERE id = ?").run(report ? JSON.stringify(report) : "", id);
export const markFetched = (id: number, error: string) => void db.prepare("UPDATE snow_resorts SET fetched_at = ?, error = ? WHERE id = ?").run(Date.now(), error.slice(0, 300), id);

export type HourRow = { band: Band; time: string; snow_in: number; temp_f: number | null; wind_mph: number | null; gust_mph: number | null; freeze_ft: number | null; pop: number | null; code: number | null };
export function saveHourly(resortId: number, rows: HourRow[]) {
  const insert = db.prepare("INSERT OR REPLACE INTO snow_hourly (resort_id, band, time, snow_in, temp_f, wind_mph, gust_mph, freeze_ft, pop, code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  db.exec("BEGIN");
  try {
    for (const row of rows) insert.run(resortId, row.band, row.time, row.snow_in, row.temp_f, row.wind_mph, row.gust_mph, row.freeze_ft, row.pop, row.code);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
/** Forecast and recent hours of one band from `from` (inclusive) to `to` (exclusive). */
export const hoursBetween = (resortId: number, band: Band, from: string, to: string) =>
  db.prepare("SELECT band, time, snow_in, temp_f, wind_mph, gust_mph, freeze_ft, pop, code FROM snow_hourly WHERE resort_id = ? AND band = ? AND time >= ? AND time < ? ORDER BY time")
    .all(resortId, band, from, to) as HourRow[];

export type DayRow = { day: string; snow_in: number };
export function saveDays(resortId: number, rows: DayRow[]) {
  const insert = db.prepare("INSERT OR REPLACE INTO snow_days (resort_id, day, snow_in) VALUES (?, ?, ?)");
  for (const row of rows) insert.run(resortId, row.day, row.snow_in);
}
export const daysBetween = (resortId: number, from: string, to: string) =>
  db.prepare("SELECT day, snow_in FROM snow_days WHERE resort_id = ? AND day >= ? AND day <= ? ORDER BY day").all(resortId, from, to) as DayRow[];

export type ModelRow = { day: string; model: string; snow_in: number };
export function saveModels(resortId: number, rows: ModelRow[]) {
  db.prepare("DELETE FROM snow_models WHERE resort_id = ?").run(resortId);
  const insert = db.prepare("INSERT INTO snow_models (resort_id, day, model, snow_in) VALUES (?, ?, ?, ?)");
  for (const row of rows) insert.run(resortId, row.day, row.model, row.snow_in);
}
export const modelRows = (resortId: number) => db.prepare("SELECT day, model, snow_in FROM snow_models WHERE resort_id = ? ORDER BY day, model").all(resortId) as ModelRow[];

export type PackRow = { day: string; depth_in: number | null; swe_in: number | null; median_swe_in: number | null };
export function savePack(resortId: number, rows: PackRow[]) {
  const insert = db.prepare("INSERT OR REPLACE INTO snow_pack (resort_id, day, depth_in, swe_in, median_swe_in) VALUES (?, ?, ?, ?, ?)");
  for (const row of rows) insert.run(resortId, row.day, row.depth_in, row.swe_in, row.median_swe_in);
}
export const packBetween = (resortId: number, from: string, to: string) =>
  db.prepare("SELECT day, depth_in, swe_in, median_swe_in FROM snow_pack WHERE resort_id = ? AND day >= ? AND day <= ? ORDER BY day").all(resortId, from, to) as PackRow[];
export const packSince = (resortId: number, from: string) =>
  db.prepare("SELECT day, depth_in, swe_in, median_swe_in FROM snow_pack WHERE resort_id = ? AND day >= ? ORDER BY day").all(resortId, from) as PackRow[];

const SEEDED = "seeded";
const SEED: (NewResort & { region: string })[] = [
  { name: "Winter Park", region: "Colorado", lat: 39.8868, lon: -105.7625, base_ft: 9000, summit_ft: 12060, snotel: "1186:CO:SNTL", snotel_name: "Fool Creek", tz: "America/Denver", status_url: "https://www.winterparkresort.com/the-mountain/mountain-report" },
  { name: "Copper Mountain", region: "Colorado", lat: 39.5017, lon: -106.1508, base_ft: 9712, summit_ft: 12313, snotel: "415:CO:SNTL", snotel_name: "Copper Mountain", tz: "America/Denver", status_url: "https://www.coppercolorado.com/the-mountain/conditions-weather/snow-report" },
  { name: "Big Sky", region: "Montana", lat: 45.2849, lon: -111.4014, base_ft: 7500, summit_ft: 11166, snotel: "590:MT:SNTL", snotel_name: "Lone Mountain", tz: "America/Denver", status_url: "https://bigskyresort.com/conditions" },
];
/** The first three resorts go in once; after that the table is the owner's to change. */
const BIG_SKY_DAYS = "bigSkyDays";
/** Big Sky trips run Wednesday to Sunday; everything else starts as a weekend. Only set once, so the owner's later changes stick. */
function bigSkyDaysOnce() {
  if (kv.get(BIG_SKY_DAYS) !== undefined) return;
  db.prepare("UPDATE snow_resorts SET ski_days = '0,3,4,5,6' WHERE slug = 'big-sky' AND ski_days = '6,0'").run();
  kv.set(BIG_SKY_DAYS, "1");
}
const STATUS_URLS = "statusUrls";
/** Resorts seeded before runs open existed get their status page once; a cleared or changed one stays. */
function statusUrlsOnce() {
  if (kv.get(STATUS_URLS) !== undefined) return;
  const set = db.prepare("UPDATE snow_resorts SET status_url = ? WHERE slug = ? AND status_url = ''");
  for (const resort of SEED) set.run(resort.status_url ?? "", slugify(resort.name));
  kv.set(STATUS_URLS, "1");
}
export function seedOnce() {
  if (kv.get(SEEDED) !== undefined) return;
  if ((db.prepare("SELECT COUNT(*) AS n FROM snow_resorts").get() as { n: number }).n === 0) SEED.forEach(addResort);
  kv.set(SEEDED, "1");
}
seedOnce();
bigSkyDaysOnce();
statusUrlsOnce();
