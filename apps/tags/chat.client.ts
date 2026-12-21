// "Ask AI" in any ⋮ menu: opens a new chat tab with a reference to the thing, ready for the owner to say what to do.
declare const chat: RavelChatClient; // passed in by the panel (@ravel/ui/ai_panel.ts)

const TITLE_MAX = 80;

const WHERE: Record<string, string> = {
  chat: "file chats/<id>.jsonl; the chats_meta table holds pin, hidden and summary",
  chats: "apps/chats",
  task: "table tasks",
  note: "table notes",
  tag: "table tags (items are in tags_items)",
  app: "apps folder",
  job: "background job registered in its app's app.ts (jobs)",
  notification: "apps/notifications (types declared in each app's app.ts, table notifications_log)",
  snow: "apps/snow (tables snow_resorts, snow_hourly, snow_days, snow_models, snow_pack)",
};

function ravelAsk(button: Element | null, kind: string, id: string) {
  const title = button?.closest(".ask-item")?.querySelector(".ask-title")?.textContent?.trim().slice(0, TITLE_MAX) ?? "";
  const named = title ? ` "${title}"` : "";
  const where = WHERE[kind] ?? kind;
  chat.ask(`About my ${kind}${named} (id ${id}, ${where}): `);
}

Object.assign(globalThis, { ravelAsk });
