export type Kind = "work" | "life";
export type People = "solo" | "team" | "family" | "clients";

export type Item = {
  id: string;
  section: string;
  title: string;
  text: string;
  /** The sentence the button puts in a new chat. */
  ask: string;
  icon: string;
  /** Who it fits; an item for both lists both. */
  kind: Kind[];
  /** Who uses it with them; an empty list fits everyone. */
  people: People[];
  /** A file in `apps/gallery/img/`, without the folder. Items without one show a tinted icon. */
  img?: string;
};

export type Section = { id: string; title: string; text: string };

export type Filter = { kind?: string; people?: string };

export const KINDS: Kind[] = ["work", "life"];
export const PEOPLE: People[] = ["solo", "team", "family", "clients"];

/** The items that fit a person: `kind` is work, life or both (or left out), `people` is solo, team, family or clients (or left out). */
export function gallery(filter: Filter = {}): Item[] {
  const kind = KINDS.find((k) => k === filter.kind);
  const people = PEOPLE.find((p) => p === filter.people);
  return ITEMS.filter((item) =>
    (!kind || item.kind.includes(kind)) && (!people || !item.people.length || item.people.includes(people))
  );
}

import { ITEMS } from "./items.ts";
