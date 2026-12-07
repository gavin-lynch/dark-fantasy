// PS1-style people. Each one is a rigid segmented body like the characters of that era: tapered
// 6-10 sided limbs, a lofted torso, a lathe head with a little nose, collars and thumbs, and one
// small hand-painted 128x128 texture holding the face, hair, clothes and shoes (shading painted in).
// (Copied from lab/ps1-neon-room; adds the 'hero' outfit, look overrides and the sun factor for Pebble Harbor.)

import { canvasTex } from "@df/render/texture/canvas.ts";
import { mat } from "@df/render/material/material.ts";
import { rng } from "@df/render/material/psx.ts";
import {
  defineSprite,
  spriteIsBaked,
  spriteTex,
} from "@df/render/texture/textures.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const ATLAS_UNITS = 64; // atlas layout units; the canvas is drawn at 2x (128 px) for finer detail
const TEX = 128;
// texture atlas regions in layout units: [x, y, w, h]
const REGIONS = {
  head: [0, 0, 32, 16],
  torso: [0, 16, 32, 24],
  hips: [0, 40, 32, 12],
  hair: [0, 52, 32, 12],
  upper: [32, 0, 16, 14],
  fore: [32, 14, 16, 18],
  thigh: [48, 0, 16, 14],
  shin: [48, 14, 16, 18],
  bag: [32, 32, 16, 16],
  hat: [48, 32, 16, 16],
  collar: [32, 48, 32, 8],
};

// a loft of elliptical rings (top to bottom), front (+z) in the middle of the texture region.
// ring: [y, rx, rz, cz = 0, nose = 0]; th0..th1 limits the angle (0 is the front, pi the back),
// so hair shells and hoods can wrap round the back and leave the face open
type Ring = [y: number, rx: number, rz: number, cz?: number, nose?: number];
type Rng = () => number;

function loft(
  rings: Ring[],
  reg: number[],
  {
    n: sides = 8,
    capTop = false,
    capBot = false,
    th0 = -Math.PI,
    th1 = Math.PI,
  } = {}
) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const [yTop] = rings[0];
  const lastRing = rings.at(-1);
  if (!lastRing) {
    throw new Error("loft: no rings");
  }
  const [yBottom] = lastRing;
  const uAt = (u: number) => (reg[0] + u * reg[2]) / ATLAS_UNITS,
    vAt = (f: number) => 1 - (reg[1] + f * reg[3]) / ATLAS_UNITS;
  for (const [y, radiusX, radiusZ, centerZ = 0, nose = 0] of rings) {
    const along = (yTop - y) / (yTop - yBottom || 1);
    for (let i = 0; i <= sides; i += 1) {
      const a = i / sides,
        angle = th0 + (th1 - th0) * a;
      const front = Math.abs(angle) < 1e-6 ? nose : 0;
      pos.push(
        Math.sin(angle) * radiusX,
        y,
        Math.cos(angle) * radiusZ + centerZ + front
      );
      uv.push(uAt(a), vAt(along));
    }
  }
  const row = sides + 1;
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let i = 0; i < sides; i += 1) {
      const a = r * row + i,
        b = a + 1,
        c = a + row,
        d = c + 1;
      idx.push(a, c, d, a, d, b);
    }
  }
  const cap = (ringIdx: number, top: boolean) => {
    const [y, , , centerZ = 0] = rings[ringIdx];
    const centerIdx = pos.length / 3;
    pos.push(0, y, centerZ);
    uv.push(uAt(0.5), vAt(top ? 0.02 : 0.98));
    for (let i = 0; i < sides; i += 1) {
      const a = ringIdx * row + i;
      if (top) {
        idx.push(centerIdx, a, a + 1);
      } else {
        idx.push(centerIdx, a + 1, a);
      }
    }
  };
  if (capTop) {
    cap(0, true);
  }
  if (capBot) {
    cap(rings.length - 1, false);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

// shared geometry (the same for everybody; size comes from the root scale)
const GEO = (() => {
  const head = loft(
    [
      [0.27, 0.03, 0.03, -0.005],
      [0.258, 0.068, 0.074],
      [0.225, 0.092, 0.104],
      [0.18, 0.1, 0.112],
      [0.15, 0.1, 0.112, 0, 0.005],
      [0.12, 0.098, 0.11, 0.002, 0.016],
      [0.095, 0.094, 0.106, 0.004, 0.024],
      [0.06, 0.082, 0.095, 0.006, 0.006],
      [0.035, 0.06, 0.074, 0.014],
      [0.018, 0.042, 0.055, 0.016],
      [0.0, 0.045, 0.045],
      [-0.07, 0.048, 0.048],
    ],
    REGIONS.head,
    { capTop: true, n: 10 }
  );
  const torso = (scaleX = 1, scaleZ = 1) =>
    loft(
      [
        [0.5, 0.075 * scaleX, 0.065 * scaleZ],
        [0.47, 0.13 * scaleX, 0.09 * scaleZ],
        [0.435, 0.172 * scaleX, 0.104 * scaleZ],
        [0.39, 0.19 * scaleX, 0.112 * scaleZ],
        [0.3, 0.188 * scaleX, 0.122 * scaleZ, 0.01],
        [0.2, 0.162 * scaleX, 0.11 * scaleZ, 0.004],
        [0.1, 0.15 * scaleX, 0.102 * scaleZ],
        [0.0, 0.15 * scaleX, 0.1 * scaleZ],
      ],
      REGIONS.torso,
      { capTop: true, n: 10 }
    );
  // forearm with the hand, plus a thumb on the inside front (separate left and right)
  const fore = loft(
    [
      [0, 0.044, 0.045],
      [-0.12, 0.04, 0.04],
      [-0.22, 0.034, 0.032],
      [-0.235, 0.024, 0.042],
      [-0.31, 0.022, 0.038, 0.004],
      [-0.34, 0.01, 0.018, 0.004],
    ],
    REGIONS.fore,
    { n: 6 }
  );
  const thumb = (side: number) => {
    const thumbGeo = loft(
      [
        [0, 0.011, 0.013],
        [-0.03, 0.01, 0.011],
        [-0.058, 0.007, 0.008],
      ],
      [32, 28, 16, 3],
      { n: 4, capBot: true }
    );
    thumbGeo.rotateX(-0.45);
    thumbGeo.rotateZ(0.25 * side);
    thumbGeo.translate(0.018 * side, -0.245, 0.03);
    return thumbGeo;
  };
  const hips = (kind: string) => {
    if (kind === "skirt") {
      return loft(
        [
          [0.09, 0.15, 0.1],
          [-0.02, 0.175, 0.125],
          [-0.36, 0.22, 0.17],
        ],
        REGIONS.hips,
        { capBot: false }
      );
    }
    if (kind === "coat") {
      return loft(
        [
          [0.09, 0.16, 0.11],
          [-0.02, 0.19, 0.13],
          [-0.52, 0.24, 0.18],
        ],
        REGIONS.hips
      );
    }
    return loft(
      [
        [0.09, 0.15, 0.1],
        [0.0, 0.165, 0.11],
        [-0.09, 0.15, 0.1],
      ],
      REGIONS.hips,
      { capBot: true }
    );
  };
  return {
    head,
    torso: torso(),
    puffer: torso(1.16, 1.2),
    slim: torso(0.92, 0.95),
    hips: hips("pants"),
    skirt: hips("skirt"),
    coat: hips("coat"),
    gown: loft(
      [
        [0.09, 0.15, 0.1],
        [-0.02, 0.18, 0.13],
        [-0.4, 0.235, 0.185],
        [-0.84, 0.28, 0.22],
      ],
      REGIONS.hips,
      { capBot: false }
    ), // a long skirt to the ankles
    kettleBrim: new THREE.CylinderGeometry(0.245, 0.25, 0.02, 10).translate(
      0,
      0.215,
      0
    ), // a kettle hat's broad brim
    wizHat: loft(
      [
        [0.66, 0.004, 0.004, -0.15],
        [0.5, 0.045, 0.045, -0.1],
        [0.36, 0.085, 0.09, -0.04],
        [0.24, 0.12, 0.13, -0.005],
        [0.2, 0.128, 0.138],
      ],
      REGIONS.hat,
      { capBot: false, n: 8 }
    ), // a tall pointed hat, its tip nodding back
    wizBrim: new THREE.CylinderGeometry(0.29, 0.3, 0.016, 12).translate(
      0,
      0.2,
      0
    ),
    longBeard: loft(
      [
        [0.045, 0.075, 0.035, 0.095],
        [-0.02, 0.085, 0.05, 0.1],
        [-0.16, 0.07, 0.045, 0.11],
        [-0.3, 0.035, 0.03, 0.1],
        [-0.4, 0.005, 0.005, 0.085],
      ],
      REGIONS.hair,
      { n: 6, capTop: true }
    ),
    kettle: loft(
      [
        [0.335, 0.03, 0.03],
        [0.315, 0.1, 0.11],
        [0.27, 0.135, 0.145],
        [0.215, 0.14, 0.15],
      ],
      REGIONS.hat,
      { capTop: true, n: 10 }
    ), // its dome: crown only, the face open
    upper: loft(
      [
        [0.03, 0.05, 0.055],
        [-0.02, 0.06, 0.062],
        [-0.12, 0.054, 0.056],
        [-0.28, 0.044, 0.046],
      ],
      REGIONS.upper,
      { n: 7, capTop: true }
    ),
    foreL: mergeGeometries([fore, thumb(1)]),
    foreR: mergeGeometries([fore, thumb(-1)]),
    thigh: loft(
      [
        [0.04, 0.075, 0.08],
        [-0.03, 0.083, 0.09],
        [-0.2, 0.072, 0.078],
        [-0.42, 0.056, 0.06],
      ],
      REGIONS.thigh,
      { n: 7, capTop: true }
    ),
    shin: loft(
      [
        [0, 0.056, 0.06],
        [-0.1, 0.054, 0.062, -0.004],
        [-0.3, 0.042, 0.046],
        [-0.39, 0.044, 0.05],
        [-0.43, 0.05, 0.085, 0.03],
        [-0.47, 0.052, 0.112, 0.048],
        [-0.5, 0.05, 0.11, 0.05],
      ],
      REGIONS.shin,
      { n: 7, capBot: true }
    ),
    collarOpen: loft(
      [
        [0.54, 0.074, 0.07, -0.004],
        [0.47, 0.105, 0.094],
      ],
      REGIONS.collar,
      { th0: 0.5, th1: 2 * Math.PI - 0.5, n: 10 }
    ),
    collarStand: loft(
      [
        [0.55, 0.072, 0.068],
        [0.47, 0.086, 0.082],
      ],
      REGIONS.collar,
      { th0: 0.22, th1: 2 * Math.PI - 0.22, n: 10 }
    ),
    hoodDown: loft(
      [
        [0.57, 0.1, 0.06, -0.08],
        [0.49, 0.17, 0.1, -0.06],
        [0.38, 0.12, 0.05, -0.1],
      ],
      REGIONS.collar,
      { th0: 1.25, th1: 2 * Math.PI - 1.25, n: 8 }
    ),
    bob: loft(
      [
        [0.282, 0.03, 0.032, -0.012],
        [0.255, 0.095, 0.104, -0.006],
        [0.215, 0.112, 0.122],
        [0.15, 0.118, 0.125],
        [0.05, 0.112, 0.12, -0.01],
      ],
      REGIONS.hair,
      { th0: 1.0, th1: 2 * Math.PI - 1.0, n: 8 }
    ),
    long: loft(
      [
        [0.282, 0.03, 0.032, -0.012],
        [0.255, 0.095, 0.104, -0.006],
        [0.215, 0.112, 0.122],
        [0.12, 0.115, 0.122],
        [-0.08, 0.13, 0.08, -0.06],
        [-0.22, 0.12, 0.05, -0.09],
      ],
      REGIONS.hair,
      { th0: 0.95, th1: 2 * Math.PI - 0.95, n: 8 }
    ),
    tail: loft(
      [
        [0.0, 0.035, 0.035],
        [-0.05, 0.045, 0.04],
        [-0.26, 0.02, 0.02],
      ],
      REGIONS.hair,
      { n: 5, capTop: true }
    ),
    bun: loft(
      [
        [0.07, 0.02, 0.02],
        [0.05, 0.055, 0.055],
        [0.0, 0.06, 0.06],
        [-0.04, 0.03, 0.03],
      ],
      REGIONS.hair,
      { n: 6, capTop: true }
    ),
    hood: loft(
      [
        [0.31, 0.06, 0.07, -0.02],
        [0.27, 0.125, 0.135, -0.01],
        [0.13, 0.13, 0.135],
        [0.0, 0.12, 0.12, -0.02],
        [-0.06, 0.16, 0.12, -0.05],
      ],
      REGIONS.hair,
      { th0: 0.8, th1: 2 * Math.PI - 0.8, n: 8 }
    ),
    cap: loft(
      [
        [0.3, 0.03, 0.03],
        [0.285, 0.085, 0.09],
        [0.22, 0.112, 0.122],
      ],
      REGIONS.hat,
      { capTop: true }
    ),
    brim: new THREE.BoxGeometry(0.2, 0.012, 0.12).translate(0, 0.215, 0.15),
    helmet: loft(
      [
        [0.32, 0.04, 0.04],
        [0.29, 0.12, 0.13],
        [0.2, 0.145, 0.155],
        [0.07, 0.14, 0.15],
        [0.0, 0.12, 0.13],
      ],
      REGIONS.hat,
      { capTop: true, n: 10 }
    ),
    backpack: new THREE.BoxGeometry(0.28, 0.36, 0.13),
    shoulderBag: new THREE.BoxGeometry(0.07, 0.24, 0.3),
    shopBag: loft(
      [
        [0.0, 0.11, 0.06],
        [-0.26, 0.12, 0.065],
      ],
      REGIONS.bag,
      { n: 4, capBot: true }
    ),
    canopy: new THREE.ConeGeometry(0.52, 0.22, 8, 1, true),
    stick: new THREE.CylinderGeometry(0.01, 0.01, 0.95, 4),
    phone: new THREE.BoxGeometry(0.035, 0.07, 0.01),
  };
})();
type GeoName = keyof typeof GEO;
// flat shading: each face lit as one plane, so the low-poly shapes read clearly even at night
{
  const parts: Record<GeoName, THREE.BufferGeometry> = GEO;
  for (const k of Object.keys(parts) as GeoName[]) {
    if (parts[k].index) {
      parts[k] = parts[k].toNonIndexed();
      parts[k].computeVertexNormals();
    }
  }
}
// small parts use plain uv boxes; point their uvs at one atlas region
for (const [k, reg] of [
  ["brim", REGIONS.hat],
  ["kettleBrim", REGIONS.hat],
  ["wizBrim", REGIONS.hat],
  ["backpack", REGIONS.bag],
  ["shoulderBag", REGIONS.bag],
] as [GeoName, number[]][]) {
  const { uv } = GEO[k].attributes;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(
      i,
      (reg[0] + uv.getX(i) * reg[2]) / ATLAS_UNITS,
      1 - (reg[1] + (1 - uv.getY(i)) * reg[3]) / ATLAS_UNITS
    );
  }
}

