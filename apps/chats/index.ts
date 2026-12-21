import { chatsList } from "@ravel/ui/chats.ts";
import * as tags from "@app/tags/api.ts";

const list = chatsList({ tags });

export default list.view;
export const actions = list.actions;
