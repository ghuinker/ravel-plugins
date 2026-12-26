// Which runs are open, on a map: the resort's status page names each run with OPEN or CLOSED, and OpenStreetMap has the run lines.
import { html } from "@ravel/html.ts";
import { db, ensureColumn, table } from "@ravel/db.ts";
import type { Lot } from "./parking.ts";
import type { SkiHistory } from "./garmin.ts";

export const RUNS = table(import.meta, "runs", `resort_id INTEGER NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL, open INTEGER NOT NULL, PRIMARY KEY (resort_id, key)`);
ensureColumn(RUNS, "hours", "TEXT NOT NULL DEFAULT ''");
export const PISTES = table(import.meta, "pistes", `resort_id INTEGER NOT NULL, osm_id INTEGER NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL, difficulty TEXT NOT NULL DEFAULT '', line TEXT NOT NULL, PRIMARY KEY (resort_id, osm_id)`);
export const LIFTS = table(import.meta, "lifts", `resort_id INTEGER NOT NULL, osm_id INTEGER NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL, line TEXT NOT NULL, PRIMARY KEY (resort_id, osm_id)`);
export const PISTES_AT = table(import.meta, "pistes_at", `resort_id INTEGER PRIMARY KEY, at INTEGER NOT NULL`);

export type RunStatus = { name: string; open: boolean; hours?: string };

/** "Pony Express Trail" and "PONY EXPRESS" are the same run. */
export const runKey = (name: string) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim().replace(/ (trail|run)$/, "");

const STATUS = /^(OPEN|CLOSED|GROOMED|SCHEDULED|DELAYED|ON HOLD|HOLD|STANDBY)$/i;
const HOURS = /^(\d{1,2}(:\d\d)?\s*(AM|PM)?\s*[—–-]\s*\d{1,2}(:\d\d)?\s*(AM|PM)|closed\s*[—–-]\s*closed)$/i;

/**
 * The page lists every lift then every trail, each as a name line (maybe an hours line) and a status line; lift names sit
 * sit under a lone LIFTS heading, trails under TRAILS, each heading followed by its "N/M OPEN" line.
 */
function parseSection(text: string, heading: "TRAILS" | "LIFTS"): RunStatus[] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const isCount = (line: string | undefined) => /^\d[\d,]*\s*\/\s*\d[\d,]*\s*OPEN$/i.test(line ?? "");
  const start = lines.findIndex((line, index) => line.toUpperCase() === heading && isCount(lines[index + 1]));
  if (start < 0) return [];
  const other = lines.findIndex((line, index) => index > start && /^(TRAILS|LIFTS)$/i.test(line) && isCount(lines[index + 1]));
  const runs = new Map<string, RunStatus>();
  let previous = "", hours = "";
  for (const line of lines.slice(start + 2, other < 0 ? undefined : other)) {
    if (STATUS.test(line)) {
      if (previous) runs.set(runKey(previous), { name: previous, open: !/^CLOSED$/i.test(line), ...(hours ? { hours } : {}) });
      previous = ""; hours = "";
    } else if (HOURS.test(line)) hours = line;
    else { previous = line; hours = ""; }
  }
  return [...runs.values()];
}
export const parseRunList = (text: string) => parseSection(text, "TRAILS");
export const parseLiftList = (text: string) => parseSection(text, "LIFTS");

/** Lifts are stored with the runs under a "lift:" key. */
export function saveRunList(resortId: number, runs: RunStatus[], lifts: RunStatus[] = []) {
  db.prepare(`DELETE FROM ${RUNS} WHERE resort_id = ?`).run(resortId);
  const insert = db.prepare(`INSERT OR REPLACE INTO ${RUNS} (resort_id, key, name, open, hours) VALUES (?, ?, ?, ?, ?)`);
  for (const run of runs) insert.run(resortId, runKey(run.name), run.name, run.open ? 1 : 0, "");
  for (const lift of lifts) insert.run(resortId, `lift:${runKey(lift.name)}`, lift.name, lift.open ? 1 : 0, lift.hours ?? "");
}

const PISTE_MAX_AGE_MS = 30 * 86_400_000;
// Public servers are often at capacity, so each is tried in turn; the next refresh tries again.
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
const BOX_DEG = 0.07;