// ---------- outfits ----------
const SKIN = ["#f0d2b4", "#e6c09c", "#d8a882", "#c08a64", "#9a6646", "#f4dcc8"];
const HAIR = [
  "#141012",
  "#1c1416",
  "#2a1c18",
  "#3a2618",
  "#5a3a22",
  "#8a6a48",
  "#c8b8a8",
  "#e04a9a",
  "#3ab8e0",
  "#d8c060",
];
/** An outfit's palette and cut: colours are picked from the lists; `bottom: "same"` matches the top. */
interface Outfit {
  top: string[];
  bottom: string | string[];
  shoe: string[];
  inner?: string;
  hips: string;
  torso: "torso" | "puffer" | "slim";
  legs?: string;
  trim?: string[];
  hood?: boolean;
  young?: boolean;
  short?: boolean;
  vest?: boolean;
  band?: boolean;
}
const OUTFITS: Record<string, Outfit> = {
  suit: {
    top: ["#1c1e26", "#2a2c34", "#20283a", "#34343c", "#4a4a52"],
    bottom: "same",
    shoe: ["#141414", "#2a1a14"],
    inner: "#d4d6dc",
    hips: "pants",
    torso: "torso",
  },
  officeLady: {
    top: ["#2a2a34", "#d8d0c4", "#4a3a48", "#1a2030"],
    bottom: "same",
    shoe: ["#141414", "#5a2a2a"],
    inner: "#dcdce2",
    hips: "skirt",
    torso: "slim",
    legs: "tights",
  },
  hoodie: {
    top: [
      "#3a3a44",
      "#6a6a74",
      "#2a3a5a",
      "#7a2a3a",
      "#2a4a3a",
      "#c8c0b0",
      "#e07a3a",
    ],
    bottom: ["#2a3a5a", "#1a1a22", "#3a3a44"],
    shoe: ["#e8e8e8", "#1a1a1a", "#c83a3a"],
    hips: "pants",
    torso: "torso",
    hood: true,
  },
  trench: {
    top: ["#a08a68", "#2a2a2c", "#5a4a3a", "#3a3a44", "#7a6a5a"],
    bottom: ["#1a1a22", "#2a2a30"],
    shoe: ["#141414", "#3a2418"],
    hips: "coat",
    torso: "torso",
  },
  puffer: {
    top: ["#1a1a1e", "#e8e4dc", "#2a3a6a", "#8a2a2a", "#c8a03a", "#4a5a3a"],
    bottom: ["#1a1a22", "#2a3a5a", "#3a3a3a"],
    shoe: ["#e8e8e8", "#1a1a1a"],
    hips: "pants",
    torso: "puffer",
  },
  sailor: {
    top: ["#eceaf0"],
    bottom: ["#1a2040"],
    shoe: ["#1a1414"],
    hips: "skirt",
    torso: "slim",
    legs: "socks",
    young: true,
  },
  gakuran: {
    top: ["#14161e"],
    bottom: "same",
    shoe: ["#141414"],
    hips: "pants",
    torso: "slim",
    young: true,
  },
  cyber: {
    top: ["#121216", "#1a1424", "#14202a"],
    bottom: ["#121216", "#1a1a22"],
    shoe: ["#1a1a1a"],
    trim: ["#3affe8", "#ff3ab0", "#ffd23a", "#7a5aff"],
    hips: "pants",
    torso: "torso",
  },
  tee: {
    top: ["#e8e8e8", "#1a1a1a", "#3a5a8a", "#c83a3a", "#e8c83a"],
    bottom: ["#2a3a5a", "#3a3a3a", "#8a7a5a"],
    shoe: ["#e8e8e8", "#1a1a1a"],
    hips: "pants",
    torso: "slim",
    short: true,
  },
  worker: {
    top: ["#ff7a1a", "#e8e03a"],
    bottom: ["#2a3a5a"],
    shoe: ["#1a1a1a"],
    hips: "pants",
    torso: "torso",
    vest: true,
  },
  cook: {
    top: ["#ecece8"],
    bottom: ["#1a1a1a"],
    shoe: ["#1a1a1a"],
    hips: "pants",
    torso: "torso",
    band: true,
  },
  rider: {
    top: ["#1a1a1a", "#2a3a6a", "#3a6a3a"],
    bottom: ["#1a1a22"],
    shoe: ["#1a1a1a"],
    hips: "pants",
    torso: "puffer",
  },
  hero: {
    top: ["#1f9a8c"],
    bottom: ["#3a3e62"],
    shoe: ["#8a3a1e"],
    hips: "pants",
    torso: "torso",
    young: true,
  },
  // Hollowmere's villagers: a baker in a linen coif, laced bodice and floury apron over a long skirt; an old
  // fisherman in a knitted cap and a belted wool tunic; a gravedigger in a cowl, a patched tunic and a leather apron;
  // a warden in a kettle hat, mail and a crimson tabard with the town's gold bell
  fisher: {
    top: ["#6e5c44"],
    bottom: ["#4a4a3e"],
    shoe: ["#4a3020"],
    hips: "coat",
    torso: "torso",
  },
  baker: {
    top: ["#ece2cc"],
    bottom: ["#5a2a3c"],
    shoe: ["#3a2418"],
    hips: "gown",
    torso: "slim",
    hood: true,
  },
  digger: {
    top: ["#5e5242"],
    bottom: ["#3e3a32"],
    shoe: ["#3a2a1c"],
    hips: "coat",
    torso: "torso",
    hood: true,
  },
  peasant: {
    top: ["#5a4a36", "#4a5a3a", "#6a4a3a"],
    bottom: ["#3a3026", "#2e2a24"],
    shoe: ["#2a1e14"],
    hips: "coat",
    torso: "torso",
  },
  robe: {
    top: ["#2e2a34", "#3a3036"],
    bottom: "same",
    shoe: ["#1a1414"],
    hips: "coat",
    torso: "torso",
    hood: true,
  },
  guard: {
    top: ["#9a1e2c"],
    bottom: ["#4a4440"],
    shoe: ["#3a2418"],
    hips: "coat",
    torso: "torso",
  },
  wizard: {
    top: ["#3a2a7e"],
    bottom: ["#3a2a7e"],
    shoe: ["#2a1e30"],
    hips: "gown",
    torso: "torso",
  },
};
const STREET_OUTFITS = [
  "suit",
  "suit",
  "suit",
  "officeLady",
  "officeLady",
  "hoodie",
  "hoodie",
  "trench",
  "trench",
  "puffer",
  "puffer",
  "sailor",
  "gakuran",
  "cyber",
  "cyber",
  "tee",
];

const shade = (hex: THREE.ColorRepresentation | undefined, factor: number) => {
  const color = new THREE.Color(hex);
  color.multiplyScalar(factor);
  return `#${color.getHexString()}`;
};
const mix = (
  a: THREE.ColorRepresentation | undefined,
  b: THREE.ColorRepresentation | undefined,
  t: number
) => {
  const color = new THREE.Color(a).lerp(new THREE.Color(b), t);
  return `#${color.getHexString()}`;
};

/** How a painted region is lit in the shading pass: brighter at the top, darker at the bottom, cloth grain. */
interface RegionShade {
  top: number;
  bot: number;
  noise: number;
}

// paint a person's texture: laid out in 64 units, drawn at 2x so faces and seams get real pixels.
// Bold, readable shapes (big eyes, striped ties, clear buttons) rather than fine noise.
function paint(look: PersonLook, rand: Rng) {
  return canvasTex(TEX, TEX, (g) => paintPerson(g, look, rand));
}

// how far down the head the hair runs at column x (side: 0 front .. 1 back)
function hairRowEnd(
  look: Pick<PersonLook, "hairStyle" | "fringe">,
  x: number,
  side: number,
  back: number
) {
  let rowEnd: number;
  if (side < 0.24) {
    if (look.hairStyle === "buzz") {
      rowEnd = 5;
    } else if (look.fringe) {
      rowEnd = 8 + (x % 4 === 0 ? 1 : 0);
    } else {
      rowEnd = 6;
    }
  } else if (side < 0.4) {
    rowEnd = look.hairStyle === "buzz" ? 6 : 11;
  } else {
    rowEnd = Math.round(11 + ((side - 0.4) / 0.6) * (back - 11));
  }
  return look.hairStyle === "buzz" ? Math.min(rowEnd, 8) : rowEnd;
}

