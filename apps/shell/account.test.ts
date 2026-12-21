import { assertEquals } from "jsr:@std/assert";
import { byOrder } from "./api.ts";

Deno.test("sections and buttons sort by order", () => {
  assertEquals(byOrder([{ order: 30, id: "c" }, { order: 10, id: "a" }, { order: 20, id: "b" }]).map((item) => item.id), ["a", "b", "c"]);
});
