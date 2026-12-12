import assert from "node:assert/strict";
import page from "./index.ts";
import { gallery } from "./api.ts";
import { ITEMS, SECTIONS } from "./items.ts";
import { icon, type IconName } from "@ravel/ui/icons.ts";
import { fakeCtx } from "@ravel/test.ts";
import { target } from "./img.ts";

target.to = new URL(`file://${Deno.makeTempDirSync()}/`);

const query = (q: Record<string, string>) => fakeCtx({ query: q });

Deno.test("every item sits in a section, has an ask and a known icon", () => {
  const sections = new Set(SECTIONS.map((s) => s.id));
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  for (const item of ITEMS) {
    assert.ok(sections.has(item.section), item.id);
    assert.ok(item.ask.length > 20 && item.text && item.kind.length, item.id);
    assert.match(icon(item.icon as IconName).value, /<svg/, item.id);
  }
  for (const s of SECTIONS) assert.ok(ITEMS.some((i) => i.section === s.id), s.id);
});

Deno.test("gallery filters by kind and by who uses it", () => {
  assert.equal(gallery().length, ITEMS.length);
  assert.ok(gallery({ kind: "life" }).every((i) => i.kind.includes("life")));
  assert.ok(gallery({ kind: "work" }).every((i) => i.kind.includes("work")));
  assert.equal(gallery({ kind: "both" }).length, ITEMS.length);
  const family = gallery({ kind: "life", people: "family" });
  assert.ok(family.some((i) => i.id === "meals"));
  assert.ok(!family.some((i) => i.id === "invoices"));
  assert.ok(gallery({ people: "team" }).some((i) => i.id === "ambassadors"));
  assert.ok(!gallery({ people: "family" }).some((i) => i.id === "ambassadors"));
});

Deno.test("every persona sees at least three examples", () => {
  for (const [kind, people] of [["work", "team"], ["work", "clients"], ["life", "solo"], ["life", "family"], ["both", "solo"]]) {
    assert.ok(gallery({ kind, people }).length >= 3, `${kind} ${people}`);
  }
});

Deno.test("the page lists sections, asks and respects the filter", async () => {
  const all = (await page(query({}))).value;
  assert.match(all, /What Ravel can do/);
  assert.match(all, /data-ask="Make a meal planner for my family/);
  assert.match(all, /ravelChat\.ask\(el\.dataset\.ask\)/);
  const family = (await page(query({ kind: "life", people: "family" }))).value;
  assert.match(family, /data-item="meals"/);
  assert.doesNotMatch(family, /data-item="invoices"/);
  assert.match(family, /href="\/gallery\?kind=life&amp;people=solo"/);
});

Deno.test("visitors see nothing", async () => {
  assert.equal((await page(fakeCtx({ owner: false }))).value.trim(), "");
});

Deno.test("every screenshot an item names ships in img/ at 200 KB or less", () => {
  for (const item of ITEMS) {
    if (!item.img) continue;
    const size = Deno.statSync(new URL(`./img/${item.img}`, import.meta.url)).size;
    assert.ok(size <= 200 * 1024, `${item.img} is ${size} bytes`);
  }
});
