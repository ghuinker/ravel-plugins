# Sending changes only

Messages from browsers update the state; one timer sends what changed, a few times a second. Never answer every
message with a message to everyone.

Keep, for each connection, what it has been told. Each tick compare that with what it should see now.

`changes.ts`:

```ts
export type Thing = { id: number; x: number; y: number; name: string };
export type Seen = Map<number, string>;

export function changes(seen: Seen, now: Thing[]) {
  const moved: Thing[] = [], gone: number[] = [];
  const ids = new Set<number>();
  for (const { id, x, y, name } of now) {
    ids.add(id);
    const key = `${x},${y},${name}`;
    if (seen.get(id) === key) continue;
    seen.set(id, key);
    moved.push({ id, x, y, name });
  }
  for (const id of seen.keys()) {
    if (ids.has(id)) continue;
    seen.delete(id);
    gone.push(id);
  }
  return moved.length || gone.length ? { moved, gone } : null;
}
```

- One rule covers moving, arriving, leaving and walking out of sight.
- A slow connection (`connection.buffered` high) is skipped without calling `changes`, so the next call includes
  everything it missed.
- `seen.clear()` when the browser asks for the whole picture or changes area.
- Short keys and small numbers make messages smaller. Send what never changes (a map, a look) once.
- In a game with turns, the whole state after each move is small enough. Skip all this.
