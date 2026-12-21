import { chatTagItems } from "@ravel/chats.ts";
import type { Kind } from "@app/tags/api.ts";

export const tagKinds: Record<string, Kind> = { chat: { label: "Chat", plural: "Chats", icon: "chat-bubble-left", list: chatTagItems } };
