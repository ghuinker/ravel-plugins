# Cheating

Anyone can change the script in their own browser and send whatever they like. So:

- The browser sends what the person wants to do, such as `add 2` or `walk left`. The program works out where that
  leaves them: scores, positions, coins.
- The program checks every message: right shape, their seat, their turn, in range, not too soon.
- Time, dice, shuffles and positions are the program's. Speed is one step per tick, however many messages arrive.
- Never send what a player must not see (other hands, hidden things, answers) and hide it with CSS or script.
  Build each player's message separately.
- Names come from `connection.person` or your own list, and go on screen with `textContent`.
- A guest can come back as someone new, so give guests nothing worth farming: rankings and rewards are for
  signed-in people.

`checks.ts`:

```ts
import type { Connection, Message } from "@ravel/live.ts";

export function read(message: Message): Record<string, unknown> | null {
  if (typeof message !== "string" || message.length > 1000) return null;
  try {
    const value = JSON.parse(message);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export const int = (value: unknown, min: number, max: number): number | null =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? value as number : null;

export const nameOf = (connection: Connection): string => connection.person?.name.slice(0, 30) || "Guest";

export function limiter(perSecond: number) {
  let second = 0;
  const used = new Map<string, number>();
  return (who: string): boolean => {
    const now = Math.floor(Date.now() / 1000);
    if (now !== second) used.clear();
    second = now;
    const count = (used.get(who) ?? 0) + 1;
    used.set(who, count);
    return count <= perSecond;
  };
}
```

Keep the rules in their own file, with no connections in it, and test them.

`rules.ts` (race to 21: each turn adds 1, 2 or 3):

```ts
export const GOAL = 21;

export type Game = { total: number; turn: number; winner: number | null };

export const newGame = (turn = 0): Game => ({ total: 0, turn, winner: null });

export function add(game: Game, seat: number, n: number | null): boolean {
  if (n === null || game.winner !== null || seat !== game.turn || game.total + n > GOAL) return false;
  game.total += n;
  if (game.total === GOAL) game.winner = seat;
  else game.turn = 1 - game.turn;
  return true;
}
```

`rules.test.ts`:

```ts
import assert from "node:assert/strict";
import { add, newGame } from "./rules.ts";
import { int, read } from "./checks.ts";

Deno.test("only the player whose turn it is, within range", () => {
  const game = newGame();
  assert.equal(add(game, 1, 2), false);
  assert.equal(add(game, -1, 2), false);
  assert.equal(add(game, 0, int(9, 1, 3)), false);
  assert.equal(add(game, 0, int("2", 1, 3)), false);
  assert.equal(add(game, 0, 3), true);
  assert.equal(game.turn, 1);
});

Deno.test("anything but an object is ignored", () => {
  for (const bad of ["null", "5", "[1]", "{", "x".repeat(2000)]) assert.equal(read(bad), null);
});
```
