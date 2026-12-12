// The router leaves the layout in place, so the current page's link is marked here (aria-current) instead of in a re-render.
const under = (path: string, base: string) => path === base || (base !== "/" && path.startsWith(`${base}/`));
const list = (s?: string) => (s ?? "").split(" ").filter(Boolean);
const hit = (path: string, bases: string[]) => bases.some((base) => under(path, base));

function mark(path: string) {
  for (const el of document.querySelectorAll<HTMLElement>("[data-nav], [data-nav-group], [data-tab-node][data-nav-kids]")) {
    const own = el instanceof HTMLAnchorElement ? hit(path, [new URL(el.href).pathname, ...list(el.dataset.navAlso)]) : false;
    const kids = hit(path, list(el.dataset.navKids));
    const state = !(el instanceof HTMLAnchorElement) ? (hit(path, list(el.dataset.navWithin)) ? "page" : "") : own && !kids ? "page" : own || kids ? "true" : "";
    if (state) el.setAttribute("aria-current", state);
    else el.removeAttribute("aria-current");
  }
  for (const button of document.querySelectorAll<HTMLElement>("nav[data-tab-bar] [data-more]")) {
    const on = button.parentElement?.querySelector("[data-menu] [aria-current]");
    if (on) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  for (const row of document.querySelectorAll<HTMLElement>("[data-sub-row]")) row.hidden = !hit(path, list(row.dataset.subWithin));
  for (const d of document.querySelectorAll<HTMLDetailsElement>("[data-shell-side] details")) if (d.querySelector("[aria-current]")) d.open = true;
}

if (!(window as any).__navMarked) {
  (window as any).__navMarked = true;
  addEventListener("ravel-navigate", (event) => mark((event as CustomEvent<{ path: string }>).detail.path));
}
