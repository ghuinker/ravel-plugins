import type { About } from "./about.ts";
import type { Personal } from "./personal.ts";
export { parseAbout } from "./about.ts";
export type { About, Group, Kind } from "./about.ts";

export type Step = {
  id: string;
  title: string;
  hint: string;
  /** The tool a connect step is for. */
  tool?: string;
  /** The sentence the step sends to a new chat. */
  ask?: string;
  link?: string;
  /** A second link beside the step's chat button. */
  more?: { label: string; href: string };
  invite?: boolean;
  /** Ticked by a button the member presses, since nothing on the site shows it. */
  manual?: boolean;
  /** Written by Claude for this member (about/start/<id>.json); its id is p<round>-<id>. */
  personal?: boolean;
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
  /** Apps beyond the base ones whose name says they log something daily (habits, workouts, spending, a journal). */
  trackers: number;
  /** The platform files in contract/connect/, by file stem. */
  stems: string[];
};

export type Who = { name: string; email?: string; team: boolean; owner: boolean };

const MAX = 6;

const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

const GENERIC = /\b(paper|notebook|journal|notes?|phone|photos?|texts?|messages?|checks?|cash|fridge|weather|bank'?s?|spreadsheets?|email|sms|whatsapp|imessage|memory|head)\b/i;

const TRACKS = /habit|workout|streak|spend|budget|journal|routine|mood|sleep|every day|daily/i;

/** The tool to connect first: the first one the owner named that Ravel has a platform file for or that their first request names; notes, paper and phone apps have nothing to connect. */
export function connectTool(about: About, stems: string[]): string | undefined {
  const wants = norm(about.wants);
  return about.tools.find((name) => {
    const t = norm(name);
    if (t.length < 3 || GENERIC.test(name)) return false;
    return wants.includes(t) || stems.some((stem) => (norm(stem).length > 4 ? t.includes(norm(stem)) : t === norm(stem)) || norm(stem).includes(t));
  });
}

const same = (a: string, b: string) => {
  const x = a.toLowerCase(), y = b.toLowerCase();
  return !!x && !!y && (x === y || x.startsWith(y + " ") || y.startsWith(x + " "));
};

const GROUP_WORD = { team: "people", family: "family", clients: "clients" } as const;

export function galleryLink(about: About): string {
  const q = new URLSearchParams();
  if (about.kind === "work" || about.kind === "life") q.set("kind", about.kind);
  if (about.group) q.set("people", about.group);
  return `/gallery${q.size ? `?${q}` : ""}`;
}

/** Invite (a team site's owner) or Add <names> through people (a personal site with other people); none otherwise. */
function peopleStep(about: About, who: Who): Step | undefined {
  const selves = [who.name, about.name ?? "", who.email ?? "", who.email?.split("@")[0] ?? ""];
  const others = about.people.filter((person) => !selves.some((self) => same(person, self)));
  if (who.owner && who.team) {
    return { id: "invite", title: others[0] ? `Invite ${others[0]}` : "Invite someone", hint: "Make a link they sign up with.", invite: true };
  }
  if (who.owner && about.group && about.group !== "solo") {
    const title = others.length ? `Add ${others[0]}${others.length > 1 ? ` and ${others.length - 1} more` : ""}` : `Add your ${GROUP_WORD[about.group]}`;
    const list = others.length ? others.join(", ") : `my ${GROUP_WORD[about.group]}`;
    return { id: "people", title, hint: "They sign in with an email code and see the pages you pick.", manual: true, ask: `Add ${list} as people who can sign in to this site with their email. Ask me for their emails and which pages each should see. Follow contract/people.md.` };
  }
}

const PHONE: Step = { id: "phone", title: "Get the phone app", hint: "Ravel on your home screen, with notifications.", manual: true, ask: "How do I get Ravel on my phone?" };

/** The card's steps. With personal steps: those first, then Invite or Add people when the rules give one, then the phone app. Without: the rules over about.md. */
export function pickSteps(about: About, who: Who, stems: string[] = [], personal?: Personal): Step[] {
  if (personal) {
    const mine = personal.steps.map((step) => ({ ...step, id: `p${personal.round}-${step.id}`, personal: true }));
    const people = peopleStep(about, who);
    return [...mine, ...(people ? [people] : []), PHONE];
  }
  const steps: Step[] = [];
  const tool = connectTool(about, stems);
  if (tool) {
    steps.push({ id: "connect", tool, title: `Connect ${tool}`, hint: "So Ravel can read it and build on it.", ask: `Connect ${tool} to this site. Follow contract/connect/ if it has a file for it.`, more: { label: "See all connections", href: "/connections" } });
  }
  const people = peopleStep(about, who);
  if (people) steps.push(people);
  if (/dashboard|report|numbers|sales|growth/i.test(about.wants)) {
    steps.push({ id: "dashboard", title: "Build your first dashboard", hint: "The numbers you look at most.", ask: "Build my first dashboard from what you know about me." });
  }
  if ((about.kind === "life" || about.kind === "both") && TRACKS.test(about.wants)) {
    steps.push({ id: "track", title: "Track something every day", hint: "A habit, a workout, a spend. Pick one.", ask: "Help me pick one thing to track every day and build it." });
  }
  const everyone: Step[] = [
    PHONE,
    { id: "change", title: "Ask for a change from any page", hint: "The chat button is on every page.", manual: true, ask: "Show me how to ask for a change to the page I'm looking at." },
  ];
  if (about.group !== "solo" || about.shares) {
    everyone.push({ id: "share", title: "Share a page", hint: "Let someone see a page without signing in.", ask: "Show me how to share one of my pages with someone." });
  }
  everyone.push({ id: "gallery", title: "See what Ravel can do", hint: "Examples you can ask for in one sentence.", link: galleryLink(about) });
  return [...steps.slice(0, MAX - everyone.length), ...everyone];
}

export function done(step: Step, facts: Facts, manual: Set<string>, about: About): boolean {
  if (manual.has(step.id)) return true;
  switch (step.id) {
    case "connect": {
      const tool = norm(step.tool ?? about.tools[0] ?? "");
      return !!tool && facts.connected.some((key) => norm(key).includes(tool));
    }
    case "dashboard":
      return facts.extraApps > 0;
    case "track":
      return facts.trackers > 0;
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

/** What the "Show me three more" row sends: asks Claude to write round 2 of this member's steps file. */
export function refreshMessage(id: string): string {
  return `I've finished my next steps. Look at what I've built and used on this site and give me three more. Save them as round 2 in about/start/${id}.json, in the same format: {"round": 2, "steps": [{"id": "lower-case-words-with-hyphens", "title": "about six words", "hint": "one short sentence", "ask": "what I'd send you, in my voice"}]}, each doable in one chat. Then tell me in a line that they're on Home.`;
}

export const WELCOME_MARK = "[Ravel welcome]";

export function welcomeMessage(name: string, id: string): string {
  return `${WELCOME_MARK} ${name} just opened this site for the first time. Welcome them by name in a line. Read about.md first and skip what it already tells you. Ask in two or three short exchanges, one question at a time, who they are and what they'll use the site for. Then write about/people/${id}.md with their name, role, what they'll use the site for and their tools. Then write about/start/${id}.json with 3 or 4 next steps for them, drawn from their role and what is on the site, each doable in one chat and the first a small win: {"round": 1, "steps": [{"id": "lower-case-words-with-hyphens", "title": "about six words", "hint": "one short sentence", "ask": "what they would send you, in their voice"}]}. Point them at the Start here card on Home.`;
}
