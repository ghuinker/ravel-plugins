# Load testing

The program has one thread and 256 MB. Before telling the owner a game holds many people, measure it with fake
connections. This runs the world of `worlds.md` with no server and no network.

`load.test.ts`:

```ts
import assert from "node:assert/strict";
import type { Connection } from "@ravel/live.ts";
import { input, join, tick } from "./world.ts";

const PLAYERS = 200;
const TICKS = 300;
const TICK_MS = 100;

Deno.test(`${PLAYERS} players walking`, () => {
  let bytes = 0;
  const all = Array.from({ length: PLAYERS }, (_, i): Connection => ({
    id: `c${i}`, who: `p${i}`, person: null, path: "/field", query: new URLSearchParams(), buffered: 0,
    send: (message) => bytes += message.length, close: () => {},
  }));
  all.forEach(join);
  const spent: number[] = [];
  for (let t = 0; t < TICKS; t++) {
    all.forEach((connection, i) => {
      if ((t + i) % 20 === 0) {
        input(connection, JSON.stringify({ x: Math.floor(Math.random() * 3) - 1, y: Math.floor(Math.random() * 3) - 1 }));
      }
    });
    const started = performance.now();
    tick();
    spent.push(performance.now() - started);
  }
  spent.sort((a, b) => a - b);
  const slow = spent[Math.floor(spent.length * 0.99)];
  const perPlayer = bytes / PLAYERS / (TICKS * TICK_MS / 1000);
  const memory = Deno.memoryUsage().rss / 1024 / 1024;
  console.log({ slowTickMs: slow.toFixed(1), bytesPerPlayerPerSecond: Math.round(perPlayer), memoryMB: Math.round(memory) });
  assert(slow < TICK_MS / 2, "a tick takes more than half its time");
});
```

Run it with `deno test -P load.test.ts`.

- A slow tick near `TICK_MS` means players will lag. Tick less often, shorten the range or send less.
- The test leaves out the network, and this machine may be faster than the live one, so keep plenty of room.
- Put the players where they would really be. A crowd on one spot is the worst case: try it.
- Then try it live with a few tabs (`?_as=ann`, `?_as=bo`), and read `ravel live log <app>` for errors.
- `.ravel/live.md` has how many connections a site can hold.
- Tell the owner what you measured, and that it was fake players on one machine.
