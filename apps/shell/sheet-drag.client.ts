let sheet: HTMLElement | null = null;
let startY = 0;
let startTime = 0;
let dy = 0;

const settle = (el: HTMLElement, y: string) => {
  el.style.transition = "translate 200ms ease";
  el.style.translate = y;
};

document.addEventListener("touchstart", (e) => {
  const el = (e.target as Element).closest?.<HTMLElement>("[data-ui=menu] [role=menu].fixed");
  sheet = el && el.scrollTop <= 0 && e.touches.length === 1 ? el : null;
  if (!sheet) return;
  startY = e.touches[0].clientY;
  startTime = e.timeStamp;
  dy = 0;
  sheet.style.transition = "none";
}, { passive: true });

document.addEventListener("touchmove", (e) => {
  if (!sheet) return;
  dy = e.touches[0].clientY - startY;
  if (dy < 0 && !sheet.style.translate) return void (sheet = null);
  if (e.cancelable) e.preventDefault();
  sheet.style.translate = `0 ${Math.max(0, dy)}px`;
}, { passive: false });

const end = (e: TouchEvent) => {
  const el = sheet;
  sheet = null;
  if (!el) return;
  const flick = dy > 30 && dy / (e.timeStamp - startTime) > 0.5;
  if (e.type === "touchend" && (dy > Math.min(120, el.offsetHeight / 3) || flick)) {
    settle(el, "0 100%");
    setTimeout(() => {
      (el.previousElementSibling as HTMLElement | null)?.click();      el.style.translate = el.style.transition = "";
    }, 200);
  } else settle(el, "");
};
document.addEventListener("touchend", end);
document.addEventListener("touchcancel", end);
