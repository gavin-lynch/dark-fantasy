// The field's walker as a HeroShape: a bare-headed squad captain in a blue
// tunic, brown breeches and boots. A box per limb on the biped skeleton the
// runtime's rig and animation drive, two 128 px pages painted here, and its
// own even march; no sword is ever drawn, so the blade is a stub and there
// are no attack clips. The rig always hangs a scarf, plume and cloak: the
// pages paint the scarf and cloak and leave the plume clear, and the cloth
// only moves for a title that runs it, which this one does not.
import { pageUV } from "@df/render/texture/page.ts";
import type { CycleKeys } from "@df/core/anim/pose.ts";
import type { Gait, HeroClips } from "@df/runtime/hero/anim.ts";
import type {
  HeroCloth,
  HeroMesh,
  HeroShape,
  HeroTail,
} from "@df/runtime/hero/rig.ts";
import { BIPED_BONES, BIPED_INDEX } from "@df/runtime/hero/rig.ts";
import { canvas2d, texFromCanvas } from "@df/render/texture/canvas.ts";
import { rng } from "@df/core/math/random.ts";
import * as THREE from "three";

const TS = 128;
// page A: the clothes; page B: the six 64x32 face cells (the rig's
// expression grid), the plume the rig always hangs (left clear), skin, hair
const PAGE_A = {
  tunic: [0, 0, 32, 32],
  skin: [32, 0, 32, 32],
  breeches: [64, 0, 32, 32],
  boots: [96, 0, 32, 32],
  scarf: [0, 32, 64, 32],
  belt: [64, 32, 32, 32],
  cloak: [0, 64, 64, 64],
};
const PAGE_B = {
  face: [0, 0, 64, 32],
  plume: [0, 96, 40, 16],
  skin: [0, 112, 32, 16],
  hair: [32, 112, 32, 16],
};

const emptyMesh = (): HeroMesh => ({ p: [], uv: [], b: [], s: [] });
const uvAt = pageUV(TS);

// one quad, a b c d anticlockwise seen from outside, the whole region on it
function quad(
  mesh: HeroMesh,
  bone: number,
  corners: number[][],
  reg: number[]
) {
  const uv = [
    uvAt(reg, 0, 1),
    uvAt(reg, 1, 1),
    uvAt(reg, 1, 0),
    uvAt(reg, 0, 0),
  ];
  for (const k of [0, 1, 2, 0, 2, 3]) {
    mesh.p.push(...corners[k]);
    mesh.uv.push(...uv[k]);
    mesh.b.push(bone);
    mesh.s.push(0);
  }
}

// an axis-aligned box in the rest pose, tied to one bone
function box(
  mesh: HeroMesh,
  bone: string,
  [x0, y0, z0]: number[],
  [x1, y1, z1]: number[],
  reg: number[]
) {
  const b = BIPED_INDEX[bone];
  quad(
    mesh,
    b,
    [
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
    reg
  );
  quad(
    mesh,
    b,
    [
      [x1, y0, z0],
      [x0, y0, z0],
      [x0, y1, z0],
      [x1, y1, z0],
    ],
    reg
  );
  quad(
    mesh,
    b,
    [
      [x1, y0, z1],
      [x1, y0, z0],
      [x1, y1, z0],
      [x1, y1, z1],
    ],
    reg
  );
  quad(
    mesh,
    b,
    [
      [x0, y0, z0],
      [x0, y0, z1],
      [x0, y1, z1],
      [x0, y1, z0],
    ],
    reg
  );
  quad(
    mesh,
    b,
    [
      [x0, y1, z1],
      [x1, y1, z1],
      [x1, y1, z0],
      [x0, y1, z0],
    ],
    reg
  );
  quad(
    mesh,
    b,
    [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y0, z1],
      [x0, y0, z1],
    ],
    reg
  );
}

