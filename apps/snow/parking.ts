// Getting there: where to park at each resort (with a pin on the map where its spot is known), the road or pass to check, and the owner's baseline outfit.
import { db } from "@ravel/db.ts";
import { state } from "@app/settings/api.ts";
import "./db.ts";

const kv = state(import.meta);

db.exec(`CREATE TABLE IF NOT EXISTS snow_parking (
  id INTEGER PRIMARY KEY AUTOINCREMENT, resort_id INTEGER NOT NULL, name TEXT NOT NULL, price TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  lat REAL, lon REAL, position INTEGER NOT NULL DEFAULT 0
)`);
// The owner's reference outfits: what they wore and how cold it felt. The first row is the baseline the forecast is compared with.
db.exec(`CREATE TABLE IF NOT EXISTS snow_fits (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, gear TEXT NOT NULL, feels REAL NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
)`);

export type Lot = { id: number; name: string; price: string; note: string; lat: number | null; lon: number | null };
export const lotsFor = (resortId: number) => db.prepare("SELECT id, name, price, note, lat, lon FROM snow_parking WHERE resort_id = ? ORDER BY position, id").all(resortId) as Lot[];

export type Fit = { id: number; name: string; gear: string; feels: number; note: string };
export const baseline = () => (db.prepare("SELECT id, name, gear, feels, note FROM snow_fits ORDER BY id LIMIT 1").get() as Fit | undefined) ?? null;

const ALIASES: Record<string, string> = {
  steamboat: "steamboat,steamboat springs,sbt", "winter-park": "winter park,wp,mary jane,fraser", "copper-mountain": "copper,copper mountain", "big-sky": "big sky,bigsky",
};
type Seed = { slug: string; tip: string; url: string; roads: [string, string]; lots: [name: string, price: string, note: string, lat?: number, lon?: number][] };
const COTRIP = "https://www.cotrip.org/";
// From each resort's own pages and local news as of 2026-11-30 (Steamboat's site blocks automated reads, so its rules come from news coverage); pins from OpenStreetMap. Rates change every season.
const SEED: Seed[] = [
  { slug: "steamboat", url: "https://www.steamboat.com/plan-your-trip/getting-here", roads: ["Rabbit Ears Pass (US 40)", COTRIP],
    tip: "Meadows is free with 3+ in the car; solo it's $15 on weekends, free after 1pm.",
    lots: [
      ["Meadows Lot", "$15 weekends", "Free on weekdays. $15 Fri–Sun and peak days, free after 1pm. Free for 3+ in the car, no reservation. Free shuttle to the base.", 40.45737, -106.81456],
      ["Upper Knoll", "$25 weekends", "$20 Mon–Thu, $25 Fri–Sun and peak days, free after 1pm. Free for 3+ in the car with a ParkMobile reservation (limited spots).", 40.45564, -106.80842],
      ["Lower Knoll", "Paid", "Paid; the price isn't confirmed. Check steamboat.com.", 40.45575, -106.80728],
      ["Gondola Square garage", "Free before 9am", "Planned free for uphill access before 9am; confirm on steamboat.com. The Ski Time Square garage is closed.", 40.45826, -106.80582],
    ] },
  { slug: "winter-park", url: "https://www.winterparkresort.com/plan-your-trip/getting-here/drive-to-wp", roads: ["Berthoud Pass (US 40)", COTRIP],
    tip: "No reservations. Free: North Bench (walk-in), or the G Lot and Old Town shuttles.",
    lots: [
      ["North Bench", "Free", "Walk-in, no shuttle. 30-minute drop-off at the front.", 39.88886, -105.7615],
      ["G Lot", "Free", "South entrance. Free shuttle 7:40am–5:30pm.", 39.88303, -105.75398],
      ["Old Town (Blue Spruce, Bus Barn)", "Free", "Park-N-Ride shuttle on weekends and holidays only, 7:40am–5:30pm.", 39.89101, -105.76203],
      ["Village garage", "$55 weekends", "$45 Mon–Fri, $25 half day from noon, free after 3pm. About 200 close-in spaces.", 39.88413, -105.76259],
      ["Vintage Lot", "$40 weekends", "$15 Mon–Fri. The Cabriolet takes you up to the Village 7:45am–5:30pm.", 39.88165, -105.757],
    ] },
  { slug: "copper-mountain", url: "https://www.coppercolorado.com/plan-your-trip/getting-here/parking", roads: ["I-70 (Copper, Vail Pass)", COTRIP],
    tip: "Alpine and Far East lots are free all day; the closer lots are paid until 2pm.",
    lots: [
      ["Alpine Lot", "Free", "Free 7 days in winter. Overnight is $20 (10pm–5am). Exit 195, CO 91 south.", 39.50131, -106.14105],
      ["Far East Lot", "Free", "Free 7 days in winter, next to the Alpine Lot."],
      ["Chapel Lot", "Paid", "Free after 2pm. Pay by the QR code in the lot; prices vary through the season.", 39.50197, -106.15359],
      ["Beeler Lot", "Paid", "Free after 2pm. Pay by the QR code in the lot.", 39.50223, -106.15824],
      ["Ten Mile, Union Creek, Wheeler", "Paid", "Pay by the QR code in the lot; Ten Mile and Union Creek are free after 2pm."],
    ] },
  { slug: "big-sky", url: "https://bigskyresort.com/parking", roads: ["US 191 (Gallatin Canyon)", "https://www.511mt.net/"],
    tip: "No reservations. Free at Mountain Village and Madison Base (free shuttle); the Exchange is the only paid lot.",
    lots: [
      ["Mountain Village lots", "Free", "Free day parking. Free shuttle 8am–6pm every few minutes; lots open at 7am."],
      ["Madison Base", "Free", "Free day parking.", 45.31067, -111.43235],
      ["The Exchange", "Paid", "The only paid lot: 7:30am–5:30pm, first 15 minutes free, free after 5:30pm. Rates aren't published."],
    ] },
];

