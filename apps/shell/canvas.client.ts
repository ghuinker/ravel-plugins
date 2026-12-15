// Overscroll shows <html>'s background, and the space colours live on a display: contents wrapper below it, so the pane's canvas colour is copied up.
const paint = () => {
  const pane = document.querySelector("[data-page-pane]");
  const style = pane && getComputedStyle(pane);
  const colour = style && (style.getPropertyValue("--ui-canvas") || style.getPropertyValue("--ui-wash")).trim();
  if (colour) document.documentElement.style.background = colour;
};

if (!(window as any).__canvasPainted) {
  (window as any).__canvasPainted = true;
  addEventListener("ravel-navigate", () => requestAnimationFrame(paint));
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
}
paint();
