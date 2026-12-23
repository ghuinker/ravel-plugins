// Falling snow on a canvas: flakes drift down and sway, more of them the harder it's forecast to snow. Still, not animated, with reduced motion.
type Flake = { x: number; y: number; radius: number; speed: number; sway: number; phase: number };

const MIN_FLAKES = 24;
const MAX_EXTRA_FLAKES = 170;
const stops = new WeakMap<HTMLCanvasElement, () => void>();

function start(canvas: HTMLCanvasElement) {
  stops.get(canvas)?.();
  const context = canvas.getContext("2d");
  if (!context) return;
  const intensity = Math.min(1, Math.max(0, Number(canvas.dataset.intensity) || 0));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0, height = 0, frame = 0, last = 0;
  const flakes: Flake[] = [];

  const fit = () => {
    const ratio = devicePixelRatio || 1;
    width = canvas.clientWidth; height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const spawn = (): Flake => ({
    x: Math.random() * width, y: Math.random() * height, radius: 0.8 + Math.random() * 2.2,
    speed: 14 + Math.random() * 30 + intensity * 30, sway: 6 + Math.random() * 14, phase: Math.random() * Math.PI * 2,
  });
  const draw = () => {
    context.clearRect(0, 0, width, height);
    context.fillStyle = getComputedStyle(canvas).color;
    for (const flake of flakes) {
      context.globalAlpha = 0.35 + flake.radius / 4;
      context.beginPath();
      context.arc(flake.x + Math.sin(flake.phase) * flake.sway, flake.y, flake.radius, 0, Math.PI * 2);
      context.fill();
    }
  };
  const step = (now: number) => {
    if (!canvas.isConnected) return;
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const flake of flakes) {
      flake.y += flake.speed * seconds; flake.phase += seconds * 0.9;
      if (flake.y > height + 4) { flake.y = -4; flake.x = Math.random() * width; }
    }
    draw();
    frame = requestAnimationFrame(step);
  };

  fit();
  const count = Math.round(MIN_FLAKES + intensity * MAX_EXTRA_FLAKES);
  for (let index = 0; index < count; index++) flakes.push(spawn());
  const observer = new ResizeObserver(() => { fit(); if (reduced) draw(); });
  observer.observe(canvas);
  stops.set(canvas, () => { cancelAnimationFrame(frame); observer.disconnect(); });
  if (reduced) draw(); else frame = requestAnimationFrame((now) => { last = now; step(now); });
}

// The map: OpenTopoMap tiles under the lines and parking pins, dragged with a finger or mouse, pinched or scrolled to zoom. Tiles saved on the device
// (the "Save offline" row) are read first, so it still draws with no signal.
type LatLon = [number, number];
type MapData = {
  runs: { n: string; o: boolean | null; c: string; s: boolean; p: LatLon[] }[]; lifts: { n: string; o: boolean | null; s: boolean; p: LatLon[] }[];
  pins: { n: string; price: string; note: string; free: boolean; p: LatLon }[]; tracks: LatLon[][];
};
const TILE = 256, TILE_URL = "https://tile.opentopomap.org", REF_ZOOM = 17, MIN_ZOOM = 11.5, MAX_ZOOM = 17.5;
const CACHE = "snow-tiles-v1", SAVE_ZOOMS = [12, 13, 14, 15, 16], SAVE_MAX_TILES = 900, SAVE_PAUSE_MS = 60, SAVE_PARALLEL = 3;
const SVG = "http://www.w3.org/2000/svg";
const norm = ([lat, lon]: LatLon): [number, number] => {
  const sin = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
};
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => { const node = document.createElement(tag); node.className = cls; if (text) node.textContent = text; return node; };

