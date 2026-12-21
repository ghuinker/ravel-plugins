import assert from "node:assert/strict";
import { parseTask } from "./phrase.ts";

const WED = "2026-10-21";

Deno.test("parseTask reads ! as priority 2 besides the date and repeat", () => {
  assert.deepEqual(parseTask("Tomorrow: call mom !", WED), { body: "call mom", due: "2026-10-22", soft: false, repeat: "", priority: 2 });
  assert.deepEqual(parseTask("Water plants every Mon and Thu", WED), { body: "Water plants", due: "2026-10-22", soft: false, repeat: "weekdays:1,4", priority: null });
  assert.deepEqual(parseTask("buy groceries", WED), { body: "buy groceries", due: "", soft: false, repeat: "", priority: null });
});
