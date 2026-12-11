import { ref } from "@ravel/slot.ts";
import { action, argText, js } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { group, row } from "@ravel/ui/list.ts";
import { icon } from "@ravel/ui/icons.ts";
import type { Ctx } from "@ravel/types.ts";
import { isZone } from "../../lib/time.ts";
import { currentZone, homeZone, setHomeZone } from "@app/settings/api.ts";
import { actionRow, note } from "./ui.ts";

/** "America/Denver" as "Denver", with the zone's current offset, e.g. "Denver (GMT-7)". */
export function zoneLabel(tz: string) {
  const city = tz.split("/").pop()!.replaceAll("_", " ");
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((part) => part.type === "timeZoneName")?.value ?? "";
  return `${city} (${offset})`;
}

/** Makes the zone the owner is in now their home zone, or the one picked from the list. */
export function home(ctx: Ctx) {
  const picked = argText(ctx, "zone") || currentZone();
  if (setHomeZone(picked)) ctx.signals.zoneChanged = true;
}

// Drawn inside the account page, so its buttons post here by name.
const ZONE = ref(import.meta, "./zone");

const allZones = () => (Intl as unknown as { supportedValuesOf(key: string): string[] }).supportedValuesOf("timeZone");

/** The Time zone block on the Account page: where the owner is now, their home zone, and a picker for home. */
export default (_ctx: Ctx) => {
  const current = currentZone();
  const home = homeZone();
  const away = current !== home;
  return html`
    <div data-signals="{zoneChanged: false, homePick: ''}" data-effect="$zoneChanged && location.reload()">
      ${group([
        row({ title: "Now", trail: zoneLabel(current) }),
        row({ title: "Home", trail: zoneLabel(home) }),
        away ? actionRow(`data-on:click="ravel.haptic('success'); ${action(ZONE, "home")}"`, `Use ${zoneLabel(current)} as home`) : "",
        row({ title: "Change home", trail: html`<span class="relative flex items-center">
          <select aria-label="Change home" class="max-w-[8rem] sm:max-w-[14rem] cursor-pointer appearance-none truncate border-0 bg-transparent pr-5 text-right outline-none ${k.mute} ${k.body}" data-bind:homePick data-on:change="$homePick && (ravel.haptic('select'), ${action(ZONE, "home", { zone: js("$homePick") })})">
            <option value="">Choose…</option>
            ${allZones().filter(isZone).map((zone) => html`<option value="${zone}">${zone.replaceAll("_", " ")}</option>`)}
          </select>
          <span class="pointer-events-none absolute right-0">${icon("chevron", "", 12)}</span></span>` }),
      ])}
      ${note("Now follows the device you open the site on. Home is for habits, backups and nightly work. Quiet hours and sunset follow where you are.")}
    </div>`;
};

export const actions = { home };
