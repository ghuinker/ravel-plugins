// The router leaves the layout in place, so the current page's link is marked here (aria-current) instead of in a re-render.
const under = (path: string, base: string) => path === base || (base !== "/" && path.startsWith(`${base}/`));

function mark(path: string) {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-nav]")) {
    const bases = [new URL(link.href).pathname, ...(link.dataset.navAlso ?? "").split(" ").filter(Boolean)];
    if (bases.some((base) => under(path, base))) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const button of document.querySelectorAll<HTMLElement>("nav[data-tab-bar] [data-more]")) {
    const on = button.parentElement?.querySelector("[data-menu] [aria-current]");
    if (on) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
}

if (!(window as any).__navMarked) {
  (window as any).__navMarked = true;
  addEventListener("ravel-navigate", (event) => mark((event as CustomEvent<{ path: string }>).detail.path));
}
