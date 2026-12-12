import { assertEquals } from "jsr:@std/assert";
import { initials } from "./account.ts";
import { byOrder } from "./api.ts";

Deno.test("initials come from the name, else the email", () => {
  assertEquals(initials("gabe", "g@x.com"), "GA");
  assertEquals(initials("", "jane.doe@x.com"), "JD");
  assertEquals(initials("", ""), "?");
});

Deno.test("sections and buttons sort by order", () => {
  assertEquals(byOrder([{ order: 30, id: "c" }, { order: 10, id: "a" }, { order: 20, id: "b" }]).map((item) => item.id), ["a", "b", "c"]);
});