/** A saved tile as an object URL, or null when it isn't on the device. */
async function savedTile(url: string): Promise<string | null> {
  try {
    const hit = await (await caches.open(CACHE)).match(url);
    return hit ? URL.createObjectURL(await hit.blob()) : null;
  } catch { return null; }
}
/** Points an <img> at a tile: the saved copy when there is one, the network otherwise. */
async function tileInto(node: HTMLImageElement, url: string) {
  const saved = await savedTile(url);
  if (saved) { node.dataset.blob = saved; node.src = saved; } else node.src = url;
}

const watched = new WeakSet<SVGElement>();

/** The small map on the page: asks for its tiles once it is near the screen, from the saved copies first, so it draws offline too. */
function preview(svg: SVGElement) {
  if (watched.has(svg)) return;
  watched.add(svg);
  let near = false;
  const fill = () => {
    if (!near) return;
    for (const image of svg.querySelectorAll<SVGImageElement>("image[data-href]")) {
      const url = image.getAttribute("data-href")!;
      if (image.hasAttribute("href") && image.dataset.tile === url) continue;
      image.dataset.tile = url;
      savedTile(url).then((saved) => image.setAttribute("href", saved ?? url));
    }
  };
  new IntersectionObserver((entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    near = true;
    fill();
  }, { rootMargin: "200px" }).observe(svg);
  // A live refresh takes the tiles' hrefs out again.
  new MutationObserver(fill).observe(svg, { subtree: true, childList: true, attributes: true, attributeFilter: ["href", "data-href"] });
}

type Box = [number, number, number, number];
/** Tile addresses covering a box [south, west, north, east] at the zooms worth saving, fewer zooms when there would be too many. */
function tilesFor(box: Box, zooms = SAVE_ZOOMS, max = SAVE_MAX_TILES): { z: number; x: number; y: number }[] {
  const list = (upTo: number) => zooms.filter((z) => z <= upTo).flatMap((z) => {
    const [x0, y1] = norm([box[0], box[1]]), [x1, y0] = norm([box[2], box[3]]);
    const n = 2 ** z, tiles: { z: number; x: number; y: number }[] = [];
    for (let x = Math.floor(x0 * n); x <= Math.floor(x1 * n); x++) for (let y = Math.floor(y0 * n); y <= Math.floor(y1 * n); y++) tiles.push({ z, x, y });
    return tiles;
  });
  let top = Math.max(...zooms), tiles = list(top);
  while (tiles.length > max && top > Math.min(...zooms)) tiles = list(--top);
  return tiles;
}

/** Downloads the tiles around a resort onto the device, gently, and reports progress in the row's note. */
async function saveOffline(button: HTMLElement) {
  const row = button.closest<HTMLElement>(".sn-offline");
  if (!row || row.dataset.busy) return;
  const note = row.querySelector<HTMLElement>(".sn-offline-note");
  const say = (text: string) => { if (note) note.textContent = text; };
  const box = (row.dataset.box ?? "").split(",").map(Number) as Box;
  if (box.length !== 4 || box.some((value) => !Number.isFinite(value))) return;
  if (!("caches" in globalThis)) { say("Maps can only be saved from the secure (https) site."); return; }
  row.dataset.busy = "1";
  const cache = await caches.open(CACHE);
  const tiles = tilesFor(box);
  let done = 0, failed = 0, bytes = 0, next = 0;
  const worker = async () => {
    while (next < tiles.length) {
      const tile = tiles[next++];
      const url = `${TILE_URL}/${tile.z}/${tile.x}/${tile.y}.png`;
      try {
        if (!(await cache.match(url))) {
          const response = await fetch(url, { mode: "cors" });
          if (!response.ok) throw new Error(String(response.status));
          bytes += Number(response.headers.get("content-length") ?? 0);
          await cache.put(url, response);
          await new Promise((resolve) => setTimeout(resolve, SAVE_PAUSE_MS));
        }
      } catch { failed++; }
      say(`Saving ${++done} of ${tiles.length}…`);
    }
  };
  await Promise.all(Array.from({ length: SAVE_PARALLEL }, worker));
  delete row.dataset.busy;
  const saved = tiles.length - failed;
  if (saved > tiles.length * 0.9) {
    localStorage.setItem(`snow-offline:${row.dataset.slug}`, JSON.stringify({ at: Date.now(), tiles: saved }));
    say(`Saved ${saved} tiles${bytes ? ` (${Math.round(bytes / 1e6)} MB)` : ""} · ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`);
  } else say(`Only ${saved} of ${tiles.length} tiles saved. Check your connection and try again.`);
}