function paintPerson(g: CanvasRenderingContext2D, look: PersonLook, rand: Rng) {
  g.scale(2, 2);
  const block = (x: number, y: number, color: string, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const pixel = (x: number, y: number, color: string, w = 1, h = 1) =>
    block(x / 2, y / 2, color, w / 2, h / 2); // one real pixel
  const MAJOR = new Set<number[]>(Object.values(REGIONS)),
    shadeRegs = new Map<number[], RegionShade>();
  // flat fill now; the cylinder light (front bright, back dark) is applied at the end, once per region
  const wrap = (
    reg: number[],
    col: string,
    { top = 0.08, bot = 0.1, noise = 0.05 } = {}
  ) => {
    block(reg[0], reg[1], col, reg[2], reg[3]);
    if (MAJOR.has(reg)) {
      shadeRegs.set(reg, { top, bot, noise });
    }
  };
  const mid = (reg: number[]) => reg[0] + reg[2] / 2;
  const tone = (c: string, k: number) => shade(c, k);
  const dash = (x: number, y: number, w: number, color: string) => {
    for (let i = 0; i < w * 2; i += 2) {
      pixel(x * 2 + i, y * 2, color);
    }
  };

  const torsoCaseSuit = () => {
    const { inner } = look;
    if (inner === undefined) {
      throw new Error(`paintPerson: outfit "${look.kind}" has no inner colour`);
    }
    for (let y = 0; y < 11; y += 1) {
      const w = Math.max(0, 5 - Math.floor(y / 2));
      block(midX - w, topY + y, inner, w * 2, 1);
    }
    if (look.kind === "suit") {
      suitTie();
    } else {
      button(midX - 0.5, topY + 3);
      if (look.necklace) {
        for (let i = -2; i <= 2; i += 1) {
          pixel(midX * 2 + i * 2, (topY + 1.5) * 2 + Math.abs(i), "#e8d890");
        }
      }
    }
    suitLapelEdges();
    block(midX - 0.25, topY + 11, tone(topCol, 0.55), 0.5, 12); // front edge
    button(midX - 1.5, topY + 14);
    button(midX - 1.5, topY + 18);
    block(midX - 10, topY + 16, tone(topCol, 0.6), 4, 0.5);
    block(midX + 6, topY + 16, tone(topCol, 0.6), 4, 0.5); // pocket flaps
    block(midX + 5, topY + 7, tone(topCol, 0.6), 3, 0.5);
    if (look.pocketSq) {
      block(midX + 5.5, topY + 6, look.pocketSq, 2, 1); // breast pocket
    }
  };
  const torsoCaseHoodie = () => {
    block(midX - 5, topY + 13, tone(topCol, 0.86), 10, 7);
    dash(midX - 5, topY + 13, 10, tone(topCol, 1.25));
    block(midX - 5.5, topY + 13, tone(topCol, 0.62), 0.5, 7);
    block(midX + 5, topY + 13, tone(topCol, 0.62), 0.5, 7);
    for (const x of [midX - 2, midX + 1.5]) {
      block(x, topY + 1, "#ececec", 0.5, 6);
      block(x, topY + 7, "#9a9aa0", 0.5, 1);
    }
    for (let x = 0; x < 32; x += 1) {
      block(
        REGIONS.torso[0] + x,
        topY + 21,
        tone(topCol, x % 2 ? 0.7 : 0.85),
        1,
        2
      );
    }
    if (look.print) {
      block(midX - 4, topY + 5, look.print, 8, 1.5);
      block(midX - 3, topY + 7.5, look.print, 6, 1);
      block(midX - 4, topY + 9.5, tone(look.print, 0.7), 8, 0.5);
    }
  };
  const torsoCaseTrench = () => {
    block(midX - 4, topY, tone(topCol, 1.12), 4, 22);
    block(midX - 4.5, topY, tone(topCol, 0.6), 0.5, 22); // storm flap
    for (const y of [7, 11, 15]) {
      button(midX - 3, y + topY, "#2a1c12");
      button(midX + 2, y + topY, "#2a1c12");
    }
    block(REGIONS.torso[0], topY + 19, tone(topCol, 0.72), 32, 2);
    block(midX - 1, topY + 18.75, "#d8c070", 2, 2.5);
    block(midX - 0.5, topY + 19.25, tone(topCol, 0.72), 1, 1.5); // belt, buckle
    block(REGIONS.torso[0] + 6, topY, tone(topCol, 1.2), 4, 1);
    block(REGIONS.torso[0] + 22, topY, tone(topCol, 1.2), 4, 1); // epaulettes
  };
  const torsoCasePuffer = () => {
    for (let y = 3; y < 24; y += 4) {
      block(REGIONS.torso[0], topY + y, tone(topCol, 0.62), 32, 0.5);
      block(REGIONS.torso[0], topY + y - 1.5, tone(topCol, 1.18), 32, 0.5);
    }
    for (let y = 0; y < 24; y += 0.5) {
      block(
        midX - 0.25,
        topY + y,
        (y * 2) % 2 ? "#d0d0d8" : "#5a5a62",
        0.5,
        0.5
      ); // zip teeth
    }
    block(
      midX + 4,
      topY + 5,
      look.kind === "rider" ? "#e8e8e8" : tone(topCol, 1.4),
      3,
      1.5
    );
    if (look.kind === "rider") {
      block(midX - 8, topY + 6, "#d02a2a", 3, 3);
      block(midX - 7.5, topY + 6.5, "#f0f0f0", 2, 0.5);
    }
  };
  const torsoCaseSailor = () => {
    block(REGIONS.torso[0], topY, "#1a2040", 32, 2);
    block(0, topY, "#1a2040", 7, 8);
    block(25, topY, "#1a2040", 7, 8);
    for (let y = 0; y < 8; y += 1) {
      block(midX - 6 + y * 0.7, topY + y, "#1a2040", 2, 1);
      block(midX + 4 - y * 0.7, topY + y, "#1a2040", 2, 1);
    }
    block(0, topY + 6.5, "#f0f0f6", 7, 0.5);
    block(25, topY + 6.5, "#f0f0f6", 7, 0.5);
    block(midX - 2.5, topY + 8, "#c81f30", 5, 2.5);
    block(midX - 1, topY + 10.5, "#c81f30", 2, 4);
    block(midX - 2, topY + 8, "#e84050", 2, 0.5);
    block(midX + 4, topY + 7, tone(topCol, 0.75), 3, 0.5);
  };
  const torsoCaseGakuran = () => {
    for (let y = 2; y < 22; y += 4) {
      block(midX - 0.75, topY + y, "#c8a040", 1.5, 1.5);
      pixel(midX * 2 - 1, (topY + y) * 2, "#fff0a0");
    }
    block(midX - 0.25, topY + 1, tone(topCol, 0.55), 0.5, 22);
  };
  const torsoCaseCyber = () => {
    block(midX - 6, topY, look.trim, 0.5, 24);
    block(midX + 5.5, topY, look.trim, 0.5, 24);
    block(REGIONS.torso[0], topY + 3, look.trim, 32, 0.5);
    block(midX - 0.25, topY + 2, "#9a9aa4", 0.5, 20);
    block(midX - 5, topY + 9, tone(look.trim, 0.55), 3, 3);
    block(midX - 4.5, topY + 9.5, look.trim, 2, 0.5);
    block(0, topY + 4, tone(look.trim, 0.7), 3, 0.5);
    block(29, topY + 4, tone(look.trim, 0.7), 3, 0.5);
    for (const y of [14, 17]) {
      block(midX + 2, topY + y, tone(topCol, 1.5), 3, 0.5);
    }
  };
  const torsoCaseTee = () => {
    block(midX - 3, topY, tone(look.skin, 0.95), 6, 1.5);
    block(midX - 3.5, topY + 1.5, tone(topCol, 0.7), 7, 0.5);
    if (look.print) {
      block(midX - 4, topY + 5, look.print, 8, 6);
      block(midX - 3, topY + 6, tone(topCol, 1), 6, 1);
      block(midX - 2, topY + 8, tone(topCol, 1), 4, 2);
      block(midX - 4, topY + 12, look.print, 8, 0.5);
    }
  };
  const torsoCaseWorker = () => {
    block(REGIONS.torso[0], topY + 9, "#eceff4", 32, 2);
    block(REGIONS.torso[0], topY + 16, "#eceff4", 32, 2);
    block(midX - 0.25, topY, "#3a3a3a", 0.5, 24);
    block(midX + 3, topY + 4, tone(topCol, 0.75), 4, 3);
    block(midX + 3, topY + 4, tone(topCol, 0.55), 4, 0.5);
  };
  const torsoCaseHero = () => {
    // zip-up jacket with a light chest band, a satchel strap across the chest, scarf ends and a badge
    block(REGIONS.torso[0], topY + 7, tone(topCol, 1.3), 32, 1.5);
    block(REGIONS.torso[0], topY + 8.5, tone(topCol, 0.75), 32, 0.5);
    for (let y = 0; y < 23; y += 0.5) {
      block(
        midX - 0.25,
        topY + y,
        (y * 2) % 2 ? "#e0e0e8" : "#7a7a84",
        0.5,
        0.5
      );
    }
    for (let i = 0; i < 22; i += 1) {
      block(midX - 9 + i * 0.85, topY + 1 + i, "#6a4022", 1.5, 1);
      block(midX - 9 + i * 0.85, topY + 1 + i, "#8a5a32", 0.5, 0.5);
    }
    block(midX - 1.5, topY + 10.5, "#e8c860", 2, 1.5);
    block(midX - 1, topY + 11, "#6a4022", 1, 0.5);
    block(midX - 6.5, topY, "#ef7a2a", 4, 8);
    block(midX - 6, topY + 8, "#c85a1a", 3, 2.5);
    block(midX - 6.5, topY + 2, "#ffa050", 4, 0.5);
    block(midX - 6.5, topY + 5, "#ffa050", 4, 0.5);
    block(midX + 4, topY + 4, "#f4d03a", 2.5, 2.5);
    pixel((midX + 4.5) * 2, (topY + 4.5) * 2, "#fff8c0");
    for (const x of [REGIONS.torso[0] + 2, REGIONS.torso[0] + 28]) {
      block(x, topY + 2, tone(topCol, 0.7), 2, 20);
    }
  };
  const torsoCaseFisher = () => {
    // a wool tunic: knit rows, a laced neck, a rope belt, a patch
    for (let y = 2; y < 24; y += 2.5) {
      block(REGIONS.torso[0], topY + y, tone(topCol, 0.88), 32, 0.5);
    }
    block(midX - 0.75, topY, "#2a1e14", 1.5, 6);
    for (let y = 1; y < 6; y += 1.5) {
      block(midX - 1.75, topY + y, "#c8a870", 3.5, 0.5);
    }
    block(REGIONS.torso[0], topY + 19, "#c8a870", 32, 1.2);
    block(REGIONS.torso[0], topY + 19, "#e0c890", 32, 0.4);
    block(midX + 3, topY + 19, "#c8a870", 1, 4);
    block(midX - 10, topY + 10, tone(topCol, 1.22), 4, 4);
    for (let i = 0; i < 4; i += 1) {
      block(midX - 10 + i, topY + 9.75, "#2a1e14", 0.5, 0.5);
      block(midX - 10 + i, topY + 13.75, "#2a1e14", 0.5, 0.5);
    }
  };
  const torsoCaseBaker = () => {
    // a laced bodice over the chemise, a floury apron
    const bod = "#7a2230";
    block(REGIONS.torso[0], topY + 7, bod, 32, 17);
    block(REGIONS.torso[0], topY + 7, tone(bod, 1.35), 32, 0.5);
    block(midX - 2.5, topY + 8, tone(bod, 0.55), 0.5, 15);
    block(midX + 2, topY + 8, tone(bod, 0.55), 0.5, 15);
    for (let y = 9; y < 22; y += 2.5) {
      block(midX - 2, topY + y, "#f0dca0", 4, 0.5);
      block(midX - 2, topY + y + 1.25, "#f0dca0", 0.5, 0.5);
      block(midX + 1.5, topY + y + 1.25, "#f0dca0", 0.5, 0.5);
    }
    block(midX - 6, topY + 16, "#f2ead8", 12, 8);
    block(midX - 6, topY + 16, "#d8ccb4", 12, 0.5);
    for (let i = 0; i < 10; i += 1) {
      pixel(
        (midX - 5 + rand() * 10) * 2,
        (topY + 17 + rand() * 6) * 2,
        "#ffffff"
      );
    }
  };
  const torsoCaseDigger = () => {
    // a patched tunic, a mud-caked leather apron
    const lea = "#3e2a1c";
    block(REGIONS.torso[0] + 3, topY + 9, tone(topCol, 1.25), 4, 4);
    block(REGIONS.torso[0] + 25, topY + 13, tone(topCol, 0.8), 4, 4);
    for (const [x0, y0] of [
      [REGIONS.torso[0] + 3, topY + 9],
      [REGIONS.torso[0] + 25, topY + 13],
    ]) {
      for (let i = 0; i < 4; i += 1) {
        block(x0 + i, y0 - 0.25, "#1e160e", 0.5, 0.5);
        block(x0 + i, y0 + 3.75, "#1e160e", 0.5, 0.5);
      }
    }
    block(midX - 6, topY, lea, 1, 7);
    block(midX + 5, topY, lea, 1, 7);
    block(midX - 7, topY + 7, lea, 14, 17);
    block(midX - 7, topY + 7, "#5a3e28", 14, 0.5);
    for (let i = 0; i < 14; i += 1) {
      block(midX - 6 + rand() * 12, topY + 14 + rand() * 9, "#6a4a30", 1, 0.5);
    }
    block(REGIONS.torso[0], topY + 18, "#2a1e14", 32, 1);
  };
  const torsoCaseWizard = () => {
    // a robe of night: silver stars, gold down the front, a rope belt
    for (let i = 0; i < 22; i += 1) {
      const x = REGIONS.torso[0] + ((i * 11) % 31),
        y = topY + ((i * 7) % 23);
      block(x, y, "#e8ecff", 0.5, 0.5);
      if (i % 3 === 0) {
        block(x - 0.5, y, "#b8c0ff", 1.5, 0.5);
        block(x, y - 0.5, "#b8c0ff", 0.5, 1.5);
      }
    }
    block(midX - 1.5, topY, "#e0b040", 3, 24);
    block(midX - 1.5, topY, "#ffe090", 0.5, 24);
    block(midX + 1, topY, "#8a6018", 0.5, 24);
    block(REGIONS.torso[0], topY + 18, "#c8a048", 32, 1.2);
    block(midX + 2, topY + 18, "#c8a048", 1, 5);
    block(midX + 1.5, topY + 22.5, "#e0c070", 2, 1);
  };
  const torsoCaseGuard = () => {
    // mail under a crimson tabard with the town's gold bell
    const mail = "#8a8e9a",
      gold = "#e0b040";
    for (const [x0, w] of [
      [REGIONS.torso[0], 8],
      [REGIONS.torso[0] + 24, 8],
    ]) {
      block(x0, topY, mail, w, 24);
      for (let y = 0; y < 24; y += 1) {
        for (let x = 0; x < w; x += 1) {
          if ((x + y) % 2 === 0) {
            block(x0 + x, topY + y, "#5a5e6a", 0.5, 0.5);
          }
        }
      }
    }
    block(REGIONS.torso[0] + 8, topY, gold, 0.5, 24);
    block(REGIONS.torso[0] + 23.5, topY, gold, 0.5, 24);
    block(midX - 0.5, topY + 5.5, gold, 1, 1);
    for (const [y, halfWidth] of [
      [6.5, 1],
      [7.5, 1.5],
      [8.5, 1.5],
      [9.5, 2],
      [10.5, 2.5],
    ]) {
      block(midX - halfWidth, topY + y, "#e8eaf4", halfWidth * 2, 1);
      block(midX + halfWidth - 0.5, topY + y, "#a8acbc", 0.5, 1);
    }
    block(midX - 3.5, topY + 11.5, gold, 7, 1);
    block(midX - 0.5, topY + 12.5, "#c8c8d0", 1, 1); // the bell of Hollowmere
    block(REGIONS.torso[0], topY + 19, "#3a2618", 32, 1.5);
    block(midX - 1, topY + 18.75, gold, 2, 2);
    block(midX - 0.5, topY + 19.25, "#3a2618", 1, 1);
  };
  const torsoCaseCook = () => {
    for (const y of [5, 10, 15]) {
      button(midX - 4, topY + y, "#8a8a8a");
      button(midX + 3, topY + y, "#8a8a8a");
    }
    block(midX - 5, topY, "#d8d8d4", 3, 18);
    block(REGIONS.torso[0], topY + 17, "#1a2a6a", 32, 7);
    block(REGIONS.torso[0], topY + 17, "#2a3a8a", 32, 0.5); // apron
  };
  const torsoByKind: Record<string, () => void> = {
    suit: torsoCaseSuit,
    officeLady: torsoCaseSuit,
    hoodie: torsoCaseHoodie,
    trench: torsoCaseTrench,
    puffer: torsoCasePuffer,
    rider: torsoCasePuffer,
    sailor: torsoCaseSailor,
    gakuran: torsoCaseGakuran,
    cyber: torsoCaseCyber,
    tee: torsoCaseTee,
    worker: torsoCaseWorker,
    hero: torsoCaseHero,
    fisher: torsoCaseFisher,
    baker: torsoCaseBaker,
    digger: torsoCaseDigger,
    wizard: torsoCaseWizard,
    guard: torsoCaseGuard,
    cook: torsoCaseCook,
  };
  // one eye and its brow (s: -1 left, 1 right)
  const paintEye = (side: number) => {
    const eyeX = side < 0 ? faceX - 7 : faceX + 3; // eye: 4 px wide
    pixel(eyeX - (side < 0 ? 1 : 0), 9, brow, 5, 1);
    pixel(eyeX + (side < 0 ? 0 : 1), 8, brow, 3, 1); // brow, thicker at the inside
    pixel(eyeX - 1, 11, lid, 6, 1); // upper lid line
    pixel(eyeX, 12, "#f2eee8", 4, 2);
    pixel(eyeX + 1, 12, look.iris, 2, 2);
    pixel(eyeX + (side < 0 ? 2 : 1), 12, "#08060a", 1, 2); // white, iris, pupil
    pixel(eyeX + (side < 0 ? 1 : 2), 12, "#ffffff"); // catchlight
    pixel(eyeX, 14, tone(skin, 0.86), 4, 1); // under-eye
    if (look.lashes) {
      pixel(eyeX + (side < 0 ? -1 : 4), 10, lid);
    }
  };
  const paintMask = () => {
    pixel(faceX - 9, 15, "#eef0f3", 19, 9);
    pixel(faceX - 8, 18, "#cdd1d8", 17, 1);
    pixel(faceX - 8, 21, "#cdd1d8", 17, 1);
    pixel(faceX - 9, 23, "#d8dce2", 19, 1);
    pixel(faceX - 15, 15, "#c8ccd2", 6, 1);
    pixel(faceX + 10, 15, "#c8ccd2", 6, 1); // ear loops
  };
  const paintMouth = () => {
    const lip = look.lipstick ? "#c02838" : mix(skin, "#b04848", 0.35);
    pixel(faceX - 3, 20, tone(mix(skin, "#5a2020", 0.5), 0.9), 7, 1);
    pixel(faceX - 2, 21, lip, 5, 1); // mouth, lower lip
    pixel(faceX - 4, 20, tone(skin, 0.85));
    pixel(faceX + 4, 20, tone(skin, 0.85));
    pixel(faceX - 8, 16, mix(skin, "#ff7a7a", 0.15), 3, 2);
    pixel(faceX + 6, 16, mix(skin, "#ff7a7a", 0.15), 3, 2); // cheeks
    if (look.beard || look.moustache) {
      paintBeard();
    }
    if (look.stubble) {
      paintStubble();
    }
  };
  // a beard (round the chin and up the jaw) or a moustache
  const paintBeard = () => {
    const beardCol = look.beardCol || look.hair;
    if (look.beard) {
      paintBeardFill(beardCol);
    }
    for (let x = faceX - 5; x <= faceX + 5; x += 1) {
      pixel(
        x,
        19 - (Math.abs(x - faceX) > 3 ? 0 : 0),
        tone(beardCol, x % 2 ? 0.9 : 1.1)
      );
    }
    pixel(faceX - 5, 20, tone(beardCol, 0.85));
    pixel(faceX + 5, 20, tone(beardCol, 0.85));
  };
  const paintBeardFill = (beardCol: string) => {
    for (let y = 17; y < 25; y += 1) {
      for (let x = faceX - 9; x <= faceX + 9; x += 1) {
        if (beardGap(x, y)) {
          continue;
        }
        pixel(x, y, tone(beardCol, (x + y) % 3 ? 1 : 0.8));
      }
    }
  };
  const beardGap = (x: number, y: number) =>
    (y >= 20 && y <= 21 && Math.abs(x - faceX) < 4) ||
    Math.abs(x - faceX) > 9 - Math.max(0, y - 22) * 2;
  const paintStubble = () => {
    for (let i = 0; i < 40; i += 1) {
      const x = faceX - 8 + Math.trunc(rand() * 17),
        y = 19 + Math.trunc(rand() * 6);
      if (!(y >= 20 && y <= 21 && Math.abs(x - faceX) < 4)) {
        pixel(x, y, tone(skin, 0.72));
      }
    }
  };
  const paintHairCap = () => {
    let back = 24;
    if (look.hairStyle === "buzz") {
      back = 8;
    } else if (look.hairStyle === "short") {
      back = 18;
    }
    for (let x = 0; x < 64; x += 1) {
      const side = Math.abs((x + 0.5) / 64 - 0.5) * 2; // 0 front .. 1 back
      const rowEnd = hairRowEnd(look, x, side, back);
      const strand = [1, 0.84, 0.94, 0.9][x % 4];
      for (let y = 0; y < rowEnd; y += 1) {
        let shadeK = 1;
        if (y === 3 || y === 4) {
          shadeK = 1.45;
        } else if (y >= rowEnd - 1) {
          shadeK = 0.75;
        }
        pixel(x, y, tone(look.hair, strand * shadeK));
      }
    }
  };
  const hatKettle = () => {
    for (let x = 0; x < 16; x += 2) {
      block(REGIONS.hat[0] + x, REGIONS.hat[1] + 2, tone(look.hat, 1.25), 1, 9);
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 0.6), 16, 1);
    for (let x = 1; x < 16; x += 3) {
      block(REGIONS.hat[0] + x, REGIONS.hat[1] + 12.5, "#d8dce8", 0.5, 0.5);
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 14, tone(look.hat, 1.3), 16, 1);
  };
  const hatWizard = () => {
    for (let i = 0; i < 14; i += 1) {
      const x = REGIONS.hat[0] + ((i * 7) % 15),
        y = REGIONS.hat[1] + ((i * 5) % 11);
      block(x, y, "#e8ecff", 1, 0.5);
      block(x + 0.25, y - 0.25, "#e8ecff", 0.5, 1);
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 13, "#e0b040", 16, 1.5);
    block(REGIONS.hat[0], REGIONS.hat[1] + 13, "#ffe090", 16, 0.5);
  };
  const hatKnit = () => {
    for (let x = 0; x < 16; x += 1) {
      block(
        REGIONS.hat[0] + x,
        REGIONS.hat[1],
        tone(look.hat, x % 2 ? 0.78 : 1.08),
        0.5,
        16
      );
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 1.2), 16, 4);
    block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 0.7), 16, 0.5);
  };
  const hatHelmet = () => {
    block(REGIONS.hat[0] + 3.5, REGIONS.hat[1] + 8, "#1e2432", 9, 6);
    block(REGIONS.hat[0] + 4.5, REGIONS.hat[1] + 9, "#7aa8e0", 3, 1);
    block(REGIONS.hat[0], REGIONS.hat[1] + 3, "#f0f0f0", 16, 1);
    block(REGIONS.hat[0], REGIONS.hat[1] + 4, look.trim || "#d02a2a", 16, 0.5);
  };
  const paintHatDetail = () => {
    if (look.kettle) {
      hatKettle();
    } else if (look.wizardHat) {
      hatWizard();
    } else if (look.knit) {
      hatKnit();
    } else if (look.helmet) {
      hatHelmet();
    } else if (look.hatLogo) {
      block(mid(REGIONS.hat) - 2, REGIONS.hat[1] + 9, look.hatLogo, 4, 3);
    }
  };
  const suitTie = () => {
    for (let y = 1; y < 14; y += 1) {
      let w = 2;
      if (y > 11) {
        w = 1.5;
      }
      block(
        midX - w / 2,
        topY + y,
        y < 2 ? tone(look.tie, 0.75) : look.tie,
        w,
        1
      );
      if (y > 2 && y % 2 === 0) {
        block(midX - w / 2, topY + y, look.tie2, w, 0.5);
      }
    }
    block(midX - 0.5, topY + 13.5, tone(look.tie, 0.7), 1, 1);
  };
  const suitLapelEdges = () => {
    for (let y = 0; y < 11; y += 1) {
      const w = Math.max(0, 5 - Math.floor(y / 2));
      block(midX - w - 1, topY + y, tone(topCol, 1.25), 0.5, 1);
      block(midX + w + 0.5, topY + y, tone(topCol, 1.25), 0.5, 1);
      block(midX - w - 1.5, topY + y, tone(topCol, 0.62), 0.5, 1);
      block(midX + w + 1, topY + y, tone(topCol, 0.62), 0.5, 1);
    }
  };
  const hipsGown = () => {
    wrap(REGIONS.hips, look.bottom);
    for (let x = 0; x < 32; x += 2) {
      block(REGIONS.hips[0] + x, hipsY + 1, tone(look.bottom, 1.15), 1, 11);
      block(
        REGIONS.hips[0] + x + 1,
        hipsY + 1,
        tone(look.bottom, 0.8),
        0.5,
        11
      );
    }
    block(REGIONS.hips[0], hipsY, tone(look.bottom, 0.6), 32, 1);
    block(REGIONS.hips[0], hipsY + 11, tone(look.bottom, 0.6), 32, 1);
    if (look.kind === "wizard") {
      for (let i = 0; i < 20; i += 1) {
        const x = REGIONS.hips[0] + ((i * 13) % 31),
          y = hipsY + 1 + ((i * 5) % 9);
        block(x, y, "#e8ecff", 0.5, 0.5);
      }
      block(REGIONS.hips[0], hipsY + 10.5, "#e0b040", 32, 1.5);
      block(midX - 1.5, hipsY, "#e0b040", 3, 12);
    }
    if (look.kind === "baker") {
      block(midX - 6, hipsY, "#f2ead8", 12, 10);
      block(midX - 6, hipsY + 9.5, "#d8ccb4", 12, 0.5);
      block(REGIONS.hips[0], hipsY, "#f2ead8", 32, 0.75);
      for (let i = 0; i < 12; i += 1) {
        pixel(
          (midX - 5 + rand() * 10) * 2,
          (hipsY + 1 + rand() * 8) * 2,
          "#ffffff"
        );
      }
    }
  };
  const hipsGuard = () => {
    wrap(REGIONS.hips, "#8a8e9a");
    for (let y = 0; y < 12; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        if ((x + y) % 2 === 0) {
          block(REGIONS.hips[0] + x, hipsY + y, "#5a5e6a", 0.5, 0.5);
        }
      }
    }
    for (const [x0, w] of [
      [midX - 6, 12],
      [REGIONS.hips[0], 5],
      [REGIONS.hips[0] + 27, 5],
    ]) {
      block(x0, hipsY, topCol, w, 12);
      block(x0, hipsY + 11.5, "#e0b040", w, 0.5);
    }
    block(midX - 6, hipsY, "#e0b040", 0.5, 12);
    block(midX + 5.5, hipsY, "#e0b040", 0.5, 12);
  };
  const hipsCoat = () => {
    wrap(REGIONS.hips, topCol);
    block(midX - 4, hipsY, tone(topCol, 1.12), 4, 12);
    block(midX - 4.5, hipsY, tone(topCol, 0.55), 0.5, 12);
    block(REGIONS.hips[0], hipsY, tone(topCol, 0.5), 0.5, 12);
    block(REGIONS.hips[0] + 31.5, hipsY, tone(topCol, 0.5), 0.5, 12);
  };
  const hipsSkirt = () => {
    wrap(REGIONS.hips, look.bottom);
    for (let x = 0; x < 32; x += 2) {
      block(REGIONS.hips[0] + x, hipsY + 2, tone(look.bottom, 1.15), 1, 10);
      block(
        REGIONS.hips[0] + x + 1,
        hipsY + 2,
        tone(look.bottom, 0.78),
        0.5,
        10
      );
    }
    if (look.kind === "sailor") {
      block(REGIONS.hips[0], hipsY, "#1a2040", 32, 2);
    } else {
      block(REGIONS.hips[0], hipsY, tone(look.bottom, 0.7), 32, 1);
    }
  };
  const hipsTrousers = () => {
    wrap(REGIONS.hips, look.bottom);
    block(REGIONS.hips[0], hipsY, "#16141a", 32, 1.5);
    block(midX - 1.25, hipsY - 0.25, "#b8b8c0", 2.5, 2);
    block(midX - 0.75, hipsY + 0.25, "#16141a", 1.5, 1);
    block(midX - 0.25, hipsY + 2, tone(look.bottom, 0.6), 0.5, 9);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) {
        block(
          midX + side * (7 + i * 0.7),
          hipsY + 2 + i,
          tone(look.bottom, 0.65),
          0.5,
          0.5
        ); // pocket curves
      }
    }
  };
  const forearmDetail = () => {
    for (let i = 0; i < 3; i += 1) {
      block(
        foreX + 5 + i * 2,
        foreY + 0.5 + i * 0.5,
        tone(topCol, 0.72),
        1.5,
        0.5
      ); // elbow creases
    }
    block(foreX, foreY + 11, tone(topCol, 0.62), 16, 1);
    block(foreX + 6, foreY + 11.25, "#c8c8d0", 0.5, 0.5);
    if (
      look.kind === "suit" ||
      look.kind === "officeLady" ||
      look.kind === "gakuran"
    ) {
      block(foreX, foreY + 12, "#ececf0", 16, 1);
    }
    if (look.kind === "hoodie" || look.kind === "puffer") {
      for (let x = 0; x < 16; x += 1) {
        block(foreX + x, foreY + 11, tone(topCol, x % 2 ? 0.6 : 0.8), 1, 1.5);
      }
    }
    if (look.kind === "cyber") {
      block(foreX, foreY + 10, look.trim, 16, 0.5);
    }
  };
  const mailSleeves = () => {
    for (const reg of [REGIONS.upper, REGIONS.fore]) {
      const rows = reg === REGIONS.fore ? 12 : reg[3];
      block(reg[0], reg[1], "#8a8e9a", 16, rows);
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          if ((x + y) % 2 === 0) {
            block(reg[0] + x, reg[1] + y, "#5a5e6a", 0.5, 0.5);
          }
        }
      }
    }
  };
  const headBase = () => {
    // ----- head: skin, face, hair (real-pixel coordinates; the face is centred on x = 32) -----
    wrap(REGIONS.head, look.skin, { top: 0.04, bot: 0.12, noise: 0.025 });
    const faceX = 32,
      { skin } = look,
      skD = tone(skin, 0.8),
      brow = tone(look.hair, 0.55),
      lid = "#1a1214";
    return { X: faceX, sk: skin, skD, brow, lid };
  };
  const { X: faceX, sk: skin, skD, brow, lid } = headBase();
  const headFace = () => {
    pixel(faceX - 1, 12, tone(skin, 1.08), 1, 4); // nose bridge highlight
    pixel(faceX + 1, 14, skD, 2, 3);
    pixel(faceX - 2, 16, tone(skin, 0.86), 1, 1); // nose side shadow
    pixel(faceX - 2, 17, tone(skin, 0.62));
    pixel(faceX + 2, 17, tone(skin, 0.62));
    pixel(faceX - 1, 17, tone(skin, 0.9), 3, 1); // nostrils
    for (const side of [-1, 1]) {
      paintEye(side);
    }
  };
  headFace();
  const headMouth = () => {
    if (look.mask) {
      paintMask();
    } else {
      paintMouth();
    }
  };
  headMouth();
  const headEars = () => {
    pixel(faceX - 6, 23, tone(skin, 0.88), 13, 1); // under the chin
    for (const earX of [16, 47]) {
      pixel(earX - 1, 11, skD, 2, 7);
      pixel(earX - (earX < 32 ? 0 : 1), 13, tone(skin, 0.66), 1, 3);
    } // ears
    if (look.glasses) {
      g.strokeStyle = "#141418";
      g.lineWidth = 0.5;
      for (const lensX of [faceX - 8, faceX + 2]) {
        g.strokeRect((lensX + 0.5) / 2, 10.25 / 2 + 0.125, 2.75, 2);
      }
      pixel(faceX - 2, 11, "#141418", 4, 1);
    }
  };
  headEars();
  const hairPaint = () => {
    // hair painted onto the head: crown, sides and back, with a sheen band and strands
    paintHairCap();
    if (look.band) {
      pixel(0, 6, "#f2f2f0", 64, 3);
      pixel(faceX - 2, 6, "#c02020", 4, 3);
    }
  };
  hairPaint();
  const hairShell = () => {
    // hair shell (bob, long, tail, bun), hood, hats
    wrap(REGIONS.hair, look.hair, { top: 0.15, bot: 0.25, noise: 0.03 });
    for (let x = 0; x < 64; x += 1) {
      const sheen = [1, 0.82, 0.95, 0.88][x % 4];
      pixel(x, 104, tone(look.hair, sheen * 1.4), 1, 3);
      for (let y = 107; y < 128; y += 1) {
        if ((x + y) % 7 === 0) {
          pixel(x, y, tone(look.hair, 0.7));
        }
      }
    }
    if (look.hood) {
      const hoodCol = look.hoodCol || look.top;
      wrap(REGIONS.hair, hoodCol, { top: 0.1, bot: 0.3 });
      block(REGIONS.hair[0], REGIONS.hair[1] + 10, tone(hoodCol, 0.6), 32, 2);
      block(REGIONS.hair[0], REGIONS.hair[1], tone(hoodCol, 1.15), 32, 1);
    }
  };
  hairShell();
  const hat = () => {
    wrap(REGIONS.hat, look.hat || "#1a1a1a", { top: 0.2, bot: 0.1 });
    paintHatDetail();
  };
  hat();
  const collar = () => {
    // ----- collar (shirt collar, standing collar, or a hood lying on the back) -----
    wrap(REGIONS.collar, look.collarCol || look.top, { top: 0.15, bot: 0.15 });
    block(
      REGIONS.collar[0],
      REGIONS.collar[1] + 7,
      tone(look.collarCol || look.top, 0.6),
      32,
      1
    );
    if (look.kind === "gakuran") {
      block(REGIONS.collar[0], REGIONS.collar[1], "#f0f0f0", 32, 0.5);
    }
    if (look.kind === "cyber") {
      block(REGIONS.collar[0], REGIONS.collar[1] + 1, look.trim, 32, 0.5);
    }
    if (look.kind === "hoodie") {
      block(REGIONS.collar[0], REGIONS.collar[1], tone(look.top, 0.55), 32, 3);
    }
  };
  collar();
  const torso = () => {
    // ----- torso -----
    wrap(REGIONS.torso, look.top);
    const midX = mid(REGIONS.torso);
    const [, topY] = REGIONS.torso;
    const topCol = look.top;
    for (let i = 0; i < 5; i += 1) {
      const x = REGIONS.torso[0] + 2 + rand() * 28,
        y = topY + 4 + rand() * 16;
      block(x, y, tone(topCol, 0.78), 0.5, 1.5);
      block(x + 0.5, y + 1.5, tone(topCol, 0.85), 0.5, 1);
    } // folds
    block(REGIONS.torso[0], topY + 23, tone(topCol, 0.6), 32, 1); // hem
    const button = (x: number, y: number, color = "#141016") => {
      block(x, y, color, 1, 1);
      pixel(x * 2, y * 2, "#c8c8d0");
    };
    return { tx: midX, ty: topY, T: topCol, button };
  };
  const { tx: midX, ty: topY, T: topCol, button } = torso();
  const torsoPaint = () => {
    torsoByKind[look.kind]?.();
  };
  torsoPaint();
  const hipsBase = () => {
    // ----- hips: belt and trousers, pleated skirt, or the coat's tails -----
    const [, hipsY] = REGIONS.hips;
    return { hy: hipsY };
  };
  const { hy: hipsY } = hipsBase();
  const hips = () => {
    if (look.hips === "gown") {
      hipsGown();
    } else if (look.kind === "guard") {
      hipsGuard();
    } else if (look.hips === "coat") {
      hipsCoat();
    } else if (look.hips === "skirt") {
      hipsSkirt();
    } else {
      hipsTrousers();
    }
    if (look.kind === "digger") {
      block(midX - 7, hipsY, "#3e2a1c", 14, 11);
      for (let i = 0; i < 10; i += 1) {
        block(
          midX - 6 + rand() * 12,
          hipsY + 4 + rand() * 7,
          "#6a4a30",
          1,
          0.5
        );
      }
    }
    if (look.kind === "fisher") {
      block(REGIONS.hips[0], hipsY, tone(topCol, 0.75), 32, 0.5);
    }
    if (look.kind === "cook") {
      block(REGIONS.hips[0], hipsY, "#1a2a6a", 32, 12);
      block(REGIONS.hips[0] + 4, hipsY, "#ececec", 0.5, 6);
    }
  };
  hips();
  const arms = () => {
    // ----- arms: sleeve, elbow folds, cuff, hand with fingers -----
    const sleeve = look.short ? look.skin : topCol;
    wrap(REGIONS.upper, sleeve);
    wrap(REGIONS.fore, sleeve);
    if (look.short) {
      block(REGIONS.upper[0], REGIONS.upper[1], topCol, 16, 5);
      block(
        REGIONS.upper[0],
        REGIONS.upper[1] + 4.5,
        tone(topCol, 0.65),
        16,
        0.5
      );
    }
    const [foreX, foreY] = REGIONS.fore;
    return { fx0: foreX, fy: foreY };
  };
  const { fx0: foreX, fy: foreY } = arms();
  const forearm = () => {
    if (!look.short) {
      forearmDetail();
    }
  };
  forearm();
  const hands = () => {
    if (look.watch) {
      block(foreX + 4, foreY + 10, "#1a1a1e", 8, 1);
      block(foreX + 7, foreY + 10, "#c8c8d0", 2, 1);
    }
    block(foreX, foreY + 13, look.skin, 16, 5);
    for (let x = 0; x < 32; x += 3) {
      pixel(foreX * 2 + x, (foreY + 15.5) * 2, tone(look.skin, 0.72), 1, 5); // fingers
    }
    pixel(foreX * 2, (foreY + 14.5) * 2, tone(look.skin, 1.08), 32, 1); // knuckles
    if (look.gloves) {
      block(foreX, foreY + 12, "#1a1a1a", 16, 6);
    }
    if (look.mail) {
      mailSleeves();
    }
    if (look.mail) {
      block(foreX, foreY + 11, "#4a3020", 16, 7);
      block(foreX, foreY + 11, "#6a4a30", 16, 0.5);
    }
  };
  hands();
  const armsKind = () => {
    if (look.kind === "baker") {
      block(foreX, foreY + 3, look.skin, 16, 10);
      block(foreX, foreY + 2, tone(topCol, 0.85), 16, 1.5);
    }
    if (look.kind === "wizard") {
      block(foreX, foreY + 9.5, "#e0b040", 16, 2);
      block(foreX, foreY + 9.5, "#ffe090", 16, 0.5);
    }
    if (look.kind === "worker") {
      block(REGIONS.upper[0], REGIONS.upper[1], topCol, 16, 3);
    }
  };
  armsKind();
  const legs = () => {
    // ----- legs: trouser crease, knee folds, hem; socks or tights; shoes with soles and laces -----
    let legCol = look.bottom;
    if (look.legs === "tights") {
      legCol = look.tights;
    } else if (look.legs === "socks") {
      legCol = look.skin;
    }
    wrap(REGIONS.thigh, legCol);
    wrap(REGIONS.shin, legCol);
    const legMidX = mid(REGIONS.thigh);
    if (look.legs === "socks") {
      block(REGIONS.shin[0], REGIONS.shin[1] + 3, "#f0f0ec", 16, 10);
      block(REGIONS.shin[0], REGIONS.shin[1] + 3, "#d8d8d4", 16, 0.5);
    }
    if (!look.legs) {
      block(legMidX - 0.25, REGIONS.thigh[1] + 1, tone(legCol, 1.2), 0.5, 13);
      block(legMidX - 0.25, REGIONS.shin[1], tone(legCol, 1.2), 0.5, 12); // crease
      for (let i = 0; i < 3; i += 1) {
        block(
          legMidX - 3 + i * 2,
          REGIONS.shin[1] + 0.5 + (i % 2) * 0.5,
          tone(legCol, 0.72),
          1.5,
          0.5
        ); // knee folds
      }
      block(REGIONS.shin[0], REGIONS.shin[1] + 12, tone(legCol, 0.65), 16, 1); // hem
    }
    const shoeY = REGIONS.shin[1] + 13,
      { shoe } = look;
    block(REGIONS.shin[0], shoeY, shoe, 16, 5);
    block(REGIONS.shin[0], shoeY, tone(shoe, 1.35), 16, 0.5);
    block(REGIONS.shin[0] + 6, shoeY + 2.5, tone(shoe, 1.5), 4, 1); // toe cap shine
    if (look.sneaker) {
      block(REGIONS.shin[0], shoeY + 3.5, "#f4f4f0", 16, 1.5);
      block(REGIONS.shin[0], shoeY + 4.5, "#b8b8b4", 16, 0.5);
      for (let i = 0; i < 3; i += 1) {
        pixel(
          REGIONS.shin[0] * 2 + 13,
          (shoeY + 0.5) * 2 + i * 2,
          "#f0f0f0",
          6,
          1
        );
      } // laces
      block(REGIONS.shin[0] + 2, shoeY + 2, look.swoosh, 3, 0.5);
      block(REGIONS.shin[0] + 11, shoeY + 2, look.swoosh, 3, 0.5);
    } else {
      block(REGIONS.shin[0], shoeY + 4.5, "#0e0c0c", 16, 0.5);
    }
  };
  legs();
  const bagPatch = () => {
    // ----- bag -----
    const bag = look.bag || "#2a2a2a";
    wrap(REGIONS.bag, bag, { top: 0.2, bot: 0.2 });
    block(REGIONS.bag[0] + 2, REGIONS.bag[1] + 2, tone(bag, 0.6), 12, 0.5);
    block(REGIONS.bag[0] + 7, REGIONS.bag[1] + 2, "#c8c8d0", 2, 1.5);
    if (look.bagLogo) {
      block(REGIONS.bag[0] + 5, REGIONS.bag[1] + 7, look.bagLogo, 6, 4);
    }
  };
  bagPatch();
  const shading = () => {
    // shading pass at full resolution: front lit, back in shadow, a little cloth grain
    g.setTransform(1, 0, 0, 1, 0, 0);
    const image = g.getImageData(0, 0, TEX, TEX),
      { data } = image;
    for (const [reg, params] of shadeRegs) {
      const x0 = reg[0] * 2,
        y0 = reg[1] * 2,
        w = reg[2] * 2,
        h = reg[3] * 2;
      for (let y = 0; y < h; y += 1) {
        const rowLight =
          1 + params.top * (1 - y / (h - 1)) - params.bot * (y / (h - 1));
        for (let x = 0; x < w; x += 1) {
          const light =
            (0.78 + 0.22 * Math.cos(((x + 0.5) / w - 0.5) * 2 * Math.PI)) *
            rowLight *
            (1 + (rand() - 0.5) * 2 * params.noise);
          const i = ((y0 + y) * TEX + x0 + x) * 4;
          data[i] = Math.min(255, data[i] * light);
          data[i + 1] = Math.min(255, data[i + 1] * light);
          data[i + 2] = Math.min(255, data[i + 2] * light);
        }
      }
    }
    g.putImageData(image, 0, 0);
  };
  shading();
}

