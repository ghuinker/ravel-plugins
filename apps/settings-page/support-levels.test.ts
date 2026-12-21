import { assertEquals } from "jsr:@std/assert";
import { LEVELS, levelOf } from "./support-levels.ts";

Deno.test("support levels parse 0, 1 and 2 only", () => {
  assertEquals(levelOf("0"), 0);
  assertEquals(levelOf("1"), 1);
  assertEquals(levelOf("2"), 2);
  for (const bad of ["", " ", "3", "-1", "1.5", "x"]) assertEquals(levelOf(bad), undefined);
});

Deno.test("each level has a row", () => {
  assertEquals(LEVELS.map((l) => l.level), [0, 1, 2]);
});
