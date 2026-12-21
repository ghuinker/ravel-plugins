import { action, argText } from "@ravel/action.ts";
import { styles } from "@ravel/client.ts";
import { html } from "@ravel/html.ts";
import { ref } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { sectionLabel } from "@ravel/ui/list.ts";
import type { AccountSection } from "@app/shell/api.ts";
import { currentMode, savePick } from "./picks.ts";
import { settings } from "./settings.ts";
import { followSun } from "./schedule.ts";
import { writeTheme } from "./write.ts";

const SELF = ref(import.meta, "./account");
const CHOICES = [["light", "Light"], ["dark", "Dark"], ["auto", "Auto"]] as const;

export const currentChoice = (): string => settings.get("auto") || currentMode() === "sun" ? "auto" : currentMode();

export async function mode(ctx: Ctx) {
  const value = argText(ctx, "value");
  if (value === "auto") {
    settings.set("auto", true);
    await followSun({ force: true });
    return;
  }
  if (!savePick("mode", value)) return;
  settings.set("auto", false);
  await writeTheme();
}

export const actions = { mode };

export const sections: AccountSection[] = [{
  id: "appearance",
  order: 20,
  render: () => html`${styles(import.meta.resolve("./account.css"))}<div data-signals="{appearance: '${currentChoice()}'}">${sectionLabel("Appearance")}
    <div class="ac-seg" role="radiogroup" aria-label="Appearance">${CHOICES.map(([value, label]) => html`<button type="button" role="radio" data-attr:aria-checked="$appearance === '${value}'" data-class="{'is-on': $appearance === '${value}'}" data-on:click="ravel.haptic('select'); $appearance = '${value}'; ${action(SELF, "mode", { value })}">${label}</button>`)}</div>
  </div>`,
}];
