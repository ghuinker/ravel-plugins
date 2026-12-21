// How other apps show up in Tasks. An app adds `tasks: "./tasks"` to the `plugs` in its `app.ts`: a file exporting
// `taskLinks`, a function that returns, for each task id it owns, the chip's label and where it opens, and/or `taskEvents`,
// the things on its calendar between two instants (the widget shows the next one). Every such file is found at start-up,
// so there is nothing to wire and Tasks never imports those apps. The worker keeps imported modules, so a new one shows up
// after ravel restarts.
import { plugModules } from "../../lib/plugs.ts";

export type TaskLink = { label: string; href: string };
export type TaskLinks = () => Map<string, TaskLink>;
export type TaskEvent = { title: string; start: number; end: number; allDay: boolean };
export type TaskEvents = (from: number, to: number) => TaskEvent[];

const plugged = (await plugModules<{ taskLinks?: TaskLinks; taskEvents?: TaskEvents }>("tasks")).filter(({ app }) => app !== "tasks");
const linkSources = plugged.flatMap(({ mod }) => mod.taskLinks ? [mod.taskLinks] : []);
const eventSources = plugged.flatMap(({ mod }) => mod.taskEvents ? [mod.taskEvents] : []);

/** Every app's labels for the tasks it owns, by task id. */
export const linkedLabels = (): Map<string, TaskLink> => new Map(linkSources.flatMap((source) => [...source()]));

/** Every app's events between two instants (ms), earliest first. */
export const eventsBetween = (from: number, to: number): TaskEvent[] =>
  eventSources.flatMap((source) => source(from, to)).sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