interface PersonOpts {
  outfit?: string;
  umb?: "clear" | "color" | "none";
  phone?: boolean;
  smoke?: boolean;
  seed?: number;
  hairStyle?: string;
  female?: boolean;
  top?: string | string[];
  mask?: boolean;
  hood?: boolean;
  helmet?: boolean;
  bag?: boolean;
  backpack?: boolean;
  noBag?: boolean;
  seated?: boolean;
  page?: string;
  amb?: number;
  sunK?: { value: number };
  headScale?: number;
  look?: Partial<PersonLook>;
}

/** A person's look as rolled from the seed and the outfit, plus the extras only a named person's overrides set. */
interface RolledLook {
  kind: string;
  top: string;
  skin: string;
  hair: string;
  shoe: string;
  bottom: string;
  inner?: string;
  tie: string;
  hips: string;
  legs?: string;
  tights: string;
  short?: boolean;
  trim: string;
  print: string | null;
  band?: boolean;
  sneaker: boolean;
  mask: boolean;
  glasses: boolean;
  hood?: boolean;
  helmet?: boolean;
  hat: string;
  bag: string;
  iris: string;
  lashes: boolean;
  lipstick: boolean;
  stubble: boolean;
  pocketSq: string | null;
  necklace: boolean;
  watch: boolean;
  swoosh: string;
  beard?: boolean;
  moustache?: boolean;
  beardCol?: string;
  longBeard?: boolean;
  hoodCol?: string;
  collarCol?: string;
  kettle?: boolean;
  mail?: boolean;
  gloves?: boolean;
  bagLogo?: string;
  hatLogo?: string;
}

