# gallery

`/gallery`: "What Ravel can do". Examples grouped by what people do (track your life, home and family, show your work, run a business, dashboards, connect your tools, everywhere), each with a picture, a one-line description, the sentence that asks for it and a button that opens a new chat with that sentence as the draft (`ravelChat.ask`).

- `items.ts`: the data, `SECTIONS` and `ITEMS`. An item has `kind` (work, life or both listed) and `people` (solo, team, family, clients; empty fits everyone). `img` names a screenshot in `img/` (compressed, 200 KB at most); an item without one shows a tinted icon.
- `api.ts`: the `Item` type and `gallery({ kind?, people? })`, the items that fit one person. Other apps and setup import it from `@app/gallery/api.ts`.
- `index.ts`: the page. `?kind=work|life` and `?people=solo|team|family|clients` narrow it; the pills at the top set them.
- `img.ts`: copies `img/` into `private/gallery/` (the page serves pictures from there) when a file is missing or a different size.
