import assert from "node:assert/strict";
import { html } from "@ravel/html.ts";
import { fakeCtx } from "@ravel/test.ts";
import layout from "./index.ts";

const read = (path: string) => Deno.readTextFileSync(new URL(import.meta.resolve(path)));
const page = (client?: "web" | "ios") => layout({ ...fakeCtx({ client }), page: Object.assign(html`<p>x</p>`, { theme: {}, space: { id: "a", label: "A" } }), nav: [], spaces: [] } as never).then((out) => (out as { value: string }).value);

Deno.test("an immersive page hides the shell chrome and keeps the chat and back buttons", () => {
  const chrome = read("@ravel/ui/site_chrome.css") + read("@ravel/ui/site_tabs.css");
  for (const part of ["body:has([data-immersive])", "[data-shell-side]", "nav[data-tab-bar]", "[data-space-bar]", "[data-sub-row]"]) assert.ok(chrome.includes(part), part);
  assert.ok(chrome.includes(".top-group > :not(#claude-fab):not([data-immersive-back]) { display: none; }"));
});

Deno.test("the marker's value picks the corner", () => {
  const group = read("@ravel/ui/site_chrome.css");
  assert.match(group, /body:has\(\[data-immersive\]\) \.top-group \{ top: max\(/);
  assert.match(group, /\[data-immersive\^=bottom\]\) \.top-group \{ top: auto; bottom:/);
  assert.match(group, /\[data-immersive=bottom-left\]\) \.top-group \{ right: auto; left:/);
  assert.match(read("@ravel/ui/ai_place.client.ts"), /querySelector\("\[data-immersive\^=bottom\]"\)/);
});

Deno.test("the back pill is in the web layout and not in the iOS app", async () => {
  const web = await page();
  assert.match(web, /<button[^>]*data-immersive-back/);
  assert.match(web, /history\.back\(\)/);
  assert.match(web, /location\.href = '\/'/);
  assert.match(web, /id="back-pill"/);
  assert.doesNotMatch(await page("ios"), /<button[^>]*data-immersive-back/);
});
