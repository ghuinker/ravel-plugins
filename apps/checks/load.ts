let current: object | undefined;
const memos = new WeakMap<object, Map<unknown, Map<string, unknown>>>();

/** Runs fn with `token` as the current load, so perLoad functions called inside it share their answers. */
export function inLoad<T>(token: object, fn: () => T): T {
  const before = current;
  current = token;
  try {
    return fn();
  } finally {
    current = before;
  }
}

/**
 * Wraps a function that reads the app's own tables so that, while one page's checks are worked out, each distinct set of arguments is read once.
 * Outside a load it calls fn every time, so a later push is always seen.
 */
export function perLoad<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  return (...args: A) => {
    if (!current) return fn(...args);
    let mine = memos.get(current);
    if (!mine) memos.set(current, mine = new Map());
    let answers = mine.get(fn);
    if (!answers) mine.set(fn, answers = new Map());
    const id = JSON.stringify(args);
    if (!answers.has(id)) answers.set(id, fn(...args));
    return answers.get(id) as R;
  };
}
