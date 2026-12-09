// A person's page: the painter that draws face, hair, clothes and shoes on one
// 128 px canvas (shading painted in), in order over one PersonPen (paint-pen.ts;
// the head, torso and lower half are paint-face/-torso/-lower.ts), and each named
// villager's page, registered for the bake.
import type { Rng } from "@df/core/math/random.ts";
import { canvasTex } from "@df/render/texture/canvas.ts";
import { defineSprite } from "@df/render/texture/textures.ts";
import { VILLAGERS } from "../../content/villagers.ts";
import { TEX } from "./atlas.ts";
import { PersonPen, shadePerson } from "./paint-pen.ts";
import {
  headBase,
  headFace,
  headMouth,
  headEars,
  hairPaint,
  hairShell,
  hat,
} from "./paint-face.ts";
import { collar, torso, torsoPaint } from "./paint-torso.ts";
import {
  hipsBase,
  hips,
  arms,
  forearm,
  hands,
  armsKind,
  legs,
  bagPatch,
} from "./paint-lower.ts";
import type { PersonLook } from "./looks.ts";
import { deriveLook } from "./looks.ts";

// paint a person's texture: laid out in 64 units, drawn at 2x so faces and seams get real pixels.
// Bold, readable shapes (big eyes, striped ties, clear buttons) rather than fine noise.
export function paint(look: PersonLook, rand: Rng) {
  return canvasTex(TEX, TEX, (g) => paintPerson(g, look, rand));
}

function paintPerson(g: CanvasRenderingContext2D, look: PersonLook, rand: Rng) {
  const pen = new PersonPen(g, look, rand);
  ({
    X: pen.faceX,
    sk: pen.skin,
    skD: pen.skD,
    brow: pen.brow,
    lid: pen.lid,
  } = headBase(pen));
  headFace(pen);
  headMouth(pen);
  headEars(pen);
  hairPaint(pen);
  hairShell(pen);
  hat(pen);
  collar(pen);
  ({
    tx: pen.midX,
    ty: pen.topY,
    T: pen.topCol,
    button: pen.button,
  } = torso(pen));
  torsoPaint(pen);
  ({ hy: pen.hipsY } = hipsBase());
  hips(pen);
  ({ fx0: pen.foreX, fy: pen.foreY } = arms(pen));
  forearm(pen);
  hands(pen);
  armsKind(pen);
  legs(pen);
  bagPatch(pen);
  shadePerson(pen);
}

/** the sprite page a named person's look is baked to */
export const personPage = (name: string) => `person-${name}`;

// pages registered for the bake: the site's own look pipeline run from
// the table, so the file carries exactly the pixels the site would paint
for (const site of VILLAGERS) {
  defineSprite(
    personPage(site.name),
    TEX,
    TEX,
    (g) => {
      const derived = deriveLook(site.seed, site.o);
      paintPerson(g, derived.look, derived.r);
    },
    true
  );
}
