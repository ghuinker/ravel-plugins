// Pieces the overview and the resort page share: day tiles, the cold gauge against the baseline, the verdict line and a plain row.
import { html } from "@ravel/html.ts";
import { addDays } from "../../lib/time.ts";
import { inches } from "./charts.ts";
import type { Snapshot } from "./snapshot.ts";
import { coldFromFeels, gaugeSpot, vsBaseline, type DayOutlook, type DayPart } from "./stats.ts";

export type Html = ReturnType<typeof html>;
export const WEEKDAY_LONG = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
export const WEEKDAY_SHORT = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
export const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const dayName = (day: string, today: string, long = true) => day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : (long ? WEEKDAY_LONG : WEEKDAY_SHORT).format(new Date(`${day}T12:00:00Z`));
export const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const degrees = (low: number | null, high: number | null) => (low === null || high === null ? "" : `${Math.round(low)}–${Math.round(high)}°`);
export const dateText = (day: string) => MONTH_DAY.format(new Date(`${day}T12:00:00Z`));
export const tripDates = (start: string, end: string) => (start === end ? dateText(start) : `${dateText(start)} – ${start.slice(0, 7) === end.slice(0, 7) ? end.slice(8).replace(/^0/, "") : dateText(end)}`);

/** A plain row for inside `list()`: a title and note on the left, a value on the right. */
export function row(title: string, note: string, value: Html | string = "", extra: Html | "" = ""): Html {
  return html`<div class="sn-row"><div class="min-w-0 flex-1"><div class="sn-row-title">${title}</div>${note ? html`<div class="sn-row-note t-muted">${note}</div>` : ""}${extra}</div>${value ? html`<div class="sn-row-value">${value}</div>` : ""}</div>`;
}

export function dayTile(day: DayOutlook, best: boolean): Html {
  return html`<div class="sn-dayt ${best ? "sn-best" : ""}">
    <div class="sn-dayt-top"><span class="sn-dayt-name">${cap(WEEKDAY_SHORT.format(new Date(`${day.day}T12:00:00Z`)))}</span><span class="text-[11px] t-muted">${day.snow >= 0.5 ? `${inches(day.snow)} new` : ""}</span></div>
    <div class="sn-dayt-label">${day.label}</div>
    <div class="sn-dayt-meta">${degrees(day.lo, day.hi)}</div>
  </div>`;
}

/** One part of a ski day: its temperature, sky, snow and wind. */
export function partTile(part: DayPart): Html {
  const range = part.lo === null || part.hi === null ? "" : Math.round(part.lo) === Math.round(part.hi) ? `${Math.round(part.lo)}°` : degrees(part.lo, part.hi);
  return html`<div class="sn-dayt">
    <div class="sn-dayt-top"><span class="sn-dayt-name">${part.name}</span><span class="text-[11px] t-muted">${part.span}</span></div>
    <div class="sn-dayt-label">${range}</div>
    <div class="sn-dayt-meta">${[part.sky, part.snow >= 0.1 ? `${inches(part.snow)} new` : "", `gusts ${Math.round(part.gust)}`].filter(Boolean).join(" · ")}</div>
  </div>`;
}

/** How cold it feels, a tick where the baseline outfit sits, and how far the forecast is from it (hover or tap the word Baseline for the outfit). */
export function coldBlock(feels: number | null, snap: Snapshot): Html | "" {
  const cold = coldFromFeels(feels);
  if (!cold) return "";
  const { fit } = snap;
  const tip = fit ? `${fit.gear} (felt ${fit.feels}°). ${fit.note}` : "";
  return html`<div class="sn-cold" aria-label="Feels like ${cold.feels}°, ${cold.word}">
    <div class="sn-cold-top"><span class="sn-cold-word">${cold.word}</span><span class="sn-cold-temp">Feels ${cold.feels}°</span></div>
    <div class="sn-cold-track">${fit ? html`<span class="sn-cold-tick" style="left:${Math.round(gaugeSpot(fit.feels) * 100)}%"></span>` : ""}<span class="sn-cold-pin" style="left:${Math.round(cold.position * 100)}%"></span></div>
    ${fit ? html`<div class="sn-cold-base"><span class="sn-base" tabindex="0" data-tip="${tip}">${fit.name}</span><b>${vsBaseline(cold.feels, fit.feels)}</b></div>` : ""}</div>`;
}

/** The feels-like for what the snapshot looks at: the focus day, else the weekend. */
export const feelsFor = (snap: Snapshot) => (snap.focus ? snap.focus.outlook.feels : snap.weekend?.feels ?? null);

/** "Snow arrives Thursday evening" and how much comes with it, or why nothing does. */
export function arrivalLine(snap: Snapshot): { text: string; note: string } {
  const { arrival, today, weekend } = snap;
  if (!arrival) return { text: "No snow in the next 5 days", note: "Dry roads all the way" };
  const when = arrival.day === today ? `${arrival.hourWord === "overnight" ? "tonight" : `this ${arrival.hourWord}`}` : `${dayName(arrival.day, today)} ${arrival.hourWord}`;
  const amount = arrival.inches >= 6 ? "Heavy snow" : arrival.inches >= 2 ? "A good storm" : "A light dusting";
  const last = weekend?.days[weekend.days.length - 1]?.day;
  const timing = last && arrival.day > last ? "After the weekend" : weekend && arrival.day >= weekend.days[0].day ? "Falling during the weekend" : "Before the weekend";
  return { text: `Snow ${arrival.day === today ? "starts" : "arrives"} ${when}`, note: `${timing} · ${amount.toLowerCase()}, about ${inches(arrival.inches)}${arrival.inches >= 2 ? ". Leave extra drive time" : ""}` };
}

/** One sentence on what skiing is like: for the day in focus, or else the best day of the coming weekend. */
export function verdict(snap: Snapshot): { title: string; sub: string } {
  if (!snap.ready) return { title: "Fetching the forecast…", sub: "" };
  const { focus, weekend, fit } = snap;
  const feels = feelsFor(snap);
  const open = snap.lifts.filter((lift) => lift.open).length;
  const gust = focus ? focus.outlook.gust : weekend?.gust ?? 0;
  const bits = [
    feels === null ? "" : `Feels ${feels}°${fit ? ` (${vsBaseline(feels, fit.feels)} vs baseline)` : ""}`,
    focus && focus.outlook.snow >= 0.5 ? `${inches(focus.outlook.snow)} new` : !focus && weekend && weekend.snow >= 0.5 ? `${inches(weekend.snow)} over the weekend` : "",
    gust >= 30 ? `gusts ${Math.round(gust)} mph` : "",
    snap.lifts.length ? `${open} of ${snap.lifts.length} lifts open` : "",
    snap.chairs ? `chairs ${snap.chairs.first.replace(":00", "")}–${snap.chairs.last.replace(":00", "")}` : "",
  ].filter(Boolean);
  if (focus) return { title: `${cap(focus.outlook.label)} ${focus.tomorrow ? "tomorrow" : "today"}`, sub: bits.join(" · ") };
  const best = weekend ? [...weekend.days].sort((a, b) => b.rank - a.rank || b.snow - a.snow)[0] : null;
  if (best && best.rank >= 2) return { title: `${cap(dayName(best.day, snap.today))} looks best: ${best.label.toLowerCase()}`, sub: bits.join(" · ") };
  return { title: weekend ? "A quiet weekend ahead" : "The weekend isn't in the forecast yet", sub: bits.join(" · ") };
}
