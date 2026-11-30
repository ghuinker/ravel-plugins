// The look of a snowy hero: layered ridges and falling snow behind the text. Snow gets heavier with the forecast.
import { html } from "@ravel/html.ts";

const FULL_STORM_IN = 12;
const BASE_SNOW = 0.15;

/** 0..1: how hard it snows on screen. A quiet day still gets a few flakes. */
export const intensityFor = (inches: number) => Math.round(Math.min(1, BASE_SNOW + inches / FULL_STORM_IN) * 100) / 100;

export const scenery = (inches: number) => html`<div class="sn-scenery" aria-hidden="true">
  <svg class="sn-ridges" viewBox="0 0 400 120" preserveAspectRatio="none">
    <path class="sn-ridge sn-r1" d="M0 80 L40 55 L70 70 L120 30 L160 62 L210 38 L260 66 L310 25 L350 55 L400 40 L400 120 L0 120Z"/>
    <path class="sn-ridge sn-r2" d="M0 95 L50 70 L90 88 L150 52 L200 85 L250 60 L300 90 L360 62 L400 80 L400 120 L0 120Z"/>
    <path class="sn-ridge sn-r3" d="M0 110 L60 92 L120 105 L190 84 L250 102 L320 88 L400 104 L400 120 L0 120Z"/>
  </svg>
  <canvas class="sn-flakes" data-intensity="${intensityFor(inches)}" data-init="snowFall.start(el)"></canvas>
</div>`;
