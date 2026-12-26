# Nearby only

In a crowded area, telling everyone about everyone grows with the square of the crowd. Tell each player about
the ones close enough to see. Sorting everyone into cells first keeps the search short.

`near.ts`:

```ts
export function grid<T extends { x: number; y: number }>(things: T[], range: number) {
  const cells = new Map<string, T[]>();
  for (const thing of things) {
    const key = `${Math.floor(thing.x / range)},${Math.floor(thing.y / range)}`;
    const cell = cells.get(key);
    if (cell) cell.push(thing);
    else cells.set(key, [thing]);
  }
  return (at: { x: number; y: number }): T[] => {
    const found: T[] = [];
    const cx = Math.floor(at.x / range), cy = Math.floor(at.y / range);
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let y = cy - 1; y <= cy + 1; y++) {
        for (const thing of cells.get(`${x},${y}`) ?? []) {
          if (Math.abs(thing.x - at.x) <= range && Math.abs(thing.y - at.y) <= range) found.push(thing);
        }
      }
    }
    return found;
  };
}
```

- Build one grid per area per tick, then ask it for each player.
- Make `range` a little more than half the screen, so people do not appear out of nowhere.
- Someone leaving range is reported like someone leaving (`changes.md`).
- Use the same function for who hears a chat line, or who a shout or an effect reaches.