/** The finished look: the rolled one with its derived parts (tie stripe, hair style, fringe, hat kind). */
interface PersonLook extends RolledLook {
  tie2: string;
  hairStyle: string;
  fringe: boolean;
  knit: boolean;
  wizardHat: boolean;
}

/** Picks one entry of a palette at random (a lone colour is returned as is). */
type Picker = (a: string | string[]) => string;

// build one person. o: { outfit, umb: 'clear'|'color'|'none', phone, smoke, seed, hairStyle, ... }
// the random part of a person's look: skin, hair, clothes colours, accessories (the r() calls run in this order)
function rollLook(
  opts: PersonOpts,
  rand: Rng,
  pick: Picker,
  kind: string,
  outfit: Outfit,
  top: string,
  female: boolean
): RolledLook {
  return {
    kind,
    top,
    skin: pick(SKIN),
    hair: pick(outfit.young ? HAIR.slice(0, 5) : HAIR),
    shoe: pick(outfit.shoe),
    bottom: outfit.bottom === "same" ? top : pick(outfit.bottom),
    inner: outfit.inner,
    tie: pick(["#8a1a2a", "#1a2a6a", "#2a2a2a", "#6a4a1a"]),
    hips: outfit.hips,
    legs: outfit.legs,
    tights: pick(["#1a1418", "#3a2e2a", "#c8a890"]),
    short: outfit.short,
    trim: pick(outfit.trim || ["#fff"]),
    print:
      rand() < 0.6 ? pick(["#ff3ab0", "#3affe8", "#ffd23a", "#ffffff"]) : null,
    band: outfit.band,
    sneaker: kind === "hoodie" || kind === "tee" || kind === "puffer",
    mask: opts.mask ?? rand() < 0.28,
    glasses: rand() < 0.2,
    hood: outfit.hood && (opts.hood ?? rand() < 0.35),
    helmet: opts.helmet,
    hat: opts.helmet
      ? pick(["#e8e8e8", "#d02a2a", "#1a1a1a"])
      : pick(["#1a1a1a", "#2a3a6a", "#c8c0b0", "#8a2a2a"]),
    bag: pick(["#1a1a1a", "#5a3a22", "#c8c0b0", "#2a2a3a"]),
    iris: pick(["#3a2418", "#2a1c14", "#4a3424", "#2a3a4a"]),
    lashes: female,
    lipstick: female && rand() < 0.4,
    stubble: !(female || outfit.young) && rand() < 0.3,
    pocketSq: rand() < 0.4 ? pick(["#f0f0f0", "#c02a3a", "#2a6ac0"]) : null,
    necklace: rand() < 0.4,
    watch: rand() < 0.35,
    swoosh: pick(["#c02a2a", "#2a5ad0", "#1a1a1a", "#e8a020"]),
  };
}

