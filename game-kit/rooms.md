# Rooms

One program runs every game of the app. A room is a code in the page's address (`/duel?room=k3f9`), the state of
that game, and the connections looking at it.

`rooms.ts`:

```ts
import type { Connection } from "@ravel/live.ts";

export type Room<S> = { code: string; state: S; here: Set<Connection> };

export function rooms<S>(start: (code: string) => S, most = 200) {
  const open = new Map<string, Room<S>>();
  const codeOf = (connection: Connection) => {
    const code = connection.query.get("room") ?? "lobby";
    return /^[a-z0-9-]{1,20}$/.test(code) ? code : "lobby";
  };
  return {
    of: (connection: Connection) => open.get(codeOf(connection)),
    join(connection: Connection): Room<S> | undefined {
      const code = codeOf(connection);
      let room = open.get(code);
      if (!room) {
        if (open.size >= most) return;
        room = { code, state: start(code), here: new Set() };
        open.set(code, room);
      }
      room.here.add(connection);
      return room;
    },
    leave(connection: Connection): Room<S> | undefined {
      const room = open.get(codeOf(connection));
      room?.here.delete(connection);
      if (room && !room.here.size) open.delete(room.code);
      return room;
    },
  };
}
```

- `start(code)` runs when the first person arrives, so load a saved game there (`saving.md`). An empty room is
  dropped from memory.
- The code comes from the browser. Keep the pattern check and the cap, or anyone can fill memory with rooms.
- Anyone who can open the page and knows a code can join it. Make codes random for private games
  (`crypto.randomUUID().slice(0, 8)`).
- Send to `room.here` only. A lobby that lists open games is one more set of connections.
