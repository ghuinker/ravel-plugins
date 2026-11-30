const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** "just now", "12 min ago", "3 h ago", "2 d ago". */
export function agoText(instant: number, now = Date.now()): string {
  const gap = Math.max(0, now - instant);
  if (gap < MINUTE_MS) return "just now";
  if (gap < HOUR_MS) return `${Math.round(gap / MINUTE_MS)} min ago`;
  if (gap < 24 * HOUR_MS) return `${Math.round(gap / HOUR_MS)} h ago`;
  return `${Math.round(gap / (24 * HOUR_MS))} d ago`;
}

/** "12 of 171 runs open" when the resort's status page was read, else an empty string. */
export const runsText = (resort: { runs_open: number | null; runs_total: number | null }) =>
  resort.runs_open === null || resort.runs_total === null ? "" : `${resort.runs_open} of ${resort.runs_total} runs open`;