// the look's derived parts: the tie's stripe, collar colour, hair style, whether a knit cap or wizard hat is worn
function finishLook(
  look: RolledLook & Partial<PersonLook>,
  opts: PersonOpts,
  rand: Rng,
  pick: Picker,
  kind: string,
  outfit: Outfit,
  top: string,
  female: boolean
): asserts look is PersonLook {
  Object.assign(look, opts.look || {});
  look.tie2 = shade(look.tie, 1.7);
  let collarCol: string | undefined = top;
  if (opts.look?.collarCol) {
    ({ collarCol } = opts.look);
  } else if (kind === "suit" || kind === "officeLady") {
    collarCol = outfit.inner;
  } else if (kind === "hero") {
    collarCol = "#ef7a2a";
  }
  look.collarCol = collarCol;
  const styles = female
    ? ["bob", "long", "tail", "bun", "short"]
    : ["short", "short", "buzz", "short", "cap"];
  look.hairStyle = opts.hairStyle || look.hairStyle || pick(styles);
  look.fringe =
    opts.look?.fringe ?? (look.hairStyle !== "buzz" && rand() < 0.6);
  if (look.hood || opts.helmet) {
    look.hairStyle = "short";
  }
  look.knit = look.hairStyle === "knit";
  look.wizardHat = look.hairStyle === "wizard";
}

