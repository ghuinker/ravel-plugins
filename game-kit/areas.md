# Areas

A world is several areas in one program. Each player is in one, and hears about that one only. Doors move them.

`areas.ts`:

```ts
export const SIZE = 24;

export type Door = { x: number; y: number; to: string; tx: number; ty: number };
export type Area = { name: string; color: string; doors: Door[] };

export const AREAS: Record<string, Area> = {
  town: { name: "Town", color: "#e9e1c8", doors: [{ x: 23, y: 12, to: "forest", tx: 1, ty: 12 }] },
  forest: { name: "Forest", color: "#cfe3c5", doors: [{ x: 0, y: 12, to: "town", tx: 22, ty: 12 }] },
};

export type Spot = { area: string; x: number; y: number };
export const START: Spot = { area: "town", x: 12, y: 12 };

const within = (n: number) => Math.max(0, Math.min(SIZE - 1, n));

export function step(spot: Spot, dx: number, dy: number): Spot {
  const x = within(spot.x + dx), y = within(spot.y + dy);
  const door = AREAS[spot.area].doors.find((d) => d.x === x && d.y === y);
  return door ? { area: door.to, x: door.tx, y: door.ty } : { area: spot.area, x, y };
}
```

- A door leads to a square beside the door back, not onto it.
- On arrival send the new area and forget what that connection was told (`changes.md`).
- A saved area may no longer exist after an edit: fall back to `START`.
- A very large game can be two apps only if nothing passes between them. A game that keeps a lot of data can
  have its own space (`.ravel/live.md`).