// A starting reference outfit so the forecast has something to compare against; the first row of snow_fits is the baseline, and the owner changes it by asking the assistant.
const BASELINE_NOTE = "A day that felt about 17° in this outfit. Ask the assistant to change it to what you wear.";

/** Parking and roads for the four starting resorts go in once; after that they are the owner's rows to change. */
function seedOnce() {
  if (kv.get("parkingSeeded") !== undefined) return;
  for (const seed of SEED) {
    const resort = db.prepare("SELECT id FROM snow_resorts WHERE slug = ?").get(seed.slug) as { id: number } | undefined;
    if (!resort) continue;
    db.prepare("UPDATE snow_resorts SET parking_tip = ?, parking_url = ?, roads_label = ?, roads_url = ? WHERE id = ?").run(seed.tip, seed.url, seed.roads[0], seed.roads[1], resort.id);
    const insert = db.prepare("INSERT INTO snow_parking (resort_id, name, price, note, lat, lon, position) VALUES (?, ?, ?, ?, ?, ?, ?)");
    seed.lots.forEach(([name, price, note, lat, lon], index) => insert.run(resort.id, name, price, note, lat ?? null, lon ?? null, index));
  }
  if (!baseline()) {
    db.prepare("INSERT INTO snow_fits (name, gear, feels, note, created_at) VALUES (?, ?, ?, ?, ?)").run("Baseline", "Sunshirt + tights + shell", 17, BASELINE_NOTE, Date.now());
  }
  kv.set("parkingSeeded", "1");
}
/** Nicknames for the starting resorts, only where none were set. */
function nicknamesOnce() {
  for (const [slug, names] of Object.entries(ALIASES)) db.prepare("UPDATE snow_resorts SET aliases = ? WHERE slug = ? AND aliases = ''").run(names, slug);
}
seedOnce();
nicknamesOnce();
