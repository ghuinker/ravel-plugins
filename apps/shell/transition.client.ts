// Picks how a page change moves: sideways between tabs (toward the side the new tab sits on in the bar), in or out when
// going into or back out of a page. Ravel's router swaps the page in place, so the pane (`data-page-pane` in the layout) is
// animated here: `ravel-navigate` starts the exit and the core's `ravel-navigated` (the new page has landed) starts the entrance. A full page load keeps the fade in base.css.
const tabs: string[][] = [];

/** Every top-level node's paths (its own and its children's), in nav order; the bar's copies of one node (More, popover) share its index. */
function readTabs() {
  if (tabs.length) return tabs;
  const nodes = new Map<number, Set<string>>();
  for (const el of document.querySelectorAll<HTMLElement>("nav[data-tab-bar] [data-tab-node]")) {
    const i = Number(el.dataset.tabNode);
    const set = nodes.get(i) ?? new Set<string>();
    for (const p of (el.dataset.navWithin ?? "").split(" ").filter(Boolean)) set.add(p);
    nodes.set(i, set);
  }
  for (const [, set] of [...nodes].sort((a, b) => a[0] - b[0])) tabs.push([...set]);
  return tabs;
}

const under = (path: string, base: string) => path === base || (base !== "/" && path.startsWith(`${base}/`));
const tabOf = (path: string) => readTabs().findIndex((paths) => paths.some((base) => under(path, base)));
const depth = (path: string) => path.split("/").filter(Boolean).length;

/** The transition type for going from one path to another, or none when it's the same page. */
function typeFor(from: string, to: string): string | null {
  if (from === to) return null;
  const a = tabOf(from), b = tabOf(to);
  if (a >= 0 && b >= 0 && a !== b) return b > a ? "to-right" : "to-left";
  return depth(to) === depth(from) ? null : depth(to) > depth(from) ? "deeper" : "shallower";
}

// ---- The router's in-place swap -------------------------------------------------------------------------------------

const MOVES: Record<string, { out: Keyframe; from: Keyframe }> = {
  "to-right": { out: { opacity: 0, transform: "translateX(-32px)" }, from: { opacity: 0, transform: "translateX(32px)" } },
  "to-left": { out: { opacity: 0, transform: "translateX(32px)" }, from: { opacity: 0, transform: "translateX(-32px)" } },
  deeper: { out: { opacity: 0, transform: "scale(1.03)" }, from: { opacity: 0, transform: "scale(.97)" } },
  shallower: { out: { opacity: 0, transform: "scale(.97)" }, from: { opacity: 0, transform: "scale(1.03)" } },
};
const SHOWN: Keyframe = { opacity: 1, transform: "none" };
const OUT_MS = 180, IN_MS = 420;
const EASE_IN = "cubic-bezier(.4, 0, 1, 1)", EASE_OUT = "cubic-bezier(.16, .84, .3, 1)";

type Win = typeof globalThis & { __tTransition?: boolean };
if (!(globalThis as Win).__tTransition) {
  (globalThis as Win).__tTransition = true;
  const html = document.documentElement;
  let current = location.pathname;
  let leaving: { anim: Animation; move: (typeof MOVES)[string] } | null = null;
  const pane = () => document.querySelector<HTMLElement>("[data-page-pane]");

  const stop = () => {
    leaving?.anim.cancel();
    leaving = null;
  };

  // The old page leaves when a navigation starts. A newer click replaces the exit, starting from where the old one had got to.
  addEventListener("ravel-navigate", (event) => {
    const path = (event as CustomEvent<{ path: string }>).detail.path;
    const type = typeFor(current, path);
    current = path;
    const el = pane();
    if (!type) return;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return stop();
    const now = getComputedStyle(el);
    const start: Keyframe = leaving ? { opacity: now.opacity, transform: now.transform } : SHOWN;
    stop();
    const move = MOVES[type];
    leaving = { anim: el.animate([start, move.out], { duration: OUT_MS, easing: EASE_IN, fill: "forwards" }), move };
  });

  // The core fires this once the current load's page has landed: the new page enters. A load that fails or is replaced never fires it.
  addEventListener("ravel-navigated", () => {
    const el = pane();
    const out = leaving;
    stop();
    if (el && out) el.animate([out.move.from, SHOWN], { duration: IN_MS, easing: EASE_OUT });
  });

  // The attribute clears without the event when the load failed (the core then does a full page load): drop the exit.
  new MutationObserver(() => {
    if (!html.hasAttribute("data-ravel-navigating")) stop();
  }).observe(html, { attributes: true, attributeFilter: ["data-ravel-navigating"] });
}
