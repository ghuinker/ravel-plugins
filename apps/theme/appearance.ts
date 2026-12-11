import { html } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { sectionLabel } from "@ravel/ui/list.ts";
import { initialValues, saveSetting as save, settingsPanel } from "@app/settings/api.ts";
import { currentTheme, themeLabel } from "./site-theme.ts";
import { themeDials } from "./theme-dials.ts";
import { settings } from "./settings.ts";

export default (ctx: Ctx) => html`
  <div data-signals="${JSON.stringify(initialValues(settings))}" class="flex flex-col gap-4">
    ${slot(ref(import.meta, "./space-theme"), {}, { skeleton: html`<div class="h-40"></div>` })}
    ${slot(ref(import.meta, "./picker"), {}, { skeleton: html`<div class="h-40"></div>` })}
    ${themeDials(currentTheme()).length ? html`<div>
      ${sectionLabel(`${themeLabel(currentTheme())} look`)}
      ${slot(ref(import.meta, "./dials"), {}, { skeleton: html`<div class="h-40"></div>` })}
    </div>` : ""}
    ${settingsPanel(ctx, settings, "Schedule")}
  </div>`;

export const actions = { save };