function buildModel() {
  const body = emptyMesh(),
    head = emptyMesh(),
    glow = emptyMesh(),
    hilt = emptyMesh();
  box(body, "hips", [-0.2, 0.8, -0.13], [0.2, 1.04, 0.13], PAGE_A.tunic);
  box(body, "hips", [-0.21, 0.97, -0.14], [0.21, 1.04, 0.14], PAGE_A.belt);
  box(body, "torso", [-0.21, 1.04, -0.13], [0.21, 1.46, 0.13], PAGE_A.tunic);
  box(body, "torso", [-0.06, 1.44, -0.05], [0.06, 1.52, 0.05], PAGE_A.skin);
  for (const side of [1, -1]) {
    const lr = side > 0 ? "L" : "R",
      ax = side * 0.235,
      lx = side * 0.1;
    box(
      body,
      `sh${lr}`,
      [ax - 0.055, 1.12, -0.055],
      [ax + 0.055, 1.46, 0.055],
      PAGE_A.tunic
    );
    box(
      body,
      `el${lr}`,
      [ax - 0.048, 0.88, -0.048],
      [ax + 0.048, 1.12, 0.048],
      PAGE_A.tunic
    );
    box(
      body,
      `wr${lr}`,
      [ax - 0.042, 0.77, -0.04],
      [ax + 0.042, 0.88, 0.04],
      PAGE_A.skin
    );
    box(
      body,
      `th${lr}`,
      [lx - 0.075, 0.5, -0.075],
      [lx + 0.075, 0.92, 0.075],
      PAGE_A.breeches
    );
    box(
      body,
      `kn${lr}`,
      [lx - 0.065, 0.12, -0.065],
      [lx + 0.065, 0.5, 0.065],
      PAGE_A.boots
    );
    box(
      body,
      `ank${lr}`,
      [lx - 0.065, 0, -0.07],
      [lx + 0.065, 0.12, 0.15],
      PAGE_A.boots
    );
  }
  box(head, "head", [-0.11, 1.5, -0.11], [0.11, 1.75, 0.11], PAGE_B.skin);
  box(head, "head", [-0.12, 1.72, -0.12], [0.12, 1.8, 0.1], PAGE_B.hair);
  box(head, "head", [-0.12, 1.56, -0.12], [0.12, 1.72, -0.08], PAGE_B.hair);
  quad(
    glow,
    BIPED_INDEX.head,
    [
      [-0.09, 1.57, 0.112],
      [0.09, 1.57, 0.112],
      [0.09, 1.66, 0.112],
      [-0.09, 1.66, 0.112],
    ],
    PAGE_B.face
  );
  box(hilt, "hips", [-0.2, 0.84, 0.08], [-0.12, 0.96, 0.16], PAGE_A.belt);
  return { body, head, glow, hilt };
}

// a flat colour with a little seeded speckle, the way the field's grass is painted
function fill(
  g: CanvasRenderingContext2D,
  rand: () => number,
  [x, y, w, h]: number[],
  base: string,
  flecks: string[]
) {
  g.fillStyle = base;
  g.fillRect(x, y, w, h);
  for (let i = 0; i < (w * h) / 6; i += 1) {
    g.fillStyle = flecks[Math.trunc(rand() * flecks.length)];
    g.fillRect(x + Math.trunc(rand() * w), y + Math.trunc(rand() * h), 1, 1);
  }
}

function paintBody() {
  const { canvas, g } = canvas2d(TS, TS, "captain body");
  const rand = rng(31);
  fill(g, rand, PAGE_A.tunic, "#3a5a8c", ["#324f7c", "#44679a"]);
  fill(g, rand, PAGE_A.skin, "#d8a07a", ["#cc946e", "#e0ac88"]);
  fill(g, rand, PAGE_A.breeches, "#6a4a30", ["#5e4229", "#765438"]);
  fill(g, rand, PAGE_A.boots, "#3a2a1e", ["#32241a", "#443224"]);
  fill(g, rand, PAGE_A.scarf, "#e6dcc0", ["#dcd0b0", "#efe6cc"]);
  fill(g, rand, PAGE_A.belt, "#4a3222", ["#a08040", "#3e2a1c"]);
  fill(g, rand, PAGE_A.cloak, "#8a3e2a", ["#7c3624", "#964834"]);
  return texFromCanvas(canvas);
}

