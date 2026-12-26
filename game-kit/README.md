# Game kit

Guides for building games people play together, on Ravel's live programs. There is nothing to import: copy the
samples into the site's own app and change them to fit the game. Nothing here goes in the plugin's folder.

Read `.ravel/live.md` first. It has the connection, saving and the limits. Then read only the files you need.

## Which game

- **Short matches** (a few people, minutes long: cards, board games, quizzes, duels): start with `matches.md`.
- **A world** (many people, many places, never ends): start with `worlds.md`.

Each of those is a small working game, and says which other files its code comes from.

## Topics

| File | When |
|---|---|
| `rooms.md` | several games at once in one program |
| `seats.md` | who plays, and getting the same place back after a reload or a dropped connection |
| `cheating.md` | any game where someone can win or gain |
| `saving.md` | state that outlives a restart, items, in-game money |
| `areas.md` | a world too big for one screen |
| `nearby.md` | many people in one area |
| `changes.md` | updates several times a second |
| `load-testing.md` | before telling the owner it holds many people |

## In every game

- The program decides what happens. A browser only says what its person wants to do.
- One program per app, and it keeps everything apart itself: rooms, areas, players.
- For friends without accounts, open the page in the space's `access` (`.ravel/sharing.md`).
- Try it with two players in two tabs: `?_as=ann` and `?_as=bo` (add to the query the page already has).
- Draw with RavelUI and the site's theme. The samples are bare on purpose.
