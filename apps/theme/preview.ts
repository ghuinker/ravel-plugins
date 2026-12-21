import { runPreview } from "@ravel/theme.ts";

// `RAVEL_SITE=$PWD deno run -A spaces/main/apps/theme/preview.ts [theme] [kind=value ...]` writes theme-preview/; `--clear` deletes it.
if (import.meta.main) Deno.exit(runPreview(Deno.args));
