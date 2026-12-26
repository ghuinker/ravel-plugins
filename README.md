# ravel-plugins

Plugins for Ravel sites. Each folder is one plugin, shaped like a site app: `app.ts`, `plugin.json` (label and description, and optionally a RavelUI `icon`, a `color` like `#3b82c4`, and a `picture`: a png, jpg or webp in the folder, up to 300 KB), `README.md` and `api.ts` when others may import from it. A plugin imports only the SDK and other plugins.

- `checks/`: data verification, a mark on a number that is wrong.
- `game-kit/`: guides for building games people play together.
- `highland/`: a theme with a hillside by day and by night.
- `snow/`: forecasts, snowpack, powder alerts and ski trips for the resorts you follow.
- `tags/`: Claude files your things under tags and suggests new ones.