// the look pipeline, split out of makePerson so the bake can run it
// without a scene: same seed, same rng call order, same pixels out
function deriveLook(seed: number, opts: PersonOpts) {
  const rand = rng(seed * 7919 + 13);
  const pick: Picker = (a) =>
    Array.isArray(a) ? a[Math.trunc(rand() * a.length)] : a;
  const kind = opts.outfit || pick(STREET_OUTFITS);
  const outfit = OUTFITS[kind];
  const top = pick(opts.top || outfit.top);
  const femaleRoll = rand();
  const female =
    opts.female ??
    (kind === "officeLady" ||
      kind === "sailor" ||
      (kind !== "suit" &&
        kind !== "gakuran" &&
        kind !== "worker" &&
        femaleRoll < 0.45));
  const look = rollLook(opts, rand, pick, kind, outfit, top, female);
  finishLook(look, opts, rand, pick, kind, outfit, top, female);
  return { r: rand, kind, F: outfit, female, look };
}

/** A built person: the rig's joints, its walk state, and the poses held over the walk cycle. */
export interface Person {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  /** [upper, lower] per leg and per arm */
  legs: THREE.Group[][];
  arms: THREE.Group[][];
  umb: THREE.Group | null;
  phase: number;
  scale: number;
  /** arm poses that override the swing, keyed `arm0` / `arm1`: [upper, lower] rotations */
  fixed: Record<string, number[]>;
  seed: number;
  stride: number;
  seated?: boolean;
  tip?: THREE.Mesh;
  smoker?: boolean;
  wave?: boolean;
  cook?: boolean;
  /** extra head turn while standing still */
  look?: number;
}

export function makePerson(
  parent: THREE.Scene,
  seed: number,
  opts: PersonOpts = {}
): Person {
  const { r: rand, kind, F: outfit, female, look } = deriveLook(seed, opts);
  // named people (the page option) take their texture from the sprite
  // register when the files served one — the bake proves those bytes are
  // the canvas's. The paint always runs, so r advances exactly as it
  // always did and the rest of the body never notices the swap.
  const painted = paint(look, rand);
  const tex =
    opts.page && spriteIsBaked(opts.page) ? spriteTex(opts.page) : painted;
  const bodyMat = mat({ map: tex, amb: opts.amb ?? 0.22, sunK: opts.sunK });
  const doubleMat = mat({
    map: tex,
    side: THREE.DoubleSide,
    amb: opts.amb ?? 0.22,
    sunK: opts.sunK,
  });

  const rig = () => {
    const root = new THREE.Group();
    const scale =
      (female ? 0.92 : 0.98) *
      (outfit.young ? 0.96 : 1) *
      (0.95 + rand() * 0.08);
    root.scale.setScalar(scale);
    const body = new THREE.Group();
    root.add(body); // bob and sway
    const hips = new THREE.Group();
    hips.position.y = 0.94;
    body.add(hips);
    let hipsGeo: GeoName = "hips";
    if (look.hips === "coat") {
      hipsGeo = "coat";
    } else if (look.hips === "skirt") {
      hipsGeo = "skirt";
    } else if (look.hips === "gown") {
      hipsGeo = "gown";
    }
    hips.add(
      new THREE.Mesh(GEO[hipsGeo], look.hips === "pants" ? bodyMat : doubleMat)
    );
    const torso = new THREE.Group();
    torso.position.y = 0.07;
    hips.add(torso);
    torso.add(new THREE.Mesh(GEO[outfit.torso], bodyMat));
    const head = new THREE.Group();
    head.position.y = 0.48;
    torso.add(head);
    head.scale.setScalar(opts.headScale ?? 1.1); // a slightly big head reads better at this size
    head.add(new THREE.Mesh(GEO.head, bodyMat));
    return { root, scale, body, hips, torso, head };
  };
  const { root, scale, body, hips, torso, head } = rig();
  const collarGeo = () => {
    const collarByKind: Record<string, GeoName | null> = {
      suit: "collarOpen",
      officeLady: "collarOpen",
      trench: "collarOpen",
      gakuran: "collarStand",
      puffer: "collarStand",
      rider: "collarStand",
      cyber: "collarStand",
      cook: "collarStand",
      worker: "collarStand",
      hoodie: look.hood ? null : "hoodDown",
      hero: "collarStand",
      fisher: "collarStand",
      baker: look.hood ? null : "collarStand",
      peasant: "collarStand",
      guard: "collarStand",
      robe: look.hood ? null : "hoodDown",
      digger: look.hood ? null : "hoodDown",
      wizard: null,
    };
    const collar = collarByKind[kind];
    if (collar) {
      torso.add(new THREE.Mesh(GEO[collar], doubleMat));
    }
  };
  collarGeo();
  const hairGeo = () => {
    const style = look.hairStyle;
    if (look.hood) {
      head.add(new THREE.Mesh(GEO.hood, doubleMat));
    } else if (opts.helmet) {
      if (look.kettle) {
        head.add(new THREE.Mesh(GEO.kettle, bodyMat));
        head.add(new THREE.Mesh(GEO.kettleBrim, bodyMat));
      } else {
        head.add(new THREE.Mesh(GEO.helmet, bodyMat));
      }
    } else if (style === "bob" || style === "long") {
      head.add(new THREE.Mesh(GEO[style], doubleMat));
    } else if (style === "tail") {
      head.add(new THREE.Mesh(GEO.bob, doubleMat));
      const tail = new THREE.Mesh(GEO.tail, bodyMat);
      tail.position.set(0, 0.2, -0.12);
      tail.rotation.x = 0.35;
      head.add(tail);
    } else if (style === "bun") {
      head.add(new THREE.Mesh(GEO.bob, doubleMat));
      const bun = new THREE.Mesh(GEO.bun, bodyMat);
      bun.position.set(0, 0.25, -0.08);
      head.add(bun);
    } else if (style === "cap") {
      head.add(new THREE.Mesh(GEO.cap, bodyMat));
      head.add(new THREE.Mesh(GEO.brim, bodyMat));
    } else if (style === "knit") {
      head.add(new THREE.Mesh(GEO.cap, bodyMat)); // a knitted cap: no peak
    } else if (style === "wizard") {
      head.add(new THREE.Mesh(GEO.wizHat, doubleMat));
      head.add(new THREE.Mesh(GEO.wizBrim, bodyMat));
    }
    if (look.longBeard) {
      head.add(new THREE.Mesh(GEO.longBeard, bodyMat));
    }
  };
  hairGeo();
  const limbs = () => {
    const limb = (
      limbParent: THREE.Group<THREE.Object3DEventMap>,
      x: number,
      y: number,
      geoA: GeoName,
      geoB: GeoName,
      lenA: number
    ) => {
      const upper = new THREE.Group();
      upper.position.set(x, y, 0);
      limbParent.add(upper);
      upper.add(new THREE.Mesh(GEO[geoA], bodyMat));
      const lower = new THREE.Group();
      lower.position.y = -lenA;
      upper.add(lower);
      lower.add(new THREE.Mesh(GEO[geoB], bodyMat));
      return [upper, lower];
    };
    const legs = [-1, 1].map((side) =>
      limb(hips, 0.09 * side, -0.02, "thigh", "shin", 0.42)
    );
    let shoulderX = 0.188;
    if (outfit.torso === "puffer") {
      shoulderX = 0.215;
    } else if (outfit.torso === "slim") {
      shoulderX = 0.175;
    }
    const arms = [-1, 1].map((side) => {
      const [a, b] = limb(
        torso,
        shoulderX * side,
        0.4,
        "upper",
        side < 0 ? "foreL" : "foreR",
        0.28
      );
      a.rotation.z = -0.07 * side;
      return [a, b];
    });
    return { legs, arms };
  };
  const { legs, arms } = limbs();
  const bags = () => {
    // bags
    const bagR = rand();
    if (opts.bag !== false && !opts.seated) {
      if (opts.backpack || (!opts.noBag && bagR < 0.18)) {
        const bag = new THREE.Mesh(GEO.backpack, bodyMat);
        bag.position.set(0, 0.25, -0.18);
        torso.add(bag);
      } else if (opts.noBag) {
        /* none */
      } else if (bagR < 0.38) {
        const bag = new THREE.Mesh(GEO.shoulderBag, bodyMat);
        bag.position.set(-0.22, -0.08, 0.0);
        hips.add(bag);
      } else if (bagR < 0.48) {
        const bag = new THREE.Mesh(GEO.shopBag, bodyMat);
        bag.position.set(0, -0.33, 0.02);
        arms[0][1].add(bag);
      }
    }
  };
  bags();
  const umbrella = () => {
    // umbrella in the right hand (held in front of the chest)
    let umbKind = opts.umb;
    if (!umbKind) {
      if (rand() < 0.55) {
        umbKind = "clear";
      } else if (rand() < 0.72) {
        umbKind = "color";
      } else {
        umbKind = "none";
      }
    }
    let stride = 0.7;
    if (look.hips === "pants") {
      stride = 1;
    } else if (look.hips === "gown") {
      stride = 0.55;
    }
    const person: Person = {
      root,
      body,
      hips,
      torso,
      head,
      legs,
      arms,
      umb: null,
      phase: rand() * 6.28,
      scale,
      fixed: {},
      seed,
      stride,
    };
    return { umbKind, p: person };
  };
  const { umbKind, p: person } = umbrella();
  const umbUse = () => {
    if (umbKind !== "none" && !look.hood) {
      const umb = new THREE.Group();
      umb.position.set(0.15, 0.06, 0.3);
      torso.add(umb);
      const canopyMat =
        umbKind === "clear"
          ? clearUmb()
          : mat({
              map: umbTex(Math.trunc(rand() * UMB_COLORS.length)),
              side: THREE.DoubleSide,
            });
      const stick = new THREE.Mesh(GEO.stick, STICK);
      stick.position.y = 0.4;
      umb.add(stick);
      const canopy = new THREE.Mesh(GEO.canopy, canopyMat);
      canopy.position.y = 0.95;
      umb.add(canopy);
      person.umb = umb;
      person.fixed.arm1 = [-0.2, -1.35];
    }
  };
  umbUse();
  const phone = () => {
    if (opts.phone) {
      person.fixed.arm0 = [-0.35, -2.0];
      arms[0][0].rotation.z = 0.35;
      const handset = new THREE.Mesh(GEO.phone, PHONE);
      handset.position.set(0.0, -0.33, 0.03);
      arms[0][1].add(handset);
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.03, 0.06),
        PHONE_GLOW
      );
      glow.position.set(0, -0.33, 0.04);
      glow.rotation.x = 0.0;
      arms[0][1].add(glow);
    }
  };
  phone();
  const smoke = () => {
    if (opts.smoke) {
      const tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.02, 0.02),
        mat({ color: "#ff7a2a", unlit: true, intensity: 2 })
      );
      tip.position.set(0, -0.34, 0.03);
      arms[0][1].add(tip);
      person.tip = tip;
      person.smoker = true;
    }
  };
  smoke();
  parent.add(root);
  return person;
}

