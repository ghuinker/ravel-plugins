# Short matches

Two players race to 21, adding 1, 2 or 3 in turn. Anyone else watches. The app folder is `duel`.

| File | From |
|---|---|
| `rooms.ts` | `rooms.md` |
| `seats.ts` | `seats.md` |
| `checks.ts`, `rules.ts`, `rules.test.ts` | `cheating.md` |
| `store.ts` | `saving.md` |
| the four below | here |

`app.ts`:

```ts
import { app } from "@ravel/app.ts";

export default app({ path: "/duel", routes: { "": "./index" }, live: "./live" });
```

`live.ts`:

```ts
import { live } from "@ravel/live.ts";
import { type Room, rooms } from "./rooms.ts";
import { gone, newSeats, present, type Seats, sit } from "./seats.ts";
import { int, limiter, read } from "./checks.ts";
import { add, type Game, newGame } from "./rules.ts";
import { load, record, save } from "./store.ts";

type State = Game & { seats: Seats };

const all = rooms<State>((code) => load<State>(code) ?? { ...newGame(), seats: newSeats() });
const allowed = limiter(5);

function show(room: Room<State>) {
  const { total, turn, winner, seats } = room.state;
  const online = present(seats, room.here);
  for (const connection of room.here) {
    const seat = seats.who.indexOf(connection.who);
    connection.send(JSON.stringify({ total, turn, winner, names: seats.names, online, seat }));
  }
}

export default live({
  connect(connection) {
    const room = all.join(connection);
    if (!room) return connection.close("Too many games at once. Try again later.");
    sit(room.state.seats, connection, 2, room.here);
    save(room.code, room.state);
    show(room);
  },
  message(connection, message) {
    const room = all.of(connection);
    const asked = read(message);
    if (!room || !asked || !allowed(connection.who)) return;
    const game = room.state;
    const seat = game.seats.who.indexOf(connection.who);
    if (asked.look) return show(room);
    if (asked.again && seat >= 0 && game.winner !== null) Object.assign(game, newGame(game.turn));
    else if (game.seats.who.length === 2 && add(game, seat, int(asked.add, 1, 3))) {
      if (game.winner !== null) record(room.code, game.seats.names[game.winner]);
    } else return show(room);
    save(room.code, game);
    show(room);
  },
  close(connection) {
    const room = all.leave(connection);
    if (!room) return;
    gone(room.state.seats, connection.who, room.here);
    save(room.code, room.state);
    show(room);
  },
});
```

`index.ts`:

```ts
import { html } from "@ravel/html.ts";
import { clientScript } from "@ravel/client.ts";
import { recent } from "./store.ts";

export default async () => html`
  <p id="note" data-ignore-morph>Connecting…</p>
  <p id="total" data-ignore-morph></p>
  <p>
    <button type="button" data-add="1">+1</button>
    <button type="button" data-add="2">+2</button>
    <button type="button" data-add="3">+3</button>
    <button type="button" id="again" data-ignore-morph hidden>Play again</button>
  </p>
  <p><a href="?room=${crypto.randomUUID().slice(0, 8)}">New game</a> (send that page's address to a friend)</p>
  <ul>${recent().map((r) => html`<li>${r.room}: ${r.winner}</li>`)}</ul>
  ${await clientScript(import.meta.resolve("./duel.client.ts"), {}, { always: true })}`;
```

`duel.client.ts`:

```ts
import { connect } from "@ravel/live.client.ts";

const note = document.getElementById("note")!;
const total = document.getElementById("total")!;
const again = document.getElementById("again")!;

type View = { total: number; turn: number; winner: number | null; names: string[]; online: boolean[]; seat: number };

function status(view: View) {
  if (view.winner !== null) return view.winner === view.seat ? "You win" : `${view.names[view.winner]} wins`;
  if (view.names.length < 2) return "Waiting for a second player";
  if (view.online.includes(false)) return "A player is away";
  if (view.seat < 0) return "Watching";
  return view.turn === view.seat ? "Your turn" : "Their turn";
}

const game = connect("duel", {
  open: () => tell({ look: true }),
  message(data) {
    const view = JSON.parse(data as string) as View;
    note.textContent = status(view);
    total.textContent = String(view.total);
    again.hidden = view.winner === null || view.seat < 0;
  },
  close: (why, retry) => note.textContent = retry ? "Reconnecting…" : why,
});

function tell(what: object) {
  if (!game.send(JSON.stringify(what))) note.textContent = "Not connected yet";
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-add]")) {
  button.onclick = () => tell({ add: Number(button.dataset.add) });
}
again.onclick = () => tell({ again: true });
```

- To let friends without accounts play, open `/duel` in the space's `access`.
- Turn timers belong in the program: keep a deadline in the state, check it with one `setInterval` over the
  rooms, and send the deadline so each browser can count down.
- A quiz or party game is the same shape with more seats: answers stay in the program until everyone has
  answered or time is up.
