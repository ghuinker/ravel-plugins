# ai

The chat on every page: a round button in the top-right pill (`chatButton()` in `api.ts`, placed in the kit's `topGroup` by the shell; its mark animates while the chat works),
opens a panel that drops from that pill with the core's `<ravel-chat>` (see `.ravel/chat.md`). The core draws the
conversation, keeps the chats and titles them; this app places it, themes it and adds extras.

- `index.ts`: the panel (hidden until opened) (`$chatOpen`), the offline card, the usage banner and the
  `checkUsage` action. It embeds the scripts below (each bundled by `clientCode()`), then the script each app lists as `ai` in its `plugs`
  (`pluginFiles()`), and runs them with `chat` (the chat client) and an AbortController `signal`.
- `working.ts`: the chat's working line, laid out as Ravel's "Thinking" line. The loader follows the work: Knot while thinking, Braid for web searches, Unravel for edits, Orbit for other tools, Pulse while waiting in line. The loader takes its colour from the space theme's accent (`--ui-accent`).
- `loader.client.ts`: the Ravel thread glyphs as a standalone canvas engine, inlined into the working line (the iOS app shows it in a bare web view) and run on the page for the button's busy mark. Each slot's thread is kept on `window`, so a re-rendered line morphs into the new kind instead of restarting.
- The pill and the chat button's rules (`.top-group`, `.ai-btn`, `.fab-*`) come from the kit's `topGroup` (`@ravel/ui/site_shell.ts`), which inlines them because the pill is drawn in the layout before the panel (a slot) and its `style.css` arrive.
- `style.css`: the panel's shape and animation, and the RavelUI tokens (`--ui-*`) mapped onto
  `<ravel-chat>` (`--ravel-chat-accent`, the tab, input and menu colors).
- `expand.client.ts`: adds "Expand chat" to the ⋮ menu; on desktop the open panel becomes a large centered card (`data-expanded` on `#claude-wrap`, remembered in localStorage).
- `place.client.ts`: on a computer the open chat hangs below the top-right group and moves up with it as the page scrolls, stopping 1rem from the top.
- `keyboard.client.ts`: lifts the panel above the phone keyboard.
- `usage-warning.ts`, `usage-warning.client.ts`: a banner when any plan limit is at 90% or more,
  checked on page load, on focusing the chat, when the tab returns and after a reply, at most every 2 minutes, or every minute once usage is high. The result is saved in localStorage, so tabs that didn't run the check show it too.
- `uh-oh.client.ts`: turns the core's red `.ravel-error` boxes into a card. For the first 90 seconds it shows the Ravel loop and "Working on it…" (the AI is usually mid-edit and fixes it) with the error hidden; after that it becomes "Uh oh" with the error and an "Ask AI to fix this" button (new chat with the error and page path). A ⋮ menu is always there: ask AI, show/hide error, copy.

Settings for the chat itself (the fixed suggestions, menu, hooks) are in the root `app.ts`'s `chat`.
`ravelChat.ask(text)` from anywhere opens the panel on a new chat with `text` as the draft.
