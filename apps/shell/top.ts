import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { topButtons } from "./api.ts";

/** The buttons other apps plug into the top-right group, in order. */
export default async (ctx: Ctx) => html`<span style="display:contents">${await Promise.all((await topButtons()).map((button) => button.render(ctx)))}</span>`;
