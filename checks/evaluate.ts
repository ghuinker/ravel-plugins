import { checkRange } from "./dates.ts";
import { loadApps, makeEnv, siteToday, type Options } from "./env.ts";
import { markFor } from "./status.ts";
import type { Mark } from "./types.ts";
import { ownerPieces, problemPieces } from "./words.ts";

/** One number over from..to: `forClaude` are calculation problems to fix, `forOwner` what the owner settles. */
export type Evaluation = { mark: Mark; forClaude: string[]; forOwner: string[] };

/** Every number's check, for jobs. Stopped numbers are left out. */
export async function evaluate(from: string, to: string, opts: Options = {}): Promise<Evaluation[]> {
  checkRange(from, to);
  const env = makeEnv(await loadApps(opts), opts.today ?? siteToday());
  return [...env.metrics.keys()].filter((key) => !env.stopped.has(key)).map((key) => {
    const mark = markFor(env, key, from, to);
    return { mark, forClaude: problemPieces(mark), forOwner: ownerPieces(mark) };
  });
}
