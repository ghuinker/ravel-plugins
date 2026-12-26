# Seats

A seat belongs to `connection.who`, which stays the same after a reload, a dropped connection or a restart of the
program. `connection.id` does not. One person can have two tabs on one seat.

`seats.ts`:

```ts
import type { Connection } from "@ravel/live.ts";
import { nameOf } from "./checks.ts";

export type Seats = { who: string[]; names: string[]; left: (number | null)[] };

const HOLD_MS = 2 * 60_000;

export const newSeats = (): Seats => ({ who: [], names: [], left: [] });

export const present = (seats: Seats, here: Iterable<Connection>): boolean[] => {
  const online = new Set([...here].map((c) => c.who));
  return seats.who.map((who) => online.has(who));
};

export function sit(seats: Seats, connection: Connection, size: number, here: Iterable<Connection>): number {
  const now = Date.now();
  const online = present(seats, here);
  online.forEach((is, i) => seats.left[i] = is ? null : seats.left[i] ?? now);
  let seat = seats.who.indexOf(connection.who);
  if (seat < 0) {
    seat = seats.who.length < size ? seats.who.length : seats.left.findIndex((at) => at !== null && now - at > HOLD_MS);
    if (seat < 0) return -1;
    seats.who[seat] = connection.who;
    seats.names[seat] = nameOf(connection);
  }
  seats.left[seat] = null;
  return seat;
}

export function gone(seats: Seats, who: string, here: Iterable<Connection>) {
  const seat = seats.who.indexOf(who);
  if (seat >= 0 && !present(seats, here)[seat]) seats.left[seat] = Date.now();
}
```

- Call `sit` in `connect` and `gone` in `close`. `-1` means they watch.
- A seat is held for 2 minutes after its player goes, then the next newcomer can take it. Set the hold to suit
  the game.
- `close` is not called when the program restarts, so keep seats with the saved game.
- The browser asks for the whole picture in `open`. Its script can run again over the same connection, and
  starts from nothing.
- In a world a seat is the character: keep it in memory for a while after the last tab closes, so a reload
  does not remove and re-add the player (`worlds.md`).
- A guest who clears cookies or uses another browser is a new `who`.
