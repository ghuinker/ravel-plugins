# ai

The chat on every page, from the SDK: a round button in the top-right pill (`chatButton()` in `api.ts`, placed in the kit's `topGroup` by the shell) opens a panel that drops from that pill with the core's `<ravel-chat>` (see `.ravel/chat.md`). The core draws the conversation, keeps the chats and titles them; the SDK places it, themes it and adds extras.

- `index.ts`: mounts `aiPanel()` from `@ravel/ui/ai_panel.ts`. It embeds the panel's scripts (loader, keyboard lift, usage banner, "Uh oh" cards, Expand chat, placement, copy button) and the script each app lists as `ai` in its `plugs`, and runs them with `chat` (the chat client) and an AbortController `signal`. `aiPanel({ copy: false })` drops the copy button under replies.
- `working.ts`: the chat's working line (`working` in `@ravel/ai.ts`), for `chat.working` in the root `app.ts`.
- `suggestions.ts`: `chatEmpty()` from `@ravel/ai.ts`, for `chat.empty`: the loop and greeting, the `chat.suggestions` setting as buttons, then recent chats.
- The panel's rules are `@ravel/ui/ai_panel.css`; the pill and the button's rules come from the kit's `topGroup` (`@ravel/ui/site_shell.ts`).

`ravelChat.ask(text)` from anywhere opens the panel on a new chat with `text` as the draft.
