// An app that was renamed in the repo (renames.json at the repo root: `{ "todo": { "to": "tasks", "words": { "addTodo": "addTask" } } }`).
// `words` are the identifiers the app exported under their old names, rewritten in every other .ts file of the site that may import them.
import { exists } from "./fsutil.ts";

export type Rename = { to: string; words?: Record<string, string> };
export type Renames = Record<string, Rename>;

export function readRenames(clone: string): Renames {
  try {
    const found = JSON.parse(Deno.readTextFileSync(`${clone}/renames.json`));
    return Object.fromEntries(Object.entries(found).filter(([, one]) => typeof (one as Rename)?.to === "string")) as Renames;
  } catch {
    return {};
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rewrites module specifiers that name the old app folder: `@app/old/`, `/apps/old/` and `../old/`, inside import, export-from and import() strings only. */
export function specifierRewriter(from: string, to: string): (text: string) => string {
  const spec = /(\b(?:from|import)\s*\(?\s*)(["'`])([^"'`\n]*)\2/g;
  const path = new RegExp(`(@app/|/apps/|(?<=^|/)\\.\\./)${escape(from)}/`, "g");
  return (text) => text.replace(spec, (_all, lead, quote, target) => `${lead}${quote}${target.replace(path, `$1${to}/`)}${quote}`);
}

export function rewriteWords(text: string, words: Record<string, string>): string {
  return Object.entries(words).reduce((out, [from, to]) => out.replace(new RegExp(`\\b${escape(from)}\\b`, "g"), to), text);
}

const dirs = (path: string): string[] => {
  try {
    return [...Deno.readDirSync(path)].filter((entry) => entry.isDirectory).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
};

/** Every folder that holds apps, from the site root: `spaces/<id>/apps`, or `apps` for a flat site. */
export const appRoots = (root: string): string[] => [
  ...dirs(`${root}/spaces`).map((id) => `spaces/${id}/apps`).filter((dir) => exists(`${root}/${dir}`)),
  ...(exists(`${root}/apps`) ? ["apps"] : []),
];

function tsFiles(dir: string, found: string[] = []): string[] {
  for (const entry of Deno.readDirSync(dir)) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory) tsFiles(path, found);
    else if (entry.name.endsWith(".ts")) found.push(path);
  }
  return found;
}

/**
 * Moves the site's `apps/<from>` folder to `apps/<to>` and rewrites the specifiers that name it in every .ts file of the site's apps, lib/ and root app.ts.
 * Returns the root-relative paths that changed, or null when there is no such folder or the new name is taken.
 */
export function renameApp(root: string, from: string, rename: Rename): string[] | null {
  const holder = appRoots(root).find((dir) => exists(`${root}/${dir}/${from}`));
  if (!holder || exists(`${root}/${holder}/${rename.to}`)) return null;
  Deno.renameSync(`${root}/${holder}/${from}`, `${root}/${holder}/${rename.to}`);
  const touched = [`${holder}/${from}`, `${holder}/${rename.to}`];
  const rewrite = specifierRewriter(from, rename.to);
  const files = [...appRoots(root), ...(exists(`${root}/lib`) ? ["lib"] : [])].flatMap((dir) => tsFiles(`${root}/${dir}`));
  if (exists(`${root}/app.ts`)) files.push(`${root}/app.ts`);
  for (const file of files) {
    const before = Deno.readTextFileSync(file);
    let after = rewrite(before);
    if (rename.words && !file.startsWith(`${root}/${holder}/${rename.to}/`)) after = rewriteWords(after, rename.words);
    if (after === before) continue;
    Deno.writeTextFileSync(file, after);
    if (!file.startsWith(`${root}/${holder}/${rename.to}/`)) touched.push(file.slice(root.length + 1));
  }
  return touched;
}
