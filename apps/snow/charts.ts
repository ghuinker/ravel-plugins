// Small server-drawn SVG charts. Everything drawn is a number or a weekday letter, so nothing stored reaches the markup.
import { raw } from "@ravel/html.ts";

const WIDTH = 300;
const HEIGHT = 150;
const LABEL_ROOM = 16;
const TOP_ROOM = 14;
const MIN_SCALE = 1;
const fixed = (value: number) => Math.round(value * 10) / 10;
export const inches = (value: number) => `${fixed(value)}″`;

export type Bar = { label: string; value: number; faint?: boolean };

/** Bars with the value above each and a label below: the days ahead. */
export function dayBars(bars: Bar[], small = false) {
  // In a small tile the 300-wide drawing is scaled down, so its text and the room for it grow to stay readable.
  const labelRoom = small ? 30 : LABEL_ROOM;
  const topRoom = small ? 26 : TOP_ROOM;
  const scale = Math.max(MIN_SCALE, ...bars.map((bar) => bar.value));
  const slot = WIDTH / Math.max(1, bars.length);
  const room = HEIGHT - labelRoom - topRoom;
  const drawn = bars.map((bar, index) => {
    const height = bar.value > 0 ? Math.max(2, bar.value / scale * room) : 0;
    const x = index * slot + slot * 0.14;
    const y = HEIGHT - labelRoom - height;
    return `<rect class="sn-fill${bar.faint ? " sn-faint" : ""}" x="${fixed(x)}" y="${fixed(y)}" width="${fixed(slot * 0.72)}" height="${fixed(height)}" rx="3"/>`
      + (bar.value > 0 ? `<text class="sn-value${small ? " sn-lg" : ""}" x="${fixed(index * slot + slot / 2)}" y="${fixed(y - 3)}" text-anchor="middle">${fixed(bar.value)}</text>` : "")
      + `<text class="sn-axis${small ? " sn-lg" : ""}" x="${fixed(index * slot + slot / 2)}" y="${HEIGHT - 3}" text-anchor="middle">${bar.label}</text>`;
  }).join("");
  return raw(`<svg class="sn-svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Snowfall by day">${drawn}</svg>`);
}

export type Hour = { value: number; past: boolean; tick?: string };

/** One thin bar per hour; the hours already gone are faint and a line marks now. */
export function hourBars(hours: Hour[]) {
  const scale = Math.max(0.5, ...hours.map((hour) => hour.value));
  const slot = WIDTH / Math.max(1, hours.length);
  const room = HEIGHT - LABEL_ROOM - 4;
  const bars = hours.map((hour, index) => {
    const height = hour.value > 0 ? Math.max(1.5, hour.value / scale * room) : 0;
    return `<rect class="sn-fill${hour.past ? " sn-faint" : ""}" x="${fixed(index * slot + slot * 0.1)}" y="${fixed(HEIGHT - LABEL_ROOM - height)}" width="${fixed(slot * 0.8)}" height="${fixed(height)}" rx="1"/>`
      + (hour.tick ? `<text class="sn-axis" x="${fixed(index * slot)}" y="${HEIGHT - 3}">${hour.tick}</text>` : "");
  }).join("");
  const now = hours.findIndex((hour) => !hour.past);
  const marker = now > 0 ? `<line class="sn-now" x1="${fixed(now * slot)}" x2="${fixed(now * slot)}" y1="0" y2="${HEIGHT - LABEL_ROOM}"/>` : "";
  return raw(`<svg class="sn-svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Hourly snowfall">${bars}${marker}</svg>`);
}

export type Curve = { points: { x: number; y: number; d?: string }[]; faint?: boolean; name?: string };

/** Lines over a season (x = days since Oct 1, y = inches), drawn on one shared scale; the faint one is last year. */
export function seasonLines(curves: Curve[], xMax: number, labels: { x: number; text: string }[]) {
  const top = Math.max(1, ...curves.flatMap((curve) => curve.points.map((point) => point.y)));
  const room = HEIGHT - LABEL_ROOM - TOP_ROOM;
  const place = (point: { x: number; y: number }) => `${fixed(point.x / xMax * WIDTH)},${fixed(HEIGHT - LABEL_ROOM - point.y / top * room)}`;
  const lines = curves.filter((curve) => curve.points.length > 1).map((curve) => `<polyline class="sn-line${curve.faint ? " sn-faint-line" : ""}" points="${curve.points.map(place).join(" ")}"/>`).join("");
  const axis = labels.map((label) => `<text class="sn-axis" x="${fixed(label.x / xMax * WIDTH)}" y="${HEIGHT - 3}">${label.text}</text>`).join("");
  // For the hover readout: each curve's points already placed, with their dates (numbers and date text only).
  const hover = JSON.stringify({ w: WIDTH, h: HEIGHT, curves: curves.map((curve) => ({ name: curve.name ?? "", pts: curve.points.map((point) => [fixed(point.x / xMax * WIDTH), fixed(HEIGHT - LABEL_ROOM - point.y / top * room), fixed(point.y), point.d ?? ""]) })) });
  return raw(`<svg class="sn-svg sn-hover" data-hover='${hover.replace(/'/g, "")}' viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Snowpack this season against last year"><text class="sn-axis" x="0" y="9">${Math.round(top)}″</text>${lines}${axis}</svg>`);
}

/** A ring filled to `percent` (it can pass 100); the label sits in the middle. */
export function ring(percent: number | null, label: string) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const filled = percent === null ? 0 : Math.min(1, percent / 100) * circumference;
  return raw(`<svg class="sn-ring" viewBox="0 0 100 100" role="img" aria-label="Snowpack compared with the median">
    <circle class="sn-ring-track" cx="50" cy="50" r="${radius}"/>
    <circle class="sn-ring-fill" cx="50" cy="50" r="${radius}" stroke-dasharray="${fixed(filled)} ${fixed(circumference)}" transform="rotate(-90 50 50)"/>
    <text class="sn-ring-text" x="50" y="${percent === null ? 55 : 52}" text-anchor="middle">${label}</text></svg>`);
}
