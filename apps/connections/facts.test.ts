import assert from "node:assert/strict";
import { serversFrom } from "./facts.ts";

Deno.test("servers read as remote with a host, or local", () => {
  const out = serversFrom({ crm: { url: "https://mcp.example.com/mcp", secret: "crm" }, docs: { command: ["deno", "run"] } });
  assert.deepEqual(out, [
    { name: "crm", remote: true, host: "mcp.example.com", secret: "crm" },
    { name: "docs", remote: false, host: "", secret: undefined },
  ]);
  assert.deepEqual(serversFrom(undefined), []);
});