/** Downhill run lines near the resort from OpenStreetMap, kept for a month. Jobs only. */
export async function refreshPistes(resort: { id: number; lat: number; lon: number }) {
  const at = db.prepare(`SELECT at FROM ${PISTES_AT} WHERE resort_id = ?`).get(resort.id) as { at: number } | undefined;
  if (at && Date.now() - at.at < PISTE_MAX_AGE_MS) return;
  const box = [resort.lat - BOX_DEG, resort.lon - BOX_DEG * 1.4, resort.lat + BOX_DEG, resort.lon + BOX_DEG * 1.4].join(",");
  const query = `[out:json][timeout:50];(way["piste:type"="downhill"]["name"](${box});way["aerialway"]["name"](${box}););out tags geom;`;
  let response: Response | null = null;
  for (const endpoint of [...OVERPASS, ...OVERPASS]) {
    if (response) await new Promise((resolve) => setTimeout(resolve, 4000));
    response = await fetch(endpoint, {
      method: "POST", headers: { "User-Agent": "ravel-space/1.0", Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: `data=${encodeURIComponent(query)}`,
    }).catch(() => null);
    if (response?.ok) break;
  }
  if (!response?.ok) throw new Error(`Overpass ${response?.status ?? "unreachable"}`);
  const data = await response.json() as { elements: { id: number; tags: Record<string, string>; geometry?: { lat: number; lon: number }[] }[] };
  db.prepare(`DELETE FROM ${PISTES} WHERE resort_id = ?`).run(resort.id);
  db.prepare(`DELETE FROM ${LIFTS} WHERE resort_id = ?`).run(resort.id);
  const insert = db.prepare(`INSERT OR REPLACE INTO ${PISTES} (resort_id, osm_id, key, name, difficulty, line) VALUES (?, ?, ?, ?, ?, ?)`);
  const insertLift = db.prepare(`INSERT OR REPLACE INTO ${LIFTS} (resort_id, osm_id, key, name, line) VALUES (?, ?, ?, ?, ?)`);
  for (const way of data.elements) {
    if (!way.geometry || way.geometry.length < 2) continue;
    if (way.tags.aerialway) {
      insertLift.run(resort.id, way.id, runKey(way.tags.name), way.tags.name, JSON.stringify(way.geometry.map((point) => [point.lat, point.lon])));
      continue;
    }
    insert.run(resort.id, way.id, runKey(way.tags.name), way.tags.name, way.tags["piste:difficulty"] ?? "", JSON.stringify(way.geometry.map((point) => [point.lat, point.lon])));
  }
  db.prepare(`INSERT OR REPLACE INTO ${PISTES_AT} (resort_id, at) VALUES (?, ?)`).run(resort.id, Date.now());
}

export type LiftRow = { name: string; open: boolean; hours: string };
/** Every lift the status page listed, in the page's order. */
export const liftRows = (resortId: number): LiftRow[] =>
  (db.prepare(`SELECT name, open, hours FROM ${RUNS} WHERE resort_id = ? AND key LIKE 'lift:%' ORDER BY rowid`).all(resortId) as { name: string; open: number; hours: string }[])
    .map((row) => ({ name: row.name, open: row.open === 1, hours: row.hours }));

const clock = (text: string) => { const hit = /^(\d{1,2})(?::(\d\d))?\s*(AM|PM)?$/i.exec(text.trim()); return hit ? { hour: Number(hit[1]), minute: Number(hit[2] ?? 0), meridiem: hit[3]?.toUpperCase() ?? "" } : null; };
const minutes = (text: string, fallbackMeridiem = "") => {
  const time = clock(text);
  if (!time) return null;
  const meridiem = time.meridiem || fallbackMeridiem;
  return (time.hour % 12 + (meridiem === "PM" ? 12 : 0)) * 60 + time.minute;
};
const label = (total: number) => `${(Math.floor(total / 60) + 11) % 12 + 1}:${String(total % 60).padStart(2, "0")} ${total >= 720 ? "PM" : "AM"}`;
/** First and last chair: the earliest start and the latest end of the open lifts' hours, or null when the page gave none. */
export function chairHours(lifts: LiftRow[]): { first: string; last: string } | null {
  const spans = lifts.filter((lift) => lift.open).flatMap((lift) => {
    const [from, to] = lift.hours.split(/\s*[—–-]\s*/);
    const end = to ? minutes(to) : null;
    const start = from && end !== null ? minutes(from, clock(to)?.meridiem ?? "") : null;
    return start !== null && end !== null ? [{ start, end }] : [];
  });
  if (!spans.length) return null;
  return { first: label(Math.min(...spans.map((span) => span.start))), last: label(Math.max(...spans.map((span) => span.end))) };
}

type Point = [number, number];
/** The squares of a grid, km wide, that a line has points in. */
const cellsOf = (points: Point[], km: number) => [...new Set(points.map(([lat, lon]) => Math.floor(lat * 111 / km) * 1e6 + Math.floor(lon * 111 * Math.cos(Math.floor(lat) * Math.PI / 180) / km)))];
const around = (key: number) => [-1, 0, 1].flatMap((down) => [-1, 0, 1].map((right) => key + down * 1e6 + right));

/** The lines that belong to one ski area: those reached from the line nearest its spot, going on to any line about a kilometre away. The search box also holds the next resort's lifts, and runs there with the same names. */
export function oneArea<T extends { points: Point[] }>(spot: Point, lines: T[]): Set<T> {
  const cells = new Map<number, T[]>(), through = new Map(lines.map((line) => [line, cellsOf(line.points, 1)]));
  for (const [line, keys] of through) for (const key of keys) cells.has(key) ? cells.get(key)!.push(line) : cells.set(key, [line]);
  const away = (line: T) => Math.min(...line.points.map(([lat, lon]) => Math.hypot(lat - spot[0], (lon - spot[1]) * Math.cos(spot[0] * Math.PI / 180))));
  const nearest = lines.map((line) => ({ line, away: away(line) })).sort((a, b) => a.away - b.away)[0]?.line;
  const kept = new Set<T>(nearest ? [nearest] : []);
  for (const line of kept) for (const key of through.get(line)!.flatMap(around)) {
    for (const next of cells.get(key) ?? []) kept.add(next);
    cells.delete(key);
  }
  return kept;
}

/** Whether a lift starts or ends within a few hundred metres of a run. */
const reachesRuns = (runs: { points: Point[] }[]) => {
  const cells = new Set(cellsOf(runs.flatMap((run) => run.points), 0.3));
  return (lift: { points: Point[] }) => cellsOf([lift.points[0], lift.points[lift.points.length - 1]], 0.3).flatMap(around).some((key) => cells.has(key));
};

export type RunMap = {
  runs: { open: boolean; difficulty: string; name: string; points: Point[] }[];
  lifts: { open: boolean | null; name: string; points: Point[] }[];
  /** Parking lots with a known spot. */
  pins: { name: string; price: string; note: string; free: boolean; points: [Point] }[];
  open: number; drawn: number;
  /** True when the resort publishes no per-run status: every run is drawn as it would be if open. */
  unknown: boolean;
};

/**
 * Run and lift lines joined to their status by name, and the parking pins. Null when there is nothing to draw: no matched runs and no pins.
 * A resort whose page lists no runs still gets its lifts and pins.
 */
export function runMap(resort: { id: number; lat: number; lon: number }, lots: Lot[] = []): RunMap | null {
  const resortId = resort.id;
  const status = new Map((db.prepare(`SELECT key, open FROM ${RUNS} WHERE resort_id = ?`).all(resortId) as { key: string; open: number }[]).map((row) => [row.key, row.open === 1]));
  const pistes = db.prepare(`SELECT key, name, difficulty, line FROM ${PISTES} WHERE resort_id = ?`).all(resortId) as { key: string; name: string; difficulty: string; line: string }[];
  const found: (RunMap["runs"][number] & { key: string })[] = [];
  // No run of this resort matched a status (its page gives only counts): show every run rather than none.
  const unknown = !pistes.some((piste) => status.has(piste.key));
  for (const piste of pistes) {
    const open = unknown ? true : status.get(piste.key);
    if (open === undefined) continue;
    found.push({ key: piste.key, open, difficulty: piste.difficulty, name: piste.name, points: JSON.parse(piste.line) });
  }
  const allLifts = (db.prepare(`SELECT key, name, line FROM ${LIFTS} WHERE resort_id = ?`).all(resortId) as { key: string; name: string; line: string }[])
    .map((lift) => ({ open: status.get(`lift:${lift.key}`) ?? null, name: lift.name, points: JSON.parse(lift.line) as Point[] }));
  const area = oneArea<{ points: Point[] }>([resort.lat, resort.lon], [...found, ...allLifts]);
  const runs = found.filter((run) => area.has(run));
  const drawn = new Set(runs.map((run) => run.key));
  const near = reachesRuns(runs);
  const lifts = allLifts.filter((lift) => area.has(lift) && (lift.open !== null || !runs.length || near(lift)));
  const pins = lots.flatMap((lot) => lot.lat === null || lot.lon === null ? [] : [{ name: lot.name, price: lot.price, note: lot.note, free: /^free/i.test(lot.price), points: [[lot.lat, lot.lon]] as [Point] }]);
  if (!runs.length && !pins.length) return null;
  return { runs, lifts, pins, open: unknown ? 0 : [...drawn].filter((key) => status.get(key)).length, drawn: unknown ? 0 : drawn.size, unknown };
}

const TILE = 256;
const MAX_TILES = 30;
const PAD_PX = 90;
const MIN_SPAN_PX = 700;
const TILES = "https://tile.opentopomap.org";
const DIFFICULTY_COLOR: Record<string, string> = { novice: "#2f9e57", easy: "#2f9e57", intermediate: "#2a6fdb", advanced: "#1b1b1b", expert: "#1b1b1b", freeride: "#7a2cc4" };

const world = ([lat, lon]: Point, zoom: number): [number, number] => {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360 * scale, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale];
};

