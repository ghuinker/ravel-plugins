export type Kind = "work" | "life" | "both";
export type About = { kind?: Kind; people: string[]; tools: string[]; wants: string };

export type Step = {
  id: string;
  title: string;
  hint: string;
  /** The sentence the step sends to a new chat. */
  ask?: string;
  link?: string;
  /** A second link beside the step's chat button. */
  more?: { label: string; href: string };
  invite?: boolean;
  /** Ticked by a button the member presses, since nothing on the site shows it. */
  manual?: boolean;
};

export type Facts = {
  /** Secret keys that hold a saved value. */
  connected: string[];
  /** Apps on the site beyond the base ones. */
  extraApps: number;
  /** People with a note in about/people/, the nearest count of members the site can see. */
  noted: number;
  /** The root app.ts lists a page in `access`. */
  shared: boolean;
};

export type Who = { name: string; team: boolean; owner: boolean };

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

const items = (text: string) =>
  text.split("\n").flatMap((line) => line.replace(/^\s*(?:[-*+]|\d+\.)\s*/, "").split(/,|;/)).map((item) => item.trim().replace(/[.:]+$/, "")).filter(Boolean);

/** What about.md says, read loosely: the headings are fixed, the text under them is the owner's words. */
export function parseAbout(markdown: string): About {
  const found = sections(markdown);
  const section = (start: string) => Object.entries(found).find(([key]) => key.startsWith(start))?.[1] ?? "";
  const purpose = section("what this site is for").toLowerCase();
  const words = purpose.match(/[a-z]+/g) ?? [];
  const hits = new Set(words.map((word) => KEYS[word]).filter(Boolean));
  const kind: Kind | undefined = hits.has("both") || (hits.has("work") && hits.has("life")) ? "both" : hits.has("work") ? "work" : hits.has("life") ? "life" : undefined;
  const who = (line: string) => line.split(/\s[-–—(:]|[(:]/)[0].trim();
  const people = items(section("people")).map(who).filter(Boolean);
  return { kind, people, tools: items(section("tools")), wants: section("what they want first").trim() };
}

const MAX = 6;

export function pickSteps(about: About, who: Who): Step[] {
  const steps: Step[] = [];
  const tool = about.tools[0];
  if (tool && about.kind !== "life") {
    steps.push({ id: "connect", title: `Connect ${tool}`, hint: "So Ravel can read it and build on it.", ask: `Connect ${tool} to this site. Follow contract/connect/ if it has a file for it.`, more: { label: "See all connections", href: "/connections" } });
  }
  const other = about.people.find((person) => person.toLowerCase() !== who.name.toLowerCase());
  if (who.team && who.owner) {
    steps.push({ id: "invite", title: other ? `Invite ${other}` : "Invite someone", hint: "Make a link they sign up with.", invite: true });
  }
  if (/dashboard|report|numbers|sales|growth/i.test(about.wants)) {
    steps.push({ id: "dashboard", title: "Build your first dashboard", hint: "The numbers you look at most.", ask: "Build my first dashboard from what you know about me." });
  }
  if (about.kind === "life" || about.kind === "both") {
    steps.push({ id: "track", title: "Track something every day", hint: "A habit, a workout, a spend. Pick one.", ask: "Help me pick one thing to track every day and build it." });
  }
  const everyone: Step[] = [
    { id: "phone", title: "Get the phone app", hint: "Ravel on your home screen, with notifications.", manual: true, ask: "How do I get Ravel on my phone?" },
    { id: "change", title: "Ask for a change from any page", hint: "The chat button is on every page.", manual: true, ask: "Show me how to ask for a change to the page I'm looking at." },
    { id: "share", title: "Share a page", hint: "Let someone see a page without signing in.", ask: "Show me how to share one of my pages with someone." },
    { id: "gallery", title: "See what Ravel can do", hint: "Examples you can ask for in one sentence.", link: "/gallery" },
  ];
  return [...steps.slice(0, MAX - everyone.length), ...everyone];
}

export function done(step: Step, facts: Facts, manual: Set<string>, about: About): boolean {
  if (manual.has(step.id)) return true;
  switch (step.id) {
    case "connect": {
      const tool = (about.tools[0] ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return !!tool && facts.connected.some((key) => key.toLowerCase().replace(/[^a-z0-9]/g, "").includes(tool));
    }
    case "dashboard":
    case "track":
      return facts.extraApps > 0;
    case "invite":
      return facts.noted > 1;
    case "share":
      return facts.shared;
    default:
      return false;
  }
}

/** The first chat a member gets: once, when setup is over and they have no note yet. */
export function shouldWelcome(input: { member: boolean; team: boolean; setupDone: boolean; hasNote: boolean; welcomed: boolean }): boolean {
  return input.member && input.team && input.setupDone && !input.hasNote && !input.welcomed;
}

export const WELCOME_MARK = "[Ravel welcome]";

export function welcomeMessage(name: string, id: string): string {
  return `${WELCOME_MARK} ${name} just opened this site for the first time. Welcome them by name in a line. Read about.md first and skip what it already tells you. Ask in two or three short exchanges, one question at a time, who they are and what they'll use the site for. Then write about/people/${id}.md with their name, role, what they'll use the site for and their tools, and point them at the Start here card on Home.`;
}
