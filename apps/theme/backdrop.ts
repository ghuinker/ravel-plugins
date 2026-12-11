import { html } from "@ravel/html.ts";

// Behind every page (`backdrop` in the root app.ts) and alone at /_backdrop for the iOS app. A theme's scenery script draws into .theme-backdrop.
export default () => html`<div class="theme-backdrop"></div>`;