// the six expressions, left to right then down: neutral, blink, determined,
// surprised, joy, effort; dark pixels on clear, laid over the face
function paintFace(g: CanvasRenderingContext2D, cell: number) {
  const [fx, fy] = PAGE_B.face,
    x = fx + (cell % 2) * 64,
    y = fy + Math.floor(cell / 2) * 32;
  g.fillStyle = "#2a1a14";
  const eye = (ex: number, h: number) =>
    g.fillRect(x + ex, y + 12 - h / 2, 6, h);
  const eyeH = [6, 1, 4, 8, 3, 2][cell];
  eye(16, eyeH);
  eye(42, eyeH);
  if (cell === 2 || cell === 5) {
    g.fillRect(x + 14, y + 5, 10, 2);
    g.fillRect(x + 40, y + 5, 10, 2);
  }
  const mouth = [
    [26, 24, 12, 2],
    [26, 24, 12, 2],
    [24, 25, 16, 2],
    [29, 22, 6, 6],
    [22, 23, 20, 3],
    [24, 24, 16, 3],
  ][cell];
  g.fillRect(x + mouth[0], y + mouth[1], mouth[2], mouth[3]);
}

function paintHead() {
  const { canvas, g } = canvas2d(TS, TS, "captain head");
  const rand = rng(47);
  for (let cell = 0; cell < 6; cell += 1) {
    paintFace(g, cell);
  }
  fill(g, rand, PAGE_B.skin, "#d8a07a", ["#cc946e", "#e0ac88"]);
  fill(g, rand, PAGE_B.hair, "#4a3020", ["#3e281a", "#583a28"]);
  return texFromCanvas(canvas);
}

const swordGeometry = () => new THREE.BoxGeometry(0.03, 0.03, 0.4);

// an even march: a shorter stride than the knight's, arms swinging a little
const MARCH: Gait = {
  hip: [
    [0, -0.36],
    [0.5, 0.36],
  ],
  knee: [
    [0, 0.1],
    [0.2, 0.25],
    [0.5, 0.1],
    [0.7, 0.9],
    [0.9, 0.35],
  ],
  ank: [
    [0, -0.1],
    [0.5, 0.15],
    [0.75, -0.2],
  ],
  bob: [
    [0, -0.02],
    [0.25, 0.02],
  ],
};
const JOG_ARMS: { sh: CycleKeys; el: CycleKeys } = {
  sh: [
    [0, 0.5],
    [0.5, -0.6],
  ],
  el: [
    [0, -0.9],
    [0.5, -1.2],
  ],
};
const CLIPS: HeroClips = {
  walk: MARCH,
  run: {
    hip: [
      [0, -0.55],
      [0.5, 0.55],
    ],
    knee: [
      [0, 0.25],
      [0.25, 0.5],
      [0.6, 1.6],
      [0.85, 0.8],
    ],
    ank: [
      [0, -0.2],
      [0.45, 0.5],
      [0.8, -0.1],
    ],
    bob: [
      [0, -0.04],
      [0.25, 0.04],
    ],
    ...JOG_ARMS,
  },
  attacks: [],
  hurt: { "torso.x": -0.3, "head.x": -0.25 },
  down: { "hips.y": -0.3, "knL.x": 1.4, "thL.x": -1.2, "torso.x": 0.4 },
  guard: {},
};

// the cloth: two scarf tails off the collar, three hanks of horsehair off the back of the crest, and the cloak
const CAPTAIN_CLOTH: HeroCloth = {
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

export const CAPTAIN: HeroShape = {
  ts: TS,
  bones: BIPED_BONES,
  cloth: CAPTAIN_CLOTH,
  sword: { base: [0, 0, 0], tip: [0, 0, 0.4] },
  buildModel,
  swordGeometry,
  paintBody,
  paintHead,
  clips: CLIPS,
};
