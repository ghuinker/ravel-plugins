type Page = typeof globalThis & { __highland?: boolean; __themeRefresh?: () => void; __themeDials?: Record<string, number> };
type Cow = { left: string; bottom: string; scale: number; fur: number; flip?: boolean; delay: number };

const page = globalThis as Page;

function start() {

  const MOUNTAINS = `<svg viewBox="0 0 400 200" preserveAspectRatio="none" width="100%" height="100%">
    <path class="far" d="M-10 200 L40 90 L70 120 L120 30 L175 125 L210 85 L270 15 L330 120 L360 90 L410 200Z"/>
    <path class="snow" d="M120 30 L98 70 L112 64 L122 78 L134 62 L148 72Z M270 15 L242 62 L258 54 L270 70 L284 52 L300 64Z M40 90 L26 116 L40 108 L52 118Z"/>
    <path class="near" d="M-10 200 L60 130 L100 160 L150 100 L200 170 L250 120 L310 175 L350 135 L410 200Z"/>
    <path class="snow" d="M150 100 L134 126 L148 120 L158 130Z M250 120 L236 142 L250 136 L260 146Z" opacity=".9"/></svg>`;

  const COW = `<svg viewBox="0 0 80 60">
    <g class="tail"><path class="tail-line" d="M6 22 Q-2 30 4 44" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse class="shade" cx="4" cy="45" rx="4" ry="5"/></g>
    <rect class="shade" x="18" y="44" width="5" height="11"/><rect class="shade" x="42" y="44" width="5" height="11"/>
    <path class="fur" d="M6 28 Q8 14 30 14 Q52 14 54 30 L54 46 Q40 54 28 46 Q14 54 6 44 Z"/>
    <path class="fur" d="M12 44 l2 8 l3 -7 l3 8 l3 -8 l3 8 l3 -7 l3 7 l3 -8 l3 8 l3 -7 l3 7 l2 -6 Z"/>
    <g class="head">
      <path class="fur" d="M50 18 Q70 16 72 34 Q70 50 56 48 Q46 40 50 18Z"/>
      <path d="M50 14 Q62 4 74 14" stroke="#f3e9d0" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M72 8 Q78 2 76 -4 M58 8 Q54 0 58 -6" stroke="#f3e9d0" stroke-width="3" fill="none" stroke-linecap="round"/>
      <ellipse cx="68" cy="40" rx="6" ry="5" fill="#e8b9a0"/>
      <circle cx="62" cy="28" r="2" fill="#2a1a10"/>
    </g></svg>`;

  const GONDOLA = `<div class="swing"><svg viewBox="0 0 70 78">
    <path class="cable-arm" d="M35 0 V12" stroke-width="2.5"/>
    <rect class="hanger" x="30" y="10" width="10" height="6" rx="2"/>
    <g class="ski-cow" style="--fur: var(--hl-cow-1)">
      <path class="fur" d="M12 38 Q12 28 24 28 Q48 28 54 36 L54 50 L12 50Z"/>
      <path class="fur" d="M14 48 l3 7 l3 -6 l3 7 l3 -6 l3 7 l3 -6 l3 7 l3 -6 l3 7 l3 -6 l2 -5Z"/>
      <path style="fill:var(--hl-cow-3)" d="M46 20 Q60 20 62 34 Q60 46 50 44 Q42 38 46 20Z"/>
      <path d="M46 20 Q54 12 62 20" stroke="#f3e9d0" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M60 14 Q66 10 64 4 M48 14 Q44 8 48 3" stroke="#f3e9d0" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <ellipse cx="60" cy="38" rx="4.5" ry="3.8" fill="#e8b9a0"/><circle cx="54" cy="27" r="1.7" fill="#2a1a10"/>
      <rect class="shade" x="24" y="50" width="4" height="9"/><rect class="shade" x="40" y="50" width="4" height="9"/>
      <path d="M12 62 H58 Q64 62 66 58" stroke="#2b6cb0" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    </g>
    <path class="window" d="M8 14 H62 Q66 14 66 18 V54 Q66 58 62 58 H8 Q4 58 4 54 V18 Q4 14 8 14Z"/>
    <path class="cabin" d="M8 14 H62 Q66 14 66 18 V54 Q66 58 62 58 H8 Q4 58 4 54 V18 Q4 14 8 14Z M4 20 H66 M4 52 H66" stroke-width="3" fill="none"/>
  </svg></div>`;

  const HERD: Cow[] = [
    { left: "8%", bottom: "26%", scale: .8, fur: 1, delay: 0 },
    { left: "72%", bottom: "6%", scale: 1, fur: 4, flip: true, delay: -7 },
    { left: "30%", bottom: "9%", scale: 1.2, fur: 3, delay: -5 },
    { left: "58%", bottom: "30%", scale: .6, fur: 2, delay: -3 },
    { left: "44%", bottom: "20%", scale: .7, fur: 1, delay: -2 },
    { left: "88%", bottom: "24%", scale: .65, fur: 3, flip: true, delay: -6 },
  ];

  const make = (className: string, html?: string) => Object.assign(document.createElement("div"), { className, innerHTML: html ?? "" });
  const cowCount = () => Math.max(0, Math.min(HERD.length, Number(page.__themeDials?.cows ?? 4)));

  function placeScenery(backdrop: Element) {
    backdrop.prepend(make("hl-hills"));
    backdrop.prepend(make("hl-mountains", MOUNTAINS));
    backdrop.prepend(make("hl-sky"));
    const lift = make("hl-lift");
    [0, -13, -26].forEach((delay, index) => {
      const cabin = make("hl-gondola", GONDOLA);
      cabin.style.animationDelay = `${delay}s`;
      if (index === 1) cabin.querySelector<SVGElement>(".ski-cow")!.style.animationDelay = "-.8s";
      lift.appendChild(cabin);
    });
    backdrop.appendChild(lift);
  }

  function place() {
    const backdrop = document.querySelector(".theme-backdrop");
    if (!backdrop) return;
    if (!backdrop.querySelector(".hl-sky")) placeScenery(backdrop);
    const herd = [...backdrop.querySelectorAll<HTMLElement>(".hl-cow")];
    const want = cowCount();
    if (herd.length === want && herd.every((cow, i) => cow.dataset.slot === String(i))) return;
    herd.forEach((cow) => cow.remove());
    HERD.slice(0, want).forEach((cow, index) => {
      const el = make("hl-cow", COW.replace('<g class="head">', `<g class="head" style="animation-delay:${cow.delay}s">`));
      el.dataset.slot = String(index);
      el.style.cssText = `left:${cow.left};bottom:${cow.bottom};scale:${cow.flip ? -cow.scale : cow.scale} ${cow.scale};animation-delay:${cow.delay}s;--fur:var(--hl-cow-${cow.fur})`;
      backdrop.appendChild(el);
    });
  }
  page.__themeRefresh = place;

  const HOP_MS = 700;
  const SKIP_TARGETS = "a, button, input, textarea, select, label, summary, [role=button], [data-on\\:click]";

  function hopCow(cow: Element) {
    globalThis.ravel?.haptic?.("tap");
    cow.querySelector("svg")!.animate(
      [{ translate: "0 0" }, { translate: "0 -28px", offset: .4 }, { translate: "0 0", offset: .7 }, { translate: "0 -8px", offset: .85 }, { translate: "0 0" }],
      { duration: HOP_MS, easing: "ease-out" });
    const moo = Object.assign(document.createElement("span"), { className: "hl-moo", textContent: "moo" });
    const box = cow.getBoundingClientRect();
    moo.style.left = `${box.left + box.width * .6}px`;
    moo.style.top = `${box.top - 6}px`;
    document.querySelector(".theme-backdrop")?.appendChild(moo);
    moo.addEventListener("animationend", () => moo.remove());
  }

  addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest?.(SKIP_TARGETS)) return;
    const hit = [...document.querySelectorAll(".hl-cow")].reverse().find((cow) => {
      const box = cow.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    });
    if (hit) hopCow(hit);
  });

  if (document.readyState === "loading") addEventListener("DOMContentLoaded", place);
  else place();
  new MutationObserver(place).observe(document.documentElement, { childList: true, subtree: true });
}

if (page.__highland) page.__themeRefresh?.();
else {
  page.__highland = true;
  start();
}