// the named people of Hollowmere: who exists and how they look is
// content, so it lives in data (roadmap 3d), and the bake ships each
// page as a PNG (registered below; sites add only what runtime owns —
// the sun factor where they stand, and where they stand). The ghost is
// here too: the keep paints her like the rest and re-dresses her
// materials after.
export interface PersonSite {
  name: string;
  seed: number;
  o: PersonOpts;
}
export const VILLAGERS: PersonSite[] = [
  {
    name: "baker",
    seed: 31,
    o: {
      outfit: "baker",
      hood: true,
      umb: "none",
      noBag: true,
      female: true,
      hairStyle: "bun",
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        hair: "#5a3018",
        skin: "#e0b896",
        hoodCol: "#f2eadc",
        lipstick: false,
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "fisher",
    seed: 58,
    o: {
      outfit: "fisher",
      umb: "none",
      noBag: true,
      female: false,
      hairStyle: "knit",
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        stubble: false,
        beard: true,
        beardCol: "#d8d0c6",
        hat: "#9a3a2a",
        hair: "#c8c0b6",
        skin: "#c89a78",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "digger",
    seed: 77,
    o: {
      outfit: "digger",
      hood: true,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        stubble: true,
        skin: "#b8987a",
        hair: "#4a4038",
        hoodCol: "#3a3026",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "warden",
    seed: 91,
    o: {
      outfit: "guard",
      helmet: true,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        stubble: true,
        moustache: true,
        beardCol: "#5a3a24",
        hair: "#5a3a24",
        skin: "#c8a080",
        hat: "#a0a6b2",
        kettle: true,
        mail: true,
        collarCol: "#8a8e9a",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "wizard",
    seed: 222,
    o: {
      outfit: "wizard",
      umb: "none",
      noBag: true,
      female: false,
      hairStyle: "wizard",
      mask: false,
      amb: 0.55,
      headScale: 1.12,
      look: {
        glasses: false,
        stubble: false,
        beard: true,
        beardCol: "#eceff4",
        longBeard: true,
        hair: "#eceff4",
        hat: "#3a2a7e",
        skin: "#e2c2a2",
        iris: "#2a4a8a",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "ghost",
    seed: 13,
    o: {
      outfit: "robe",
      hood: false,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.5,
      look: {
        glasses: false,
        stubble: false,
        hair: "#e8ecf4",
        skin: "#dce6f4",
        necklace: false,
        watch: false,
      },
    },
  },
];
export function villager(name: string): PersonSite {
  const site = VILLAGERS.find((p) => p.name === name);
  if (!site) {
    throw new Error(`villager: no such person "${name}"`);
  }
  return site;
}
// pages registered for the bake: the site's own look pipeline run from
// the table, so the file carries exactly the pixels the site would paint
for (const site of VILLAGERS) {
  defineSprite(
    `person-${site.name}`,
    TEX,
    TEX,
    (g) => {
      const derived = deriveLook(site.seed, site.o);
      paintPerson(g, derived.look, derived.r);
    },
    true
  );
}

// umbrella canopy paints: a 16×8 strip of ribs with a crown band and a
// fold line. Registered sprites (roadmap 3d): the bake writes PNGs, and
// these sites ask the register by name — spriteTex hands out the file's
// texture once boot has served it, and paints otherwise. Asked lazily,
// inside the first umbrellas an adult raises, so the manifest load always
// wins the race; the colour index still draws the same r() call.
const paintUmbrella = (g: CanvasRenderingContext2D, color: string) => {
  g.fillStyle = color;
  g.fillRect(0, 0, 16, 8);
  for (let x = 0; x < 16; x += 2) {
    g.fillStyle = shade(color, 0.7);
    g.fillRect(x, 0, 1, 8);
  }
  g.fillStyle = shade(color, 1.4);
  g.fillRect(0, 0, 16, 2);
  g.fillStyle = shade(color, 0.5);
  g.fillRect(0, 7, 16, 1);
};
const paintUmbrellaClear = (g: CanvasRenderingContext2D) => {
  g.fillStyle = "#c8d4f0";
  g.fillRect(0, 0, 16, 8);
  g.fillStyle = "#ffffff";
  for (let x = 0; x < 16; x += 2) {
    g.fillRect(x, 0, 1, 8);
  }
  g.fillRect(0, 7, 16, 1);
};
const UMB_COLORS = [
  "#1a1a20",
  "#2a2a6a",
  "#c02a3a",
  "#e05aa0",
  "#2a6a4a",
  "#e0c040",
  "#3a3a3a",
];
defineSprite("umbrella-clear", 16, 8, (g) => paintUmbrellaClear(g), true);
for (const color of UMB_COLORS) {
  defineSprite(
    `umbrella-${color.slice(1)}`,
    16,
    8,
    (g) => paintUmbrella(g, color),
    true
  );
}
const umbTex = (colorIdx: number) =>
  spriteTex(`umbrella-${UMB_COLORS[colorIdx].slice(1)}`);
let clearUmbMat: ReturnType<typeof mat> | null = null;
const clearUmb = () => {
  if (clearUmbMat === null) {
    clearUmbMat = mat({
      color: "#dce6ff",
      map: spriteTex("umbrella-clear"),
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
  }
  return clearUmbMat;
};
const STICK = mat({ color: "#2a2a2e" });
const PHONE = mat({ color: "#1a1a1e" });
const PHONE_GLOW = mat({
  color: "#9ad8ff",
  unlit: true,
  intensity: 1.4,
  side: THREE.DoubleSide,
  decal: true,
});

// pose helpers
export function seat(
  person: Person,
  { legs = -1.45, knees = 1.45, arms = [-0.7, -0.8] } = {}
) {
  person.seated = true;
  for (const [a, b] of person.legs) {
    a.rotation.x = legs;
    b.rotation.x = knees;
  }
  person.fixed.arm0 = arms;
  person.fixed.arm1 = arms;
}

// walk cycle (speed in m/s) or idle when speed is 0
export function animate(person: Person, speed: number, dt: number, t: number) {
  const moving = speed > 0.05;
  const gait = moving ? Math.min(1, speed / 1.1) : 0;
  person.phase += (dt * speed * 4.6) / person.scale;
  const sinPhase = Math.sin(person.phase),
    cosPhase = Math.cos(person.phase);
  if (!person.seated) {
    const stepAmp = 0.48 * person.stride; // shorter steps in a skirt or long coat
    person.legs[0][0].rotation.x = -sinPhase * stepAmp * gait;
    person.legs[1][0].rotation.x = sinPhase * stepAmp * gait;
    person.legs[0][1].rotation.x = 0.04 + Math.max(0, cosPhase) * 0.85 * gait;
    person.legs[1][1].rotation.x = 0.04 + Math.max(0, -cosPhase) * 0.85 * gait;
    person.body.position.y = (Math.abs(cosPhase) - 0.6) * 0.04 * gait;
    person.hips.rotation.y = -sinPhase * 0.07 * gait;
    person.torso.rotation.y = sinPhase * 0.12 * gait;
    person.hips.rotation.z = cosPhase * 0.03 * gait;
    person.torso.rotation.x =
      0.05 * gait + (moving ? 0 : Math.sin(t * 1.7 + person.phase) * 0.012);
  }
  const arm = (i: number, swing: number) => {
    const fixed = person.fixed[`arm${i}`];
    if (fixed) {
      person.arms[i][0].rotation.x = fixed[0];
      person.arms[i][1].rotation.x = fixed[1];
      return;
    }
    person.arms[i][0].rotation.x = swing * 0.42 * gait;
    person.arms[i][1].rotation.x = -0.18 - Math.max(0, -swing) * 0.45 * gait;
  };
  arm(0, sinPhase);
  arm(1, -sinPhase);
  if (person.smoker) {
    // a drag every few seconds
    const dragPhase = (t * 0.22 + person.phase) % 1,
      lift = dragPhase < 0.25 ? Math.sin((dragPhase / 0.25) * Math.PI) : 0;
    person.arms[0][0].rotation.x = -0.1 - lift * 0.45;
    person.arms[0][1].rotation.x = -0.4 - lift * 1.75;
    person.arms[0][0].rotation.z = 0.1 + lift * 0.35;
  }
  if (person.wave) {
    person.arms[1][0].rotation.x = -1.1 + Math.sin(t * 3.2) * 0.75;
    person.arms[1][1].rotation.x = -0.15;
  }
  if (person.cook) {
    person.arms[0][1].rotation.x = -1.2 + Math.sin(t * 5) * 0.25;
    person.arms[1][1].rotation.x = -1.1 + Math.sin(t * 3.3 + 1) * 0.2;
  }
  if (moving) {
    person.head.rotation.y *= 0.9;
  } else {
    person.head.rotation.y =
      Math.sin(t * 0.4 + person.phase) * 0.35 + (person.look || 0);
  }
  if (person.umb) {
    person.umb.rotation.z = Math.sin(person.phase * 0.5) * 0.04 * gait;
  }
}
