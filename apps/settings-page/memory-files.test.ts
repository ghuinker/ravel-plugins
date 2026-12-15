import { assertEquals } from "jsr:@std/assert";
import { isMemoryFile, memoryDir, parseMemory, validMemoryText } from "./memory-files.ts";

// Needs a temp dir; the test profile only grants read, so it is skipped there.
const canWrite = Deno.permissions.querySync({ name: "write" }).state === "granted";

const SAMPLE = "---\nname: dogs\ndescription: Has a dog\nmetadata:\n  type: user\n---\n\nLikes dogs.\n";

Deno.test("memory dir mirrors the site path under the member's claude folder", () => {
  assertEquals(memoryDir("/nonexistent/sites/abc/site/"), "/nonexistent/sites/abc/claude/projects/-nonexistent-sites-abc-site/memory");
});

Deno.test({ name: "memory dir finds the member folder that holds the project", ignore: !canWrite, fn: () => {
  const home = Deno.makeTempDirSync();
  const key = `${home.replace(/[^a-zA-Z0-9]/g, "-")}-site`;
  Deno.mkdirSync(`${home}/claude/alice`, { recursive: true });
  Deno.mkdirSync(`${home}/claude/bob/projects/${key}/memory`, { recursive: true });
  assertEquals(memoryDir(`${home}/site`), `${home}/claude/bob/projects/${key}/memory`);
  Deno.removeSync(home, { recursive: true });
} });

Deno.test("parses frontmatter", () => {
  const memory = parseMemory("dogs.md", SAMPLE);
  assertEquals([memory.name, memory.description, memory.type], ["dogs", "Has a dog", "user"]);
});

Deno.test("file names are checked", () => {
  assertEquals(isMemoryFile("dogs.md"), true);
  assertEquals(isMemoryFile("MEMORY.md"), false);
  assertEquals(isMemoryFile("../x.md"), false);
  assertEquals(validMemoryText("no frontmatter"), false);
});
