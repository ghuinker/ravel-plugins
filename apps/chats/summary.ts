import { every } from "@ravel/job.ts";
import type { JobCtx } from "@ravel/types.ts";
import { summarizeChats } from "@ravel/chats.ts";
import { queueSweep } from "@app/tags/api.ts";

export const schedule = every("1h");

export default (ctx: JobCtx) => summarizeChats(ctx, { onWritten: queueSweep });
