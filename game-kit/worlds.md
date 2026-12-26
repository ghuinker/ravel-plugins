# Worlds

A map of areas that stays open. People walk about, see who is near, pick up coins and keep their place. The app
folder is `field`.

| File | From |
|---|---|
| `areas.ts` | `areas.md` |
| `near.ts` | `nearby.md` |
| `changes.ts` | `changes.md` |
| `checks.ts` | `cheating.md` |
| `bag.ts`, `bag.test.ts` | `saving.md` |
| the five below | here |

The world is in `world.ts`, with no timer of its own, so tests can drive it (`load-testing.md`).

`world.ts`:

```ts
import type { Connection, Message } from "@ravel/live.ts";
import { quietDb } from "@ravel/db.ts";
import { AREAS, SIZE, type Spot, START, step } from "./areas.ts";
import { grid } from "./near.ts";
import { changes, type Seen, type Thing } from "./changes.ts";
import { int, limiter, nameOf, read } from "./checks.ts";
import { coinsOf, earn } from "./bag.ts";

const RANGE = 8;
const BEHIND = 256 * 1024;
const STAY_MS = 30_000;

type Player = Thing & { area: string; dx: number; dy: number; tabs: Map<Connection, Seen>; left: number; unsaved: boolean };

const quiet = quietDb();
quiet.exec("CREATE TABLE IF NOT EXISTS field_spots (who TEXT PRIMARY KEY, area TEXT, x INTEGER, y INTEGER)");

const players = new Map<string, Player>();
const coins = new Map(Object.keys(AREAS).map((area) => [area, somewhere()]));
const allowed = limiter(20);
let ids = 0;

function somewhere() {
  return { x: 1 + Math.floor(Math.random() * (SIZE - 2)), y: 1 + Math.floor(Math.random() * (SIZE - 2)) };
}

function look(player: Player, connection: Connection) {
  player.tabs.get(connection)?.clear();
  const { area, id } = player;
  connection.send(JSON.stringify({ area, you: id, coin: coins.get(area), coins: coinsOf(connection.who) }));
}

export function join(connection: Connection) {
  let player = players.get(connection.who);
  if (!player) {
    const row = quiet.prepare("SELECT area, x, y FROM field_spots WHERE who = ?").get(connection.who) as Spot | undefined;
    const spot = row && AREAS[row.area] ? { area: row.area, x: row.x, y: row.y } : START;
    player = { ...spot, id: ++ids, name: nameOf(connection), dx: 0, dy: 0, tabs: new Map(), left: 0, unsaved: false };
    players.set(connection.who, player);
  }
  player.tabs.set(connection, new Map());
  look(player, connection);
}

export function input(connection: Connection, message: Message) {
  const player = players.get(connection.who);
  const asked = read(message);
  if (!player || !asked || !allowed(connection.who)) return;
  if (asked.look) return look(player, connection);
  player.dx = int(asked.x, -1, 1) ?? 0;
  player.dy = int(asked.y, -1, 1) ?? 0;
}

export function leave(connection: Connection) {
  const player = players.get(connection.who);
  if (!player) return;
  player.tabs.delete(connection);
  if (player.tabs.size) return;
  player.dx = player.dy = 0;
  player.left = Date.now();
}

function move(who: string, player: Player) {
  if (!player.dx && !player.dy) return;
  const from = player.area;
  Object.assign(player, step(player, player.dx, player.dy), { unsaved: true });
  const coin = coins.get(player.area)!;
  if (coin.x === player.x && coin.y === player.y) {
    earn(who, 1);
    coins.set(player.area, somewhere());
    for (const other of players.values()) {
      if (other.area !== player.area) continue;
      for (const connection of other.tabs.keys()) connection.send(JSON.stringify({ coin: coins.get(player.area) }));
    }
    for (const connection of player.tabs.keys()) connection.send(JSON.stringify({ coins: coinsOf(who) }));
  }
  if (player.area !== from) { for (const connection of player.tabs.keys()) look(player, connection); }
}

export function save() {
  const write = quiet.prepare("INSERT OR REPLACE INTO field_spots (who, area, x, y) VALUES (?, ?, ?, ?)");
  quiet.exec("BEGIN");
  for (const [who, p] of players) {
    if (!p.unsaved) continue;
    write.run(who, p.area, p.x, p.y);
    p.unsaved = false;
  }
  quiet.exec("COMMIT");
}

export function tick(now = Date.now()) {
  for (const [who, player] of players) {
    if (player.tabs.size) move(who, player);
    else if (now - player.left > STAY_MS) {
      save();
      players.delete(who);
    }
  }
  const areas = new Map<string, Player[]>();
  for (const player of players.values()) {
    const list = areas.get(player.area);
    if (list) list.push(player);
    else areas.set(player.area, [player]);
  }
  for (const list of areas.values()) {
    const near = grid(list, RANGE);
    for (const player of list) {
      if (!player.tabs.size) continue;
      const around = near(player);
      for (const [connection, seen] of player.tabs) {
        if (connection.buffered > BEHIND) continue;
        const changed = changes(seen, around);
        if (changed) connection.send(JSON.stringify(changed));
      }
    }
  }
}
```