/** The line without the points that sit within one unit of the straight line between their neighbours. */
export function straighten(points: [number, number][]): [number, number][] {
  if (points.length < 3) return points;
  const [ax, ay] = points[0], [bx, by] = points[points.length - 1];
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
  let far = 0, split = 0;
  points.forEach(([x, y], index) => {
    const along = length ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
    const off = Math.hypot(x - ax - along * dx, y - ay - along * dy);
    if (off > far) { far = off; split = index; }
  });
  if (far <= 1) return [points[0], points[points.length - 1]];
  return [...straighten(points.slice(0, split + 1)).slice(0, -1), ...straighten(points.slice(split))];
}

/** A topographic map (OpenTopoMap tiles) with lifts, the closed runs faint and the open runs in their difficulty colour, named. */
export function runMapSvg(map: RunMap, fill = false, aspect = 0, clearTop = 0) {
  // Frame what is running (open runs and lifts); with nothing open, frame everything.
  const running = [...map.runs.filter((run) => run.open), ...map.lifts.filter((lift) => lift.open !== false), ...map.pins].flatMap((line) => line.points);
  const all = running.length > 1 ? running : [...map.runs, ...map.lifts, ...map.pins].flatMap((line) => line.points);
  const extent = (zoom: number) => {
    const projected = all.map((point) => world(point, zoom));
    const xs = projected.map((point) => point[0]), ys = projected.map((point) => point[1]);
    // At least a screenful (so one lone pin isn't blown up), and the shape of the box it is drawn in when that is known.
    let w = Math.max(Math.max(...xs) - Math.min(...xs) + PAD_PX * 2, MIN_SPAN_PX), h = Math.max(Math.max(...ys) - Math.min(...ys) + PAD_PX * 2, MIN_SPAN_PX * 0.7);
    if (aspect) { const shape = aspect / (1 - clearTop); if (w / h < shape) w = h * shape; else h = w / shape; }
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return { x0: cx - w / 2, y0: cy + h / 2 - h / (1 - clearTop), x1: cx + w / 2, y1: cy + h / 2 };
  };
  const tileCount = (zoom: number) => { const box = extent(zoom); return (Math.floor(box.x1 / TILE) - Math.floor(box.x0 / TILE) + 1) * (Math.floor(box.y1 / TILE) - Math.floor(box.y0 / TILE) + 1); };
  let zoom = 14; // the tiles print lift and run names from zoom 15; the preview stays below that, names belong to the full map
  while (zoom > 11 && tileCount(zoom) > MAX_TILES) zoom--;
  const box = extent(zoom);
  // Coordinates count from the corner of the box in whole units (the box is at least 700 wide), which keeps a page of maps small.
  const left = Math.floor(box.x0), top = Math.floor(box.y0);
  const at = (point: Point) => { const [x, y] = world(point, zoom); return [Math.round(x - left), Math.round(y - top)]; };
  const path = (points: Point[]) => straighten(points.map((point) => world(point, zoom))).map(([x, y]) => `${Math.round(x - left)},${Math.round(y - top)}`).join(" ");
  const tiles = [];
  for (let tx = Math.floor(box.x0 / TILE); tx <= Math.floor(box.x1 / TILE); tx++) for (let ty = Math.floor(box.y0 / TILE); ty <= Math.floor(box.y1 / TILE); ty++)
    tiles.push(html`<image data-href="${TILES}/${zoom}/${tx}/${ty}.png" x="${tx * TILE - left}" y="${ty * TILE - top}" width="${TILE}" height="${TILE}"/>`);
  const colorOf = (difficulty: string) => DIFFICULTY_COLOR[difficulty] ?? "#2a6fdb";
  const closed = map.runs.filter((run) => !run.open);
  const open = map.runs.filter((run) => run.open);
  return html`<svg class="sn-runmap" data-init="snowMap.preview(el)" viewBox="0 0 ${(box.x1 - box.x0).toFixed(0)} ${(box.y1 - box.y0).toFixed(0)}" role="img" aria-label="${map.drawn ? `${map.open} of ${map.drawn} mapped runs are open` : map.unknown ? "Map of every run: which are open isn't published" : "Map of the lifts and parking"}" preserveAspectRatio="${fill ? "xMidYMid slice" : "xMidYMid meet"}">
    <g class="sn-rm-tiles">${tiles}</g>
    <g class="sn-rm-closed">${closed.map((run) => html`<polyline points="${path(run.points)}"/>`)}</g>
    <g class="sn-rm-lifts">${map.lifts.map((lift) => html`<polyline class="${lift.open === false ? "sn-rm-lift-closed" : ""}" points="${path(lift.points)}"/>`)}</g>
    <g class="sn-rm-open">${open.map((run) => html`<polyline class="sn-rm-case" points="${path(run.points)}"/><polyline style="stroke:${colorOf(run.difficulty)}" points="${path(run.points)}"/>`)}</g>
    <g class="sn-rm-pins">${map.pins.map((pin) => { const [x, y] = at(pin.points[0]); return html`<circle class="${pin.free ? "sn-rm-pfree" : ""}" cx="${x}" cy="${y}" r="9"/><text class="sn-rm-p" x="${x}" y="${y + 4.5}">P</text>`; })}</g></svg>`;
}

