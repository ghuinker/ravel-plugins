// Getting there: where to park at each resort (with a pin on the map where its spot is known), and the owner's baseline outfit.
import { db, table } from "@ravel/db.ts";

export const PARKING = table(import.meta, "parking", `
  id INTEGER PRIMARY KEY AUTOINCREMENT, resort_id INTEGER NOT NULL, name TEXT NOT NULL, price TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  lat REAL, lon REAL, position INTEGER NOT NULL DEFAULT 0
`);
// The owner's reference outfits: what they wore and how cold it felt. The first row is the baseline the forecast is compared with.
export const FITS = table(import.meta, "fits", `
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, gear TEXT NOT NULL, feels REAL NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
`);

export type Lot = { id: number; name: string; price: string; note: string; lat: number | null; lon: number | null };
export const lotsFor = (resortId: number) => db.prepare(`SELECT id, name, price, note, lat, lon FROM ${PARKING} WHERE resort_id = ? ORDER BY position, id`).all(resortId) as Lot[];

export type Fit = { id: number; name: string; gear: string; feels: number; note: string };
export const baseline = () => (db.prepare(`SELECT id, name, gear, feels, note FROM ${FITS} ORDER BY id LIMIT 1`).get() as Fit | undefined) ?? null;
