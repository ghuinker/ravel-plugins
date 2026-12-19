// Auto appearance: the "sun" mode makes the page follow the device's sunrise and sunset (core's sun.js), so nothing runs on a schedule.
import { settings } from "./settings.ts";
import { currentMode, setPick } from "./picks.ts";
import { writeTheme } from "./write.ts";

// Writes the "sun" pick once when Auto is on; the root app.ts also calls it when the app reports the device's time zone.
export async function followSun(opts: { force?: boolean } = {}) {
  if (!settings.get("auto")) return { changed: false };
  if (!opts.force && currentMode() === "sun") return { changed: false };
  setPick("mode", "sun");
  await writeTheme();
  return { changed: true };
}
