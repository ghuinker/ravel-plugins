// Where the owner has skied, from their Garmin ski days (the workouts app's synced activities and routes): which runs and lifts the tracks follow, days and vertical.
// The workouts app is optional: without its tables the history is empty.
import { db } from "@ravel/db.ts";

type Point = [number, number];
type Segment = { a: Point; b: Point };
export type SkiDay = { id: number; day: string; verticalFt: number; miles: number };
export type SkiHistory = {
  days: SkiDay[]; verticalFt: number; miles: number; tracks: Point[][];
  runs: { skied: number; total: number }; lifts: { skied: number; total: number };
  /** Runs and lifts by name key that a track followed. */
  skiedRuns: Set<string>; skiedLifts: Set<string>;
};

const M_PER_DEG = 111_320;
const NEAR_RESORT_M = 10_000;
const RUN_NEAR_M = 45;
const LIFT_NEAR_M = 60;
const SKIED_SHARE = 0.5;
const MAX_GAP_S = 300;
const MAX_STEP_M = 600;
const FEET_PER_METER = 3.28084;
const MILES_PER_METER = 1 / 1609.344;
const CELL_M = 100;

/** Meters from a point to a segment, on a flat local plane (good over a mountain). */
export function distanceToSegment(point: Point, { a, b }: Segment, lat0: number): number {
  const kx = M_PER_DEG * Math.cos(lat0 * Math.PI / 180), ky = M_PER_DEG;
  const px = (point[1] - a[1]) * kx, py = (point[0] - a[0]) * ky;
  const dx = (b[1] - a[1]) * kx, dy = (b[0] - a[0]) * ky;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / length));
  return Math.hypot(px - t * dx, py - t * dy);
}

/** Segments in a grid of 100 m cells, so a point only looks at the ones near it. */
export class Grid {
  private cells = new Map<string, Segment[]>();
  constructor(private lat0: number) {}
  private cell(point: Point): [number, number] { return [Math.floor(point[0] * M_PER_DEG / CELL_M), Math.floor(point[1] * M_PER_DEG * Math.cos(this.lat0 * Math.PI / 180) / CELL_M)]; }
  add(segment: Segment) {
    const [ay, ax] = this.cell(segment.a), [by, bx] = this.cell(segment.b);
    for (let y = Math.min(ay, by) - 1; y <= Math.max(ay, by) + 1; y++) for (let x = Math.min(ax, bx) - 1; x <= Math.max(ax, bx) + 1; x++) {
      const key = `${y},${x}`;
      const list = this.cells.get(key);
      if (list) list.push(segment); else this.cells.set(key, [segment]);
    }
  }
  near(point: Point, meters: number): boolean {
    const [y, x] = this.cell(point);
    return (this.cells.get(`${y},${x}`) ?? []).some((segment) => distanceToSegment(point, segment, this.lat0) <= meters);
  }
}

/** True when enough of a line's points lie within `meters` of the segments. */
export const followed = (line: Point[], grid: Grid, meters: number) => line.length > 0 && line.filter((point) => grid.near(point, meters)).length / line.length >= SKIED_SHARE;

type Columns = { t: number[]; lat: number[]; lon: number[]; ele: (number | null)[] };

/** Splits a route into the climbs (lifts) and the descents (runs), and the line to draw (broken where the watch lost track). */
export function splitRoute(route: Columns, lat0: number): { down: Segment[]; up: Segment[]; line: Point[][] } {
  const down: Segment[] = [], up: Segment[] = [], line: Point[][] = [];
  let current: Point[] = [];
  for (let index = 0; index < route.lat.length; index++) {
    const here: Point = [route.lat[index], route.lon[index]];
    const before: Point | null = index ? [route.lat[index - 1], route.lon[index - 1]] : null;
    const step = before ? distanceToSegment(here, { a: before, b: before }, lat0) : 0;
    const gap = index ? route.t[index] - route.t[index - 1] : 0;
    if (before && (gap > MAX_GAP_S || step > MAX_STEP_M)) { if (current.length > 1) line.push(current); current = []; }
    else if (before) {
      const drop = (route.ele[index - 1] ?? 0) - (route.ele[index] ?? 0);
      (drop > 0.5 ? down : drop < -0.5 ? up : drop >= 0 ? down : up).push({ a: before, b: here });
    }
    current.push([Math.round(here[0] * 1e5) / 1e5, Math.round(here[1] * 1e5) / 1e5]);
  }
  if (current.length > 1) line.push(current);
  return { down, up, line };
}

const hasWorkouts = () => (db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('workouts', 'workout_tracks')").get() as { n: number }).n === 2;
type Row = { id: number; day: string; elevation_gain: number | null; distance_m: number; points: string };
const cache = new Map<string, SkiHistory>();

/** The resort's ski history: the days recorded within 10 km of it, and which runs and lifts the routes followed. */
export function skiHistory(resort: { id: number; lat: number; lon: number }): SkiHistory {
  const degrees = NEAR_RESORT_M / M_PER_DEG;
  const rows = !hasWorkouts() ? [] : db.prepare(`SELECT w.id, w.day, w.elevation_gain, w.distance_m, t.points FROM workouts w JOIN workout_tracks t ON t.id = w.id
    WHERE (w.type LIKE '%ski%' OR w.type LIKE '%snowboard%') AND w.type NOT LIKE '%mobil%' AND ABS(w.lat - ?) < ? AND ABS(w.lon - ?) < ? ORDER BY w.day DESC`)
    .all(resort.lat, degrees, resort.lon, degrees / Math.cos(resort.lat * Math.PI / 180)) as Row[];
  const pistes = db.prepare("SELECT key, line FROM snow_pistes WHERE resort_id = ?").all(resort.id) as { key: string; line: string }[];
  const lifts = db.prepare("SELECT key, line FROM snow_lifts WHERE resort_id = ?").all(resort.id) as { key: string; line: string }[];
  const signature = `${resort.id}:${rows.map((row) => row.id).join(",")}:${pistes.length}:${lifts.length}`;
  const hit = cache.get(signature);
  if (hit) return hit;

  const downs = new Grid(resort.lat), ups = new Grid(resort.lat);
  const tracks: Point[][] = [];
  for (const row of rows) {
    const split = splitRoute(JSON.parse(row.points) as Columns, resort.lat);
    split.down.forEach((segment) => downs.add(segment));
    split.up.forEach((segment) => ups.add(segment));
    tracks.push(...split.line);
  }
  const skiedRuns = new Set<string>(), skiedLifts = new Set<string>();
  for (const piste of pistes) if (followed(JSON.parse(piste.line) as Point[], downs, RUN_NEAR_M)) skiedRuns.add(piste.key);
  for (const lift of lifts) if (followed(JSON.parse(lift.line) as Point[], ups, LIFT_NEAR_M)) skiedLifts.add(lift.key);
  const days = rows.map((row): SkiDay => ({ id: row.id, day: row.day, verticalFt: Math.round((row.elevation_gain ?? 0) * FEET_PER_METER), miles: Math.round(row.distance_m * MILES_PER_METER * 10) / 10 }));
  const history: SkiHistory = {
    days, verticalFt: days.reduce((total, day) => total + day.verticalFt, 0), miles: Math.round(days.reduce((total, day) => total + day.miles, 0) * 10) / 10, tracks,
    runs: { skied: skiedRuns.size, total: new Set(pistes.map((piste) => piste.key)).size }, lifts: { skied: skiedLifts.size, total: new Set(lifts.map((lift) => lift.key)).size },
    skiedRuns, skiedLifts,
  };
  cache.clear();
  cache.set(signature, history);
  return history;
}
