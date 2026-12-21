import { assertEquals } from "jsr:@std/assert";
import { settings } from "./settings.ts";
import { gate } from "./gate.ts";
import { inbox, markRead, unreadCount } from "./db.ts";
import { markShown } from "./account.ts";
import { logNotification } from "./db.ts";

Deno.test("a blocked notification still lands unread in the inbox until marked read", async () => {
  settings.set("on", false);
  const before = unreadCount();
  assertEquals(await gate({ title: "Quiet one", body: "Details", path: "/tasks", thread: "reminder" }), null);
  const [row] = inbox(1);
  assertEquals([row.title, row.body, row.path, row.sent, row.read_at], ["Quiet one", "Details", "/tasks", 0, null]);
  assertEquals(unreadCount(), before + 1);
  markRead([row.id]);
  assertEquals(unreadCount(), before);
  settings.set("on", true);
});

Deno.test("markShown clears every unread row, even past the 20 shown", () => {
  for (let i = 0; i < 25; i++) logNotification({ type: "t", title: `n${i}`, verdict: { send: true } as never });
  assertEquals(unreadCount() >= 25, true);
  markShown();
  assertEquals(unreadCount(), 0);
});
