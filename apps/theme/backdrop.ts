import { html } from "@ravel/html.ts";
import { writeTheme } from "./write.ts";

// Behind every page (`backdrop` in the root app.ts) and alone at /_backdrop for the iOS app. A theme's scenery script draws into .theme-backdrop.
// Rendering also brings theme/ up to date: editing a theme's var files or extra.css re-renders the pages, and writeTheme only touches files that changed, so the new colours reach open tabs without a worker restart.
export default () => {
  if (Deno.env.get("RAVEL_SITE")) {
    try {
      writeTheme();
    } catch (error) {
      console.error("theme/ not written:", error);
    }
  }
  return html`<div class="theme-backdrop"></div>`;
};
