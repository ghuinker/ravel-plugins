import type { Item, Kind } from "@app/tags/api.ts";
import { listTasks } from "./db.ts";

const TEXT_PREVIEW = 400;

const items = (): Item[] =>
  listTasks().map((task) => ({ kind: "task", id: task.id, title: task.body, text: task.notes.slice(0, TEXT_PREVIEW), done: Boolean(task.done), href: "/tasks", at: task.updated_at }));

export const tagKinds: Record<string, Kind> = { task: { label: "Task", plural: "Tasks", icon: "check-circle", list: items } };
