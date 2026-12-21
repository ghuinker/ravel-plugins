# notes

`/notes`: notes in the style of Mac Notes (tags instead of folders, pinning, trash kept 30 days, markdown), styled like iOS Notes.
Works offline (`.ravel/offline.md`): every note is in the page as `$_notes`, and the list,
editor render in the browser.

- `index.ts`: actions and the page. Note actions take the note's id in the payload. `save` sends the whole text as `body` and makes the note on the first save that has any text; `discard` removes a note that was emptied; the page load sweeps up leftover blank, untagged, unpinned notes. **A blank note is never kept.**
- `db.ts`: table `notes` (`table()`; text ids, times in ms); all queries. Folders were removed (tags replace them); the old `folder_id` column and `folders` table are left alone.
- `title.ts`: job `notes-title`: Haiku writes `auto_title` for a note whose first line is a paragraph (over 70 characters) once it has 12+ words; the list shows it. Started 20 s after such a save. ⋮ → Add title puts that title (or an empty line) on top of the text.
- `view.ts`: server markup (the open note reads like Apple Notes: only the text, with a small tags pill at the right above it (when it has tags) and the date as a quiet line under it; in the app the options are a native bar menu (`appMenu`), Done is the keyboard bar's ✓ and there is no top row; the ⋮ `menu()` (the top row holds the back link, Done and ⋮ and is folded away while a note is only being read, so the text starts right under the page top; Pin, Tags, Add title, Delete, or Restore and Delete forever; focusing the text (`$rf`) brings in Done on a phone and the floating format bar): the search box and filter menu (All notes, each tag, Deleted: `$view`, `$tag`), the round new-note button (`composeButtons`), and the editor. The note is one rich text whose first line is the title (styled in `notes.css`; a long first line isn't); a new note exists only in the browser (`ravel.add` with no action) and takes focus inside the tap so a phone raises the keyboard. Leaving it (`notesView.leaving`) drops it if still blank.
- `list.ts`: browser code for the list, preview, task toggles and the open note and view, which
  each device keeps in `localStorage`.
- `format.ts`: title/preview/date helpers (server and browser). `notePreview` strips markdown marks for the list.
- `notes.client.ts`: the page's `notesView` script, bundled by `clientScript()` (its `clientVersion()` changes on save, so the page re-runs it); the tests import `list.ts` directly.
- `notes.css`: the editor card, top row, date line and phone button.

- Tags: each note can carry several tags (through `@app/tags/api.ts`): a chip each in the list, a small tags pill right above the text (shown when the note has tags, or from ⋮ → Tags) that opens a menu of toggles, and a choice in the filter menu (`$tag`, matching any of a note's tags). Tagging needs a connection (`setTag` action with `tag` and `on`).
- A note has its own page at `/notes/<id>`: the app pushes it, a browser opens it beside the list. An unknown id gets a blank note, since a new one can open before its create action arrives.

Other apps read notes only through `api.ts` (`@app/notes/api.ts`); `home.ts` is the Notes card on Home (a `home` plug).
The open note has no pane behind it: text sits straight on the page background. In the app the date is left out and the text is pulled up under the native bar; in a browser the date is a line above the text.

- **Checklists**: a note tagged `Checklist` is a checklist (its text is `- [ ]` task lines). Its ⋮ menu gets Reset checklist (`resetChecks` in `list.ts`, in the browser, then saved), which clears every ticked box.
- `tag-items.ts`: notes as a taggable kind (`note`), plugged into Tags as `tags: "./tag-items"`.

The editor is RavelUI's `richField` and `richBar` (`@ravel/ui/rich_field.ts`): the first line is the title (`title: true`), the formatting bar floats while the text has focus. The page adds `${await richScript()}` and `richSignals` to its signals, and its attributes call `ravelRich.richLoad` / `ravelRich.richFocus`. The list is RavelUI `sectionLabel`, `group` and `row`; the filter and ⋮ are `menu` (sheet on a phone, popover on a computer). The page is wrapped in `screen({ inline: true })`.
## For whoever merges updates

- `api.ts` is the contract with other apps (assistant, home): keep its names and shapes, or update every caller.
- Requires `tags`.
