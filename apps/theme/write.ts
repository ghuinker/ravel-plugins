import { writeTheme } from "@ravel/theme.ts";

// After editing a theme's files: `RAVEL_SITE=$PWD deno run -A spaces/main/apps/theme/write.ts`.
if (import.meta.main) writeTheme();