/** What the full-screen map needs, as JSON for the page: every run and lift line with its status for today and whether the owner has skied it, the parking pins and the owner's tracks, as [lat, lon]. */
export function mapPayload(resortId: number, map: RunMap, history: SkiHistory | null) {
  const status = new Map((db.prepare(`SELECT key, open FROM ${RUNS} WHERE resort_id = ?`).all(resortId) as { key: string; open: number }[]).map((row) => [row.key, row.open === 1]));
  const pistes = db.prepare(`SELECT key, name, difficulty, line FROM ${PISTES} WHERE resort_id = ?`).all(resortId) as { key: string; name: string; difficulty: string; line: string }[];
  const lifts = db.prepare(`SELECT key, name, line FROM ${LIFTS} WHERE resort_id = ?`).all(resortId) as { key: string; name: string; line: string }[];
  return {
    runs: pistes.map((piste) => ({ n: piste.name, o: map.unknown ? true : status.has(piste.key) ? status.get(piste.key)! : null, c: DIFFICULTY_COLOR[piste.difficulty] ?? "#2a6fdb", s: history?.skiedRuns.has(piste.key) ?? false, p: JSON.parse(piste.line) as Point[] })),
    lifts: lifts.map((lift) => ({ n: lift.name, o: status.get(`lift:${lift.key}`) ?? null, s: history?.skiedLifts.has(lift.key) ?? false, p: JSON.parse(lift.line) as Point[] })),
    pins: map.pins.map((pin) => ({ n: pin.name, price: pin.price, note: pin.note, free: pin.free, p: pin.points[0] })),
    unknown: map.unknown,
    tracks: history?.tracks ?? [],
  };
}