/** Shows when the area was saved, and saves it by itself on a good connection when a trip is close and nothing is saved yet. */
function offlineRow(row: HTMLElement) {
  const raw = localStorage.getItem(`snow-offline:${row.dataset.slug}`);
  const note = row.querySelector<HTMLElement>(".sn-offline-note");
  const saved = raw ? JSON.parse(raw) as { at: number; tiles: number } : null;
  if (saved && note) note.textContent = `Saved ${saved.tiles} tiles · ${new Date(saved.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  const stale = !saved || Date.now() - saved.at > 7 * 86_400_000;
  if (row.dataset.auto === "1" && stale && navigator.onLine && !row.dataset.busy) saveOffline(row);
}

type MapHandle = { finish: () => void; mode: (next: "today" | "skied") => void; locate: () => void };
let activeMap: MapHandle | null = null;
// The native bar's Close, Today / Skied and locate buttons read these signals, which the page binds to hidden inputs.
const setSignal = (name: string, value: boolean | string) => {
  const input = document.querySelector<HTMLInputElement>(`[data-bind\\:${name}], [data-bind-${name}]`);
  if (!input) return;
  if (input.type === "checkbox") input.checked = value === true; else input.value = String(value);
  input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true }));
};

function openMap(_button: HTMLElement, start: "today" | "skied" = "today") {
  if (activeMap) return;
  const native = !!document.querySelector("[data-native-map]");
  const raw = document.querySelector(".sn-mapdata")?.textContent;
  if (!raw) return;
  const data = JSON.parse(raw) as MapData;
  const root = make("div", "sn-fs");
  const view = make("div", "sn-fs-view");
  const tiles = make("div", "sn-fs-tiles");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "sn-fs-svg");
  const group = document.createElementNS(SVG, "g");
  const names = document.createElementNS(SVG, "g");
  names.setAttribute("class", "sn-fs-names");
  svg.append(group, names);
  const pinLayer = make("div", "sn-fs-pins");
  const me = make("span", "sn-fs-me"); me.hidden = true;
  const card = make("div", "sn-fs-card");
  const close = make("button", "sn-fs-btn sn-fs-close", "✕"); close.type = "button"; close.setAttribute("aria-label", "Close the map");
  const zoomBox = make("div", "sn-fs-zoom");
  const plus = make("button", "sn-fs-btn", "+"); const minus = make("button", "sn-fs-btn", "−"); const locate = make("button", "sn-fs-btn", "◎");
  plus.type = minus.type = locate.type = "button";
  plus.setAttribute("aria-label", "Zoom in"); minus.setAttribute("aria-label", "Zoom out"); locate.setAttribute("aria-label", "Show where I am");
  zoomBox.append(plus, minus, locate);
  pinLayer.append(me);
  view.append(tiles, svg, pinLayer);
  const modes = make("div", "sn-fs-modes");
  const modeButtons = (["today", "skied"] as const).map((mode) => { const node = make("button", "sn-fs-mode", mode === "today" ? "Today" : "Skied"); node.type = "button"; node.dataset.mode = mode; return node; });
  if (data.tracks.length) modes.append(...modeButtons);
  if (native) root.classList.add("sn-fs-native");
  root.append(view, close, modes, zoomBox, card);
  document.body.append(root);
  document.documentElement.classList.add("sn-fs-open");

  const px = (point: LatLon) => { const [x, y] = norm(point); const scale = TILE * 2 ** REF_ZOOM; return [x * scale, y * scale]; };
  const line = (points: LatLon[]) => points.map((point) => px(point).map((value) => value.toFixed(1)).join(",")).join(" ");
  const add = (tag: string, attrs: Record<string, string>, parent: Element) => { const node = document.createElementNS(SVG, tag); for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value); parent.append(node); return node; };
  const layer = (cls: string) => add("g", { class: cls }, group);
  const today = layer("sn-fs-gtoday"), skied = layer("sn-fs-gskied");
  const labels: { node: SVGTextElement; min: number; mode: "today" | "skied" }[] = [];
  const label = (text: string, point: LatLon, cls: string, min: number, mode: "today" | "skied") => {
    const [x, y] = px(point); const node = add("text", { x: String(x), y: String(y), class: cls }, names) as SVGTextElement; node.textContent = text; labels.push({ node, min, mode });
  };
  const mid = (points: LatLon[]) => points[Math.floor(points.length / 2)];
  // Today: closed runs faint, open runs in their colour, closed lifts dotted.
  for (const run of data.runs.filter((entry) => entry.o === false)) add("polyline", { points: line(run.p), class: "sn-fs-closed" }, today);
  for (const lift of data.lifts) add("polyline", { points: line(lift.p), class: lift.o === false ? "sn-fs-lift sn-fs-lift-closed" : "sn-fs-lift" }, today);
  for (const run of data.runs.filter((entry) => entry.o === true)) {
    add("polyline", { points: line(run.p), class: "sn-fs-case" }, today);
    add("polyline", { points: line(run.p), style: `stroke:${run.c}`, class: "sn-fs-line" }, today);
    label(run.n, mid(run.p), "sn-fs-runname", 15.5, "today");
  }
  for (const lift of data.lifts.filter((entry) => entry.o !== false)) label(lift.n, mid(lift.p), "sn-fs-liftname", 14.5, "today");
  // Skied: your tracks underneath, runs you have skied solid, the rest faint.
  for (const track of data.tracks) add("polyline", { points: line(track), class: "sn-fs-track" }, skied);
  for (const run of data.runs.filter((entry) => !entry.s)) add("polyline", { points: line(run.p), class: "sn-fs-unskied" }, skied);
  for (const lift of data.lifts) add("polyline", { points: line(lift.p), class: lift.s ? "sn-fs-lift" : "sn-fs-lift sn-fs-lift-closed" }, skied);
  for (const run of data.runs.filter((entry) => entry.s)) {
    add("polyline", { points: line(run.p), class: "sn-fs-case" }, skied);
    add("polyline", { points: line(run.p), style: `stroke:${run.c}`, class: "sn-fs-done" }, skied);
    label(run.n, mid(run.p), "sn-fs-runname", 15.5, "skied");
  }

  const pinNodes = data.pins.map((pin) => {
    const node = make("button", `sn-fs-pin ${pin.free ? "sn-fs-pin-free" : ""}`);
    node.type = "button"; node.setAttribute("aria-label", `${pin.n}, ${pin.price}`);
    node.append(make("span", "sn-fs-pin-p", "P"), make("span", "sn-fs-pin-price", pin.price));
    node.addEventListener("click", (event) => {
      event.stopPropagation();
      card.replaceChildren(make("b", "sn-fs-card-name", pin.n), make("span", `sn-fs-card-price ${pin.free ? "sn-free" : ""}`, pin.price), make("p", "sn-fs-card-note", pin.note));
      card.classList.add("sn-fs-card-on");
      for (const other of pinNodes) other.node.classList.toggle("sn-fs-pin-on", other.node === node);
    });
    pinLayer.append(node);
    return { node, at: norm(pin.p) };
  });

  let mode: "today" | "skied" = "today";
  const setMode = (next: "today" | "skied", reframe = false) => { mode = next; setSignal("snmode", next); if (reframe) fit(next === "skied" && skiedPoints.length > 1 ? skiedPoints : everything); root.classList.toggle("sn-fs-m-skied", next === "skied"); for (const node of modeButtons) node.classList.toggle("sn-fs-mode-on", node.dataset.mode === next); render(); };

  // The view is a centre (0-1 across the world) and a zoom; everything is placed from those two.
  // Frame what is running and the lots, like the small map; with nothing running, frame everything.
  const running = [...data.runs.filter((run) => run.o === true).flatMap((run) => run.p), ...data.lifts.filter((lift) => lift.o !== false).flatMap((lift) => lift.p), ...data.pins.map((pin) => pin.p)];
  const everything = running.length > 1 ? running : [...data.runs.flatMap((run) => run.p), ...data.lifts.flatMap((lift) => lift.p), ...data.pins.map((pin) => pin.p)];
  // Skied view: frame the owner's tracks.
  const skiedPoints = [...data.tracks.flat(), ...data.pins.map((pin) => pin.p)];
  let cx = 0, cy = 0, zoom = 14;
  let mine: [number, number] | null = null;
  const fit = (points: LatLon[]) => {
    // Ignore the odd stray point (a walk to the car): frame from the 2nd to the 98th percentile.
    const trim = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return [sorted[Math.floor(sorted.length * 0.02)], sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))]]; };
    const [x0, x1] = trim(points.map((point) => norm(point)[0])), [y0, y1] = trim(points.map((point) => norm(point)[1]));
    const xs = [x0, x1], ys = [y0, y1];
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
    const w = view.clientWidth, h = view.clientHeight;
    const span = Math.max((Math.max(...xs) - Math.min(...xs)) * 1.15 || 1e-5, 1e-5), tall = Math.max((Math.max(...ys) - Math.min(...ys)) * 1.15 || 1e-5, 1e-5);
    zoom = Math.min(16, Math.max(MIN_ZOOM, Math.log2(Math.min(w / (span * TILE), h / (tall * TILE)))));
  };
  const tileNodes = new Map<string, HTMLImageElement>();
  const drop = (node: HTMLImageElement) => { if (node.dataset.blob) URL.revokeObjectURL(node.dataset.blob); node.remove(); };
  function render() {
    const w = view.clientWidth, h = view.clientHeight;
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const tz = Math.min(17, Math.max(11, Math.round(zoom))), size = TILE * 2 ** (zoom - tz), world = TILE * 2 ** tz;
    const left = cx * world - w / 2 / (size / TILE), top = cy * world - h / 2 / (size / TILE);
    const wanted = new Set<string>();
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w / (size / TILE)) / TILE); tx++) for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + h / (size / TILE)) / TILE); ty++) {
      if (ty < 0 || ty >= 2 ** tz) continue;
      const key = `${tz}/${((tx % 2 ** tz) + 2 ** tz) % 2 ** tz}/${ty}`;
      wanted.add(`${key}@${tx}`);
      let node = tileNodes.get(`${key}@${tx}`);
      if (!node) { node = new Image(); node.alt = ""; node.draggable = false; tiles.append(node); tileNodes.set(`${key}@${tx}`, node); tileInto(node, `${TILE_URL}/${key}.png`); }
      node.style.cssText = `left:${((tx * TILE - left) * size / TILE).toFixed(1)}px;top:${((ty * TILE - top) * size / TILE).toFixed(1)}px;width:${size.toFixed(2)}px;height:${size.toFixed(2)}px`;
    }
    for (const [key, node] of tileNodes) if (!wanted.has(key)) { drop(node); tileNodes.delete(key); }
    const scale = 2 ** (zoom - REF_ZOOM), centre = [cx * TILE * 2 ** REF_ZOOM, cy * TILE * 2 ** REF_ZOOM];
    const transform = `translate(${w / 2} ${h / 2}) scale(${scale}) translate(${-centre[0]} ${-centre[1]})`;
    group.setAttribute("transform", transform); names.setAttribute("transform", transform);
    root.style.setProperty("--fs", `${(13 / scale).toFixed(3)}px`); root.style.setProperty("--fw", `${(3.5 / scale).toFixed(3)}px`);
    root.classList.toggle("sn-fs-far", zoom < 14.5);
    for (const { node, min, mode: own } of labels) node.style.display = zoom >= min && own === mode ? "" : "none";
    const total = TILE * 2 ** zoom;
    for (const { node, at } of pinNodes) node.style.transform = `translate(${(at[0] - cx) * total + w / 2}px, ${(at[1] - cy) * total + h / 2}px)`;
    if (mine) { me.hidden = false; me.style.transform = `translate(${(mine[0] - cx) * total + w / 2}px, ${(mine[1] - cy) * total + h / 2}px)`; }
  }
  const zoomAt = (x: number, y: number, next: number) => {
    const w = view.clientWidth, h = view.clientHeight, before = TILE * 2 ** zoom;
    const wx = cx + (x - w / 2) / before, wy = cy + (y - h / 2) / before;
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    const after = TILE * 2 ** zoom;
    cx = wx - (x - w / 2) / after; cy = wy - (y - h / 2) / after;
    render();
  };

  const pointers = new Map<number, [number, number]>();
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  view.addEventListener("pointerdown", (event) => { if ((event.target as Element).closest(".sn-fs-pin")) return; view.setPointerCapture(event.pointerId); pointers.set(event.pointerId, [event.clientX, event.clientY]); card.classList.remove("sn-fs-card-on"); for (const other of pinNodes) other.node.classList.remove("sn-fs-pin-on"); });
  view.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const rect = view.getBoundingClientRect();
    if (pointers.size >= 2) {
      const before = spread();
      pointers.set(event.pointerId, [event.clientX, event.clientY]);
      const [a, b] = [...pointers.values()];
      if (before > 0) zoomAt((a[0] + b[0]) / 2 - rect.left, (a[1] + b[1]) / 2 - rect.top, zoom + Math.log2(spread() / before));
      return;
    }
    const total = TILE * 2 ** zoom;
    cx -= (event.clientX - last[0]) / total; cy -= (event.clientY - last[1]) / total;
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    render();
  });
  const release = (event: PointerEvent) => { pointers.delete(event.pointerId); };
  view.addEventListener("pointerup", release); view.addEventListener("pointercancel", release);
  view.addEventListener("wheel", (event) => { event.preventDefault(); const rect = view.getBoundingClientRect(); zoomAt(event.clientX - rect.left, event.clientY - rect.top, zoom - event.deltaY * 0.0025); }, { passive: false });
  view.addEventListener("dblclick", (event) => { const rect = view.getBoundingClientRect(); zoomAt(event.clientX - rect.left, event.clientY - rect.top, zoom + 1); });
  plus.addEventListener("click", () => zoomAt(view.clientWidth / 2, view.clientHeight / 2, zoom + 1));
  minus.addEventListener("click", () => zoomAt(view.clientWidth / 2, view.clientHeight / 2, zoom - 1));
  for (const node of modeButtons) node.addEventListener("click", () => setMode(node.dataset.mode as "today" | "skied", true));
  // "Where am I": GPS works with no signal, so the dot lands on the saved map too.
  let watch = -1;
  const doLocate = () => {
    if (!navigator.geolocation) return;
    if (watch >= 0) { if (mine) { [cx, cy] = mine; zoom = Math.max(zoom, 15.5); render(); } return; }
    let first = true;
    watch = navigator.geolocation.watchPosition((position) => {
      mine = norm([position.coords.latitude, position.coords.longitude]);
      if (first) { first = false; [cx, cy] = mine; zoom = Math.max(zoom, 15.5); }
      render();
    }, () => { watch = -1; card.replaceChildren(make("b", "sn-fs-card-name", "Can't find you"), make("p", "sn-fs-card-note", "Location is off or not available. Allow location for this site to see where you are on the map.")); card.classList.add("sn-fs-card-on"); }, { enableHighAccuracy: true });
  };
  locate.addEventListener("click", doLocate);
  const finish = () => {
    activeMap = null; setSignal("snmap", false);
    document.removeEventListener("keydown", onKey); resize.disconnect(); if (watch >= 0) navigator.geolocation.clearWatch(watch);
    for (const node of tileNodes.values()) drop(node);
    root.remove(); document.documentElement.classList.remove("sn-fs-open");
  };
  const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") finish(); };
  document.addEventListener("keydown", onKey);
  close.addEventListener("click", finish);
  const resize = new ResizeObserver(render);
  resize.observe(view);
  activeMap = { finish, mode: (next) => { if (next === "today" || data.tracks.length) setMode(next, true); }, locate: doLocate };
  setSignal("snhas", data.tracks.length > 0); setSignal("snmap", true);
  setMode(start === "skied" && data.tracks.length ? "skied" : "today", true);
}

// Hover (or touch) on a season chart: a guide line, a dot on each curve and a readout with the date and inches.
type HoverData = { w: number; h: number; curves: { name: string; pts: [number, number, number, string][] }[] };
const dayText = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
function hoverChart(event: PointerEvent) {
  const svg = (event.target as Element | null)?.closest?.("svg.sn-hover") as SVGSVGElement | null;
  if (!svg) return;
  const box = svg.parentElement as HTMLElement;
  let tip = box.querySelector<HTMLElement>(".sn-tip");
  if (!tip) { tip = make("div", "sn-tip"); box.append(tip); box.style.position = "relative"; }
  const data = JSON.parse(svg.dataset.hover || "null") as HoverData | null;
  if (!data) return;
  const rect = svg.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * data.w;
  svg.querySelectorAll(".sn-guide").forEach((node) => node.remove());
  const lines: string[] = [];
  const guide = document.createElementNS(SVG, "line");
  guide.setAttribute("class", "sn-guide"); guide.setAttribute("y1", "0"); guide.setAttribute("y2", String(data.h - 16));
  let guideX = x;
  for (const curve of data.curves) {
    let best: [number, number, number, string] | null = null;
    for (const point of curve.pts) if (!best || Math.abs(point[0] - x) < Math.abs(best[0] - x)) best = point;
    if (!best || Math.abs(best[0] - x) > 12) continue;
    guideX = best[0];
    const dot = document.createElementNS(SVG, "circle");
    dot.setAttribute("class", "sn-guide sn-dot"); dot.setAttribute("cx", String(best[0])); dot.setAttribute("cy", String(best[1])); dot.setAttribute("r", "3");
    if (curve.name === "Last year") dot.setAttribute("opacity", ".6");
    svg.append(dot);
    lines.push(`${curve.name}: ${Math.round(best[2] * 10) / 10}″ · ${best[3] ? dayText(best[3]) : ""}`);
  }
  if (!lines.length) { tip.hidden = true; return; }
  guide.setAttribute("x1", String(guideX)); guide.setAttribute("x2", String(guideX));
  svg.prepend(guide);
  tip.replaceChildren(...lines.reverse().map((line) => make("div", "sn-tip-row", line)));
  tip.hidden = false;
  const left = guideX / data.w * rect.width;
  tip.style.left = `${Math.min(Math.max(left, tip.offsetWidth / 2), rect.width - tip.offsetWidth / 2)}px`;
}
const hoverFlag = globalThis as { snowHoverOn?: boolean };
if (!hoverFlag.snowHoverOn) {
  hoverFlag.snowHoverOn = true;
  document.addEventListener("pointermove", hoverChart);
  document.addEventListener("pointerdown", hoverChart);
  document.addEventListener("pointerleave", () => document.querySelectorAll(".sn-guide").forEach((node) => node.remove()), true);
}

Object.assign(globalThis, { snowFall: { start }, snowMap: { open: openMap, close: () => activeMap?.finish(), mode: (next: "today" | "skied") => activeMap?.mode(next), locate: () => activeMap?.locate(), preview, saveOffline, offlineRow } });
