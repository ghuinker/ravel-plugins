import type { LayoutCtx } from "@ravel/types.ts";

type Node = LayoutCtx["nav"][number];

/** An app added after the root nav was written lands after its last group (More); it goes before that group instead, so More stays the last tab. */
export function ordered(nav: Node[]): Node[] {
  let last = -1;
  nav.forEach((n, i) => {
    if (!n.path && n.children?.length) last = i;
  });
  if (last < 0) return nav;
  const tail = nav.slice(last + 1).filter((n) => !!n.path || !n.children?.length);
  return tail.length ? [...nav.slice(0, last), ...tail, nav[last], ...nav.slice(last + 1).filter((n) => !tail.includes(n))] : nav;
}
