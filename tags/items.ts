import { plugModules } from "@ravel/plugs.ts";

export type Item = { kind: string; id: string; title: string; text: string; done: boolean; open?: boolean; href: string; at: number };

export type Kind = { label: string; plural: string; icon: string; list: () => Item[] };

export const KINDS: Record<string, Kind> = {};

let cache: { at: number; byKey: Map<string, Item> } | null = null;
const CACHE_MS = 1000;

export function addKind(name: string, kind: Kind) {
  const had = KINDS[name];
  KINDS[name] = had ? { ...had, list: () => [...had.list(), ...kind.list()] } : kind;
  cache = null;
}

for (const { mod } of await plugModules<{ tagKinds?: Record<string, Kind> }>("tags")) {
  for (const [name, kind] of Object.entries(mod.tagKinds ?? {})) addKind(name, kind);
}

export const isKind = (kind: string) => Object.hasOwn(KINDS, kind);

export const keyOf = (item: { kind: string; id: string }) => `${item.kind}:${item.id}`;

export const forgetItems = () => void (cache = null);

export function allItems(): Map<string, Item> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.byKey;
  const byKey = new Map<string, Item>();
  for (const [name, kind] of Object.entries(KINDS)) {
    try {
      for (const item of kind.list()) byKey.set(keyOf(item), item);
    } catch (error) {
      console.error(`tags: ${name} not listed:`, error);
    }
  }
  cache = { at: Date.now(), byKey };
  return byKey;
}
