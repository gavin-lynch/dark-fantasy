// The field's places, on the engine's one volume source: named grounds whose
// card shows on the enter edge and fades with the eased weight, and the spots
// you can act on, found by reach (Hon-Meo's door and examination prompts, in
// miniature). The overlay is plain DOM: the blank game has no HUD.
import type { Volume } from "@df/core/volumes/volumes.ts";
import { VolumeField, nearest } from "@df/core/volumes/volumes.ts";
import type { HudAreaCard } from "@df/runtime/ui/hud-types.ts";
import { tickNotice } from "@df/runtime/ui/notices.ts";

export interface Place extends Volume {
  name: string;
  /** a spot the camera glances at on the way in */
  glance?: { x: number; y: number; z: number };
}
interface ActSpot {
  x: number;
  z: number;
  prompt: string;
  reply: string;
}

export const PLACES: Place[] = [
  {
    name: "THE DAIS",
    x0: 4,
    x1: 8,
    z0: 2,
    z1: 6,
    y0: 0.2,
    glance: { x: 0, y: 1.2, z: 0 },
  },
  { name: "THE HUT YARD", round: { x: 0, z: 0, r: 5 } },
];
export const SPOTS: ActSpot[] = [
  { x: 0, z: 1.6, prompt: "KNOCK", reply: "No one's home." },
  { x: 6, z: 4, prompt: "LOOK", reply: "A good spot to stand." },
];
const REACH = 1.2;

function label(css: string) {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:50%;transform:translateX(-50%);font:bold 16px monospace;color:#f2ead8;text-shadow:1px 1px 0 #000;pointer-events:none;${css}`;
  document.body.append(el);
  return el;
}

export function createPlaces() {
  const field = new VolumeField(PLACES, null, 4);
  const card = label("top:8%;letter-spacing:2px");
  const prompt = label("bottom:10%");
  let shown: Place | null | undefined = null,
    shownCard: HudAreaCard | null | undefined = null,
    reply: HudAreaCard | null | undefined = null;

  return {
    update(dt: number, pos: { x: number; y: number; z: number }, use: boolean) {
      const { entered, best, bestW } = field.update(pos, dt);
      if (entered.length > 0) {
        shown = entered.at(-1);
        shownCard = shown ? { text: shown.name, t: 2.5 } : null;
      }
      shownCard = tickNotice(shownCard, dt);
      card.textContent = shownCard ? shownCard.text : "";
      card.style.opacity = String(shown === best ? bestW : 0);

      const spot = nearest(pos, SPOTS, REACH, (s) => s);
      if (spot && use) {
        reply = { text: spot.reply, t: 2 };
      }
      reply = tickNotice(reply, dt);
      if (reply) {
        prompt.textContent = reply.text;
      } else {
        prompt.textContent = spot ? `${spot.prompt} [F]` : "";
      }
      return entered;
    },
  };
}
