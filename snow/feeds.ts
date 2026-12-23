// Run and lift status from the JSON feeds some resorts' own pages read, which beats scraping the rendered page. Parsers take raw JSON so tests can feed samples.
import type { RunStatus } from "./runs.ts";

export type Feed = { runList: RunStatus[]; liftList: RunStatus[] };

const label = (hour: number, minute: number) => `${(hour + 11) % 12 + 1}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;

/** Copper's "9A-4P" as "9:00 AM - 4:00 PM". */
export function copperHours(text: string | undefined): string {
  const hit = /^(\d{1,2})(?::(\d\d))?\s*([AP])M?\s*[-–]\s*(\d{1,2})(?::(\d\d))?\s*([AP])M?$/i.exec((text ?? "").trim());
  if (!hit) return "";
  const at = (hour: string, minute: string | undefined, meridiem: string) => label(Number(hour) % 12 + (meridiem.toUpperCase() === "P" ? 12 : 0), Number(minute ?? 0));
  return `${at(hit[1], hit[2], hit[3])} - ${at(hit[4], hit[5], hit[6])}`;
}

/** Copper's trails and lifts feeds (api.coppercolorado.com/api/v1/dor/drupal/trails and /lifts). Only downhill trails count as runs. */
export function parseCopper(trails: unknown, lifts: unknown): Feed {
  const list = (value: unknown) => (Array.isArray(value) ? value : []) as Record<string, unknown>[];
  return {
    runList: list(trails).filter((trail) => trail.type === "alpine_trail" && trail.name).map((trail) => ({ name: String(trail.name), open: trail.status === "open" })),
    liftList: list(lifts).filter((lift) => lift.name).map((lift) => ({ name: String(lift.name), open: lift.status === "open", hours: copperHours(lift.hours as string) || undefined })),
  };
}

const bigSkyClock = (text: unknown) => { const hit = /^(\d{1,2}):(\d\d)/.exec(String(text ?? "")); return hit ? label(Number(hit[1]), Number(hit[2])) : ""; };

/** Big Sky's report feed (bigskyresort.com/api/reportpal): every area lists its lifts and trails. */
export function parseBigSky(data: unknown): Feed {
  const areas = ((data as { facilities?: { areas?: { area?: unknown } } })?.facilities?.areas?.area ?? []) as { trails?: { trail?: Record<string, unknown>[] }; lifts?: { lift?: Record<string, unknown>[] } }[];
  const runList: RunStatus[] = [], liftList: RunStatus[] = [];
  for (const area of Array.isArray(areas) ? areas : []) {
    for (const trail of area.trails?.trail ?? []) if (trail.name) runList.push({ name: String(trail.name), open: trail.status === "Open" });
    for (const lift of area.lifts?.lift ?? []) {
      const open = bigSkyClock(lift.openTime), close = bigSkyClock(lift.closeTime);
      if (lift.name) liftList.push({ name: String(lift.name), open: lift.status === "Open", ...(open && close ? { hours: `${open} - ${close}` } : {}) });
    }
  }
  return { runList, liftList };
}

const get = async (url: string) => {
  const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (ravel-space)", Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.json();
};

/** The feed for a status page, or null when the resort has none (its page is read instead). */
export async function fetchFeed(statusUrl: string): Promise<Feed | null> {
  const host = new URL(statusUrl).hostname;
  const feed = host.endsWith("coppercolorado.com")
    ? parseCopper(await get("https://api.coppercolorado.com/api/v1/dor/drupal/trails"), await get("https://api.coppercolorado.com/api/v1/dor/drupal/lifts"))
    : host.endsWith("bigskyresort.com") ? parseBigSky(await get("https://www.bigskyresort.com/api/reportpal?resortName=bs&useReportPal=true")) : null;
  return feed && feed.runList.length ? feed : null;
}
