// Hollowmere's hit-feel: a long, lazy camera shake (it rolls on through the
// next swing), a quick soul-meter glint, and the life bar's red and green
// flashes fading at nearly the same pace.
import type { FeelRates } from "@df/runtime/fx/feedback.ts";

export const HOLLOWMERE_FEEL: FeelRates = {
  shake: 0.9,
  pickup: 2.5,
  hurt: 1.6,
  heal: 1.8,
};
