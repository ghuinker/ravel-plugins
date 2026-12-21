import { chatsList } from "@ravel/ui/chats.ts";
import * as tags from "@app/tags/api.ts";
import { appsAside, hero } from "./dashboard.ts";

const list = chatsList({ tags, hero, aside: appsAside });

export default list.view;
export const actions = list.actions;