`app.ts`:

```ts
import { app } from "@ravel/app.ts";

export default app({ path: "/field", routes: { "": "./index" }, live: "./live" });
```

`live.ts`:

```ts
import { live } from "@ravel/live.ts";
import { input, join, leave, save, tick } from "./world.ts";

setInterval(tick, 100);
setInterval(save, 5000);

export default live({ connect: join, message: input, close: leave, stop: save });
```

`index.ts`:

```ts
import { html } from "@ravel/html.ts";
import { clientScript } from "@ravel/client.ts";
import { SIZE } from "./areas.ts";

export default async () => html`
  <p id="note" data-ignore-morph>Connecting…</p>
  <canvas id="map" data-ignore-morph width="${SIZE * 16}" height="${SIZE * 16}" style="max-width:100%;touch-action:none"></canvas>
  <p>
    <button type="button" data-way="-1,0">←</button>
    <button type="button" data-way="0,-1">↑</button>
    <button type="button" data-way="0,1">↓</button>
    <button type="button" data-way="1,0">→</button>
  </p>
  ${await clientScript(import.meta.resolve("./field.client.ts"), {}, { always: true })}`;
```

`field.client.ts`:

```ts
import { connect } from "@ravel/live.client.ts";
import { AREAS } from "./areas.ts";
import type { Thing } from "./changes.ts";

const CELL = 16;
const note = document.getElementById("note")!;
const canvas = document.getElementById("map") as HTMLCanvasElement;
const paint = canvas.getContext("2d")!;
const others = new Map<number, Thing>();
let area = "town";
let you = 0;
let coins = 0;
let coin = { x: -1, y: -1 };

function square(x: number, y: number, color: string) {
  paint.fillStyle = color;
  paint.fillRect(x * CELL, y * CELL, CELL, CELL);
}

function draw() {
  paint.fillStyle = AREAS[area].color;
  paint.fillRect(0, 0, canvas.width, canvas.height);
  for (const door of AREAS[area].doors) square(door.x, door.y, "#8a6d3b");
  square(coin.x, coin.y, "#e0a800");
  for (const other of others.values()) {
    square(other.x, other.y, other.id === you ? "#d33" : "#335");
    paint.fillText(other.name, other.x * CELL, other.y * CELL - 2);
  }
  note.textContent = `${AREAS[area].name}: ${others.size} here, ${coins} coins`;
}

const world = connect("field", {
  open: () => world.send(JSON.stringify({ look: true })),
  message(data) {
    const got = JSON.parse(data as string) as {
      area?: string;
      you?: number;
      coin?: { x: number; y: number };
      coins?: number;
      moved?: Thing[];
      gone?: number[];
    };
    if (got.area) {
      area = got.area;
      you = got.you!;
      others.clear();
    }
    coin = got.coin ?? coin;
    coins = got.coins ?? coins;
    for (const thing of got.moved ?? []) others.set(thing.id, thing);
    for (const id of got.gone ?? []) others.delete(id);
    draw();
  },
  close: (why, again) => note.textContent = again ? "Reconnecting…" : why,
});

const KEYS: Record<string, string> = { ArrowUp: "0,-1", ArrowDown: "0,1", ArrowLeft: "-1,0", ArrowRight: "1,0" };
let held = "0,0";

function walk(way: string) {
  if (way === held) return;
  held = way;
  const [x, y] = way.split(",").map(Number);
  world.send(JSON.stringify({ x, y }));
}

const stopping = globalThis as { stopField?: AbortController };
stopping.stopField?.abort();
const { signal } = stopping.stopField = new AbortController();
addEventListener("keydown", (event) => {
  if (!KEYS[event.key]) return;
  event.preventDefault();
  walk(KEYS[event.key]);
}, { signal });
addEventListener("keyup", (event) => KEYS[event.key] === held && walk("0,0"), { signal });
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-way]")) {
  button.onpointerdown = () => walk(button.dataset.way!);
  button.onpointerup = button.onpointerleave = button.onpointercancel = () => walk("0,0");
}
```

- The browser sends only which way the person is walking, when that changes. The program walks them.
- A player stays 30 seconds after the last tab closes (`seats.md`), and their place is saved for next time.
- Chat, fights, trades and creatures are more message kinds in `input` and more steps in `tick`. Give each its
  own file as `world.ts` grows. Creatures are moved by `tick` and sent like players, with ids of their own.
- Larger maps need a view that follows the player: draw with the player in the middle.
