// Overscroll shows <html>'s background. The core's theme stylesheet paints it from --ui-canvas of the current space; this fills in only when the pane's canvas colour differs and is not transparent (a transparent canvas lets the backdrop show, and the stylesheet paints the page colour under it) (an app theme, or a core without that rule), and removes its own colour as soon as the stylesheet matches again.
const paint = () => {
  const html = document.documentElement;
  html.style.background = "";
  const pane = document.querySelector("[data-page-pane]");
  const style = pane && getComputedStyle(pane);
  const colour = style && (style.getPropertyValue("--ui-canvas") || style.getPropertyValue("--ui-wash")).trim();
  if (!colour) return;
  const probe = document.createElement("i");
  probe.style.cssText = "position:absolute;visibility:hidden;background:" + colour;
  document.body.append(probe);
  const want = getComputedStyle(probe).backgroundColor;
  probe.remove();
  if (want === "rgba(0, 0, 0, 0)") return;
  if (getComputedStyle(html).backgroundColor !== want) html.style.background = colour;
};

if (!(window as any).__canvasPainted) {
  (window as any).__canvasPainted = true;
  addEventListener("ravel-navigated", () => requestAnimationFrame(paint));
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-space"] });
}
paint();
