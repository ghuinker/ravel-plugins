import assert from "node:assert/strict";
import { connectAsk, groupOf, grouped, lastUsed, nameOf, needsOwner, platforms, reconnectAsk, statusOf, toolsFromAbout } from "./catalog.ts";

const secret = (key: string, status = "saved", uses: { at: string; command: string; outcome: string }[] = []) => ({ key, title: key, fields: [], hosts: [], status: status as "saved", uses });

Deno.test("secrets fall into services, saved logins and email, and a browser's sign-in form and code stay out", () => {
  const out = grouped([secret("shopify"), secret("browser-hubspot"), secret("browser-hubspot-login"), secret("browser-hubspot-code"), secret("mail"), secret("strava")]);
  assert.deepEqual(out.services.map((s) => s.key), ["shopify", "strava"]);
  assert.deepEqual(out.logins.map((s) => s.key), ["browser-hubspot"]);
  assert.deepEqual(out.email.map((s) => s.key), ["mail"]);
  assert.equal(groupOf("browser-x-login"), null);
});

Deno.test("names read the way an owner would say them", () => {
  assert.equal(nameOf({ key: "mail", title: "Mail" }), "Email sending");
  assert.equal(nameOf({ key: "browser-meta-ads", title: "" }), "Meta Ads sign-in");
  assert.equal(nameOf({ key: "browser-hubspot", title: "" }), "HubSpot sign-in");
  assert.equal(nameOf({ key: "shopify", title: "Shopify Admin token" }), "Shopify Admin token");
});

Deno.test("status says what the owner has to do", () => {
  assert.equal(statusOf(secret("a", "saved")).label, "Ready");
  assert.equal(statusOf(secret("a", "waiting")).label, "Waiting for you");
  assert.equal(statusOf(secret("a", "needs re-entering")).label, "Needs a new key");
  assert.equal(statusOf(secret("a", "saved", [{ at: "2026-12-01T00:00:00Z", command: "GET x", outcome: "401 Unauthorized" }])).tone, "bad");
  assert.equal(statusOf(secret("a", "saved", [{ at: "2026-12-01T00:00:00Z", command: "GET x", outcome: "200" }])).tone, "good");
  assert.equal(statusOf(secret("a", "saved", [{ at: "2026-12-01T00:00:00Z", command: "git pull", outcome: "exit status 1" }])).tone, "bad");
  assert.equal(statusOf(secret("a", "saved", [{ at: "2026-12-01T00:00:00Z", command: "curl", outcome: "exit 0" }])).tone, "good");
  assert.ok(needsOwner(secret("a", "waiting")));
  assert.ok(!needsOwner(secret("a", "saved")));
  assert.ok(!needsOwner(secret("a", "not connected")));
});

Deno.test("last used reads as a day", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  assert.equal(lastUsed(secret("a"), now), "");
  assert.equal(lastUsed(secret("a", "saved", [{ at: "2026-12-12T08:00:00Z", command: "", outcome: "200" }]), now), "today");
  assert.equal(lastUsed(secret("a", "saved", [{ at: "2026-12-11T08:00:00Z", command: "", outcome: "200" }]), now), "yesterday");
  assert.equal(lastUsed(secret("a", "saved", [{ at: "2026-12-01T08:00:00Z", command: "", outcome: "200" }]), now), "2026-12-01");
});

Deno.test("about.md's tools come first among the platforms, and connected ones are marked", () => {
  const about = "# About\n\n## Who\nDana\n\n## Tools they use\n- Shopify\n- Klaviyo, Slack\n\n## Next\n- Stripe\n";
  assert.deepEqual(toolsFromAbout(about), ["Shopify", "Klaviyo", "Slack"]);
  const list = platforms(["stripe", "slack", "shopify", "shopify-storefront", "klaviyo", "hubspot"], toolsFromAbout(about), ["shopify-admin"]);
  assert.deepEqual(list.slice(0, 4).map((p) => p.stem), ["klaviyo", "shopify", "shopify-storefront", "slack"]);
  assert.ok(list.every((p, i) => (i < 4) === p.yours));
  assert.deepEqual(list.filter((p) => p.connected).map((p) => p.stem), ["shopify", "shopify-storefront"]);
  assert.equal(list.find((p) => p.stem === "stripe")!.label, "Stripe");
});

Deno.test("no about.md still lists every platform", () => {
  assert.equal(platforms(["google", "notion"], toolsFromAbout(""), []).length, 2);
});

Deno.test("chat asks name the service", () => {
  assert.equal(reconnectAsk("Shopify"), "Reconnect Shopify: ask me for a fresh key.");
  assert.equal(connectAsk("Google (Sheets, Drive, Calendar, Gmail)"), "Connect my Google");
});
