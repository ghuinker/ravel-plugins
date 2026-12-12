export type Kind = "work" | "life" | "both";
export type Group = "solo" | "team" | "family" | "clients";
export type About = { name?: string; kind?: Kind; group?: Group; people: string[]; tools: string[]; wants: string; shares: boolean };

const KEYS: Record<string, Kind> = { work: "work", business: "work", company: "work", team: "work", life: "life", personal: "life", home: "life", family: "life", both: "both" };

function sections(markdown: string): Record<string, string> {
  const out: Record<string, string> = {};
  let name = "";
  for (const line of markdown.split("\n")) {
    const heading = /^#{2,}\s+(.+?)\s*$/.exec(line);
    if (heading) out[name = heading[1].toLowerCase()] = "";
    else if (name) out[name] += line + "\n";
  }
  return out;
}

const BULLET = /^\s*(?:[-*+]|\d+\.)\s+/;

/** The bullet lines of a section, or every line when it has no bullets. */
function lines(text: string): string[] {
  const all = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const bullets = all.filter((line) => BULLET.test(line));
  return (bullets.length ? bullets : all).map((line) => line.replace(BULLET, ""));
}

const NOT_NAMES = new Set(["just", "her", "his", "their", "my", "our", "the", "a", "an", "about", "mostly", "only", "no", "nobody", "everyone", "some", "two", "three"]);
const NAME = /^[A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+)?$/u;

const OWNER = /\((?:the\s+|site\s+)?owner\b|\(me\)|\(you\)|\(that'?s me\)/i;

/** The owner's own name: the opening name in the Who section ("Maya. Runs a shop" or "Dana, call me Dana"). */
function ownerName(text: string): string | undefined {
  const first = (lines(text)[0] ?? "").split(/\s[-–—]\s|[(:,.]|\s(?:and|runs|is|here)\b/)[0].trim();
  return NAME.test(first) && !NOT_NAMES.has(first.split(" ")[0].toLowerCase()) ? first : undefined;
}

/** First names in a People section: the bullet's text up to a dash, bracket, colon, comma or full stop. */
function names(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n").filter((line) => BULLET.test(line))) {
    if (OWNER.test(line)) continue;
    const name = line.replace(BULLET, "").split(/\s[-–—]\s|[(:,.]/)[0].trim();
    if (NAME.test(name) && !NOT_NAMES.has(name.split(" ")[0].toLowerCase())) out.push(name);
  }
  return out;
}

const TEAM = /\b(study group|group|band|club|team|teammates?|cleaners?|co-?founders?|colleagues?|staff|employees?|crew|assistants?)\b/;
const FAMILY = /\b(kids?|children|partner|husband|wife|spouse|family|mum|mom|dad|son|daughter|parents?)\b/;
const CLIENTS = /\b(clients?|customers?)\b/;

/** Who uses the site with them, read from the People section the way setup's heard.json names it. */
function groupOf(text: string, others: number): Group | undefined {
  const lower = text.toLowerCase();
  if (!lower.trim()) return undefined;
  const first = (lines(text)[0] ?? "").toLowerCase();
  if (/^(just|only|mostly just)\b/.test(first)) return "solo";
  if (TEAM.test(lower)) return "team";
  if (FAMILY.test(lower)) return "family";
  if (CLIENTS.test(lower)) return "clients";
  return others > 1 ? "team" : "solo";
}

const SHARES = /\bshar(?:e|es|ed|ing)\b|\bpublic\b|\bvisitors?\b/;

const tool = (line: string) => line.replace(/\([^)]*(?:\)|$)/g, "").split(/\s[-–—:]\s/)[0].replace(/[.:]+$/, "").trim();

/** Tool names from a Tools section: brackets and notes after a dash dropped, "A and B" and "A, B" split. */
function tools(text: string): string[] {
  const out = lines(text).flatMap((line) => tool(line).split(/,|;|\band\b/)).map((name) => name.trim().replace(/[.:]+$/, ""));
  return [...new Set(out.filter((name) => name && name.length <= 40 && name.split(/\s+/).length <= 4))];
}

/** What about.md says, read loosely: the headings are fixed, the text under them is the owner's words. */
export function parseAbout(markdown: string): About {
  const found = sections(markdown);
  const section = (start: string) => Object.entries(found).find(([key]) => key.startsWith(start))?.[1] ?? "";
  const purpose = section("what this site is for").toLowerCase().replace(/\bnot\s+(?:for\s+)?[a-z]+/g, "");
  const words = purpose.match(/[a-z]+/g) ?? [];
  const hits = new Set(words.map((word) => KEYS[word]).filter(Boolean));
  const kind: Kind | undefined = hits.has("both") || (hits.has("work") && hits.has("life")) ? "both" : hits.has("work") ? "work" : hits.has("life") ? "life" : undefined;
  const peopleText = section("people");
  const people = names(peopleText);
  const wants = section("what they want first").trim();
  return { name: ownerName(section("who")), kind, group: groupOf(peopleText, people.length), people, tools: tools(section("tools")), wants, shares: SHARES.test(`${purpose} ${peopleText} ${wants}`.toLowerCase()) };
}
