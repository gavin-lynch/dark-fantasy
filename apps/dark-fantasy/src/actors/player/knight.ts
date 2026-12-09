// The knight: about 1.8 m in dark steel plate with gold trim, a faceted helm with a
// pointed visor ridge, an eye slit his eyes glow through, a gold crest and a red
// horsehair plume; layered pauldrons, gauntlets, tassets, knee cops, pointed
// sabatons, a cream scarf, a teal cloak with a gold border and a longsword at his
// hip. Built the way PS1 lead characters were: one low-poly mesh of shaped
// polygons, every vertex tied to one bone (no blending), skinned on the CPU by the
// runtime's rig machinery, textured from two hand-painted 256x256 pages.
//
// This is CONTENT: the kit supplies the skeleton contract (bone names, the 2x3
// expression grid, the L/R symmetry) and the animation; this file and its
// knight-atlas, -kit, -model and -paint siblings decide what the hero LOOKS like.
// Pass KNIGHT to the runtime's makeHero and the rig assembles any such HeroShape
// definition.
import type { HeroCloth, HeroShape, HeroTail } from "@df/runtime/hero/rig.ts";
import { BIPED_BONES } from "@df/runtime/hero/rig.ts";
import { PAGE_A, PAGE_B, TEX_SIZE } from "./knight-atlas.ts";
import { KNIGHT_CLIPS } from "./knight-clips.ts";
import { buildModel, SWORD, swordGeometry } from "./knight-model.ts";
import { paintBody, paintHead } from "./knight-paint.ts";

// the cloth: two scarf tails off the collar, three hanks of horsehair off the back of the crest, and the cloak
const KNIGHT_CLOTH: HeroCloth = {
  tails: [
    {
      page: "body",
      bone: "torso",
      anchor: [0.075, 0.44, 0.12],
      n: 4,
      seg: 0.072,
      w: 0.08,
      reg: PAGE_A.scarf,
    },
    {
      page: "body",
      bone: "torso",
      anchor: [0.1, 0.43, 0.105],
      n: 3,
      seg: 0.07,
      w: 0.068,
      reg: PAGE_A.scarf,
    },
    ...[-1, 0, 1].map(
      (side, i): HeroTail => ({
        page: "head",
        bone: "hair",
        anchor: [side * 0.008, 0, 0],
        dir: [side * 0.35, 0.3, -1],
        stiff: 0.14,
        n: 7,
        seg: 0.068 - Math.abs(side) * 0.008,
        w: 0.075,
        reg: [PAGE_B.plume[0] + i * 40, PAGE_B.plume[1], 40, PAGE_B.plume[3]],
        grav: 0.9,
        wind: 0.35,
      })
    ),
  ],
  cloak: { cols: 7, rows: 9, width: 0.44, seg: 0.1, reg: PAGE_A.cloak },
};

// ---------- the knight as a HeroShape ----------
// Everything the runtime's rig machinery needs to assemble this hero: the bone
// tree, the two paint pages, the mesh, the sword's hit geometry, and its
// motion clips (knight-clips.ts). The animation's pose keys (thL/knL/shL/helm...) name bones from BIPED_BONES.
export const KNIGHT = {
  ts: TEX_SIZE,
  bones: BIPED_BONES,
  cloth: KNIGHT_CLOTH,
  sword: SWORD,
  buildModel,
  swordGeometry,
  paintBody,
  paintHead,
  clips: KNIGHT_CLIPS,
} satisfies HeroShape;
