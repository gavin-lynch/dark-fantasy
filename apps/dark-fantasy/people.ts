// PS1-style people. Each one is a rigid segmented body like the characters of that era: tapered
// 6-10 sided limbs, a lofted torso, a lathe head with a little nose, collars and thumbs, and one
// small hand-painted 128x128 texture holding the face, hair, clothes and shoes (shading painted in).
// (Copied from lab/ps1-neon-room; adds the 'hero' outfit, look overrides and the sun factor for Pebble Harbor.)
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mat, rng, canvasTex } from "@df/engine/ps1.ts";
import { defineSprite, spriteIsBaked, spriteTex } from "@df/engine/textures.ts";

const TW = 64; // atlas layout units; the canvas is drawn at 2x (128 px) for finer detail
const TEX = 128;
// texture atlas regions in layout units: [x, y, w, h]
const R = {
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
function loft(
  rings,
  reg,
  { n = 8, capTop = false, capBot = false, th0 = -Math.PI, th1 = Math.PI } = {}
) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const [yT] = rings[0];
  const [yB] = rings.at(-1);
  const U = (u) => (reg[0] + u * reg[2]) / TW,
    Vv = (f) => 1 - (reg[1] + f * reg[3]) / TW;
  for (const [y, rx, rz, cz = 0, nose = 0] of rings) {
    const f = (yT - y) / (yT - yB || 1);
    for (let i = 0; i <= n; i += 1) {
      const a = i / n,
        th = th0 + (th1 - th0) * a;
      const front = Math.abs(th) < 1e-6 ? nose : 0;
      pos.push(Math.sin(th) * rx, y, Math.cos(th) * rz + cz + front);
      uv.push(U(a), Vv(f));
    }
  }
  const row = n + 1;
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = r * row + i,
        b = a + 1,
        c = a + row,
        d = c + 1;
      idx.push(a, c, d, a, d, b);
    }
  }
  const cap = (r, top) => {
    const [y, , , cz = 0] = rings[r];
    const ci = pos.length / 3;
    pos.push(0, y, cz);
    uv.push(U(0.5), Vv(top ? 0.02 : 0.98));
    for (let i = 0; i < n; i += 1) {
      const a = r * row + i;
      if (top) {
        idx.push(ci, a, a + 1);
      } else {
        idx.push(ci, a + 1, a);
      }
    }
  };
  if (capTop) {
    cap(0, true);
  }
  if (capBot) {
    cap(rings.length - 1, false);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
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
    R.head,
    { capTop: true, n: 10 }
  );
  const torso = (k = 1, kz = 1) =>
    loft(
      [
        [0.5, 0.075 * k, 0.065 * kz],
        [0.47, 0.13 * k, 0.09 * kz],
        [0.435, 0.172 * k, 0.104 * kz],
        [0.39, 0.19 * k, 0.112 * kz],
        [0.3, 0.188 * k, 0.122 * kz, 0.01],
        [0.2, 0.162 * k, 0.11 * kz, 0.004],
        [0.1, 0.15 * k, 0.102 * kz],
        [0.0, 0.15 * k, 0.1 * kz],
      ],
      R.torso,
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
    R.fore,
    { n: 6 }
  );
  const thumb = (s) => {
    const t = loft(
      [
        [0, 0.011, 0.013],
        [-0.03, 0.01, 0.011],
        [-0.058, 0.007, 0.008],
      ],
      [32, 28, 16, 3],
      { n: 4, capBot: true }
    );
    t.rotateX(-0.45);
    t.rotateZ(0.25 * s);
    t.translate(0.018 * s, -0.245, 0.03);
    return t;
  };
  const hips = (kind) => {
    if (kind === "skirt") {
      return loft(
        [
          [0.09, 0.15, 0.1],
          [-0.02, 0.175, 0.125],
          [-0.36, 0.22, 0.17],
        ],
        R.hips,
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
        R.hips
      );
    }
    return loft(
      [
        [0.09, 0.15, 0.1],
        [0.0, 0.165, 0.11],
        [-0.09, 0.15, 0.1],
      ],
      R.hips,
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
      R.hips,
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
      R.hat,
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
      R.hair,
      { n: 6, capTop: true }
    ),
    kettle: loft(
      [
        [0.335, 0.03, 0.03],
        [0.315, 0.1, 0.11],
        [0.27, 0.135, 0.145],
        [0.215, 0.14, 0.15],
      ],
      R.hat,
      { capTop: true, n: 10 }
    ), // its dome: crown only, the face open
    upper: loft(
      [
        [0.03, 0.05, 0.055],
        [-0.02, 0.06, 0.062],
        [-0.12, 0.054, 0.056],
        [-0.28, 0.044, 0.046],
      ],
      R.upper,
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
      R.thigh,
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
      R.shin,
      { n: 7, capBot: true }
    ),
    collarOpen: loft(
      [
        [0.54, 0.074, 0.07, -0.004],
        [0.47, 0.105, 0.094],
      ],
      R.collar,
      { th0: 0.5, th1: 2 * Math.PI - 0.5, n: 10 }
    ),
    collarStand: loft(
      [
        [0.55, 0.072, 0.068],
        [0.47, 0.086, 0.082],
      ],
      R.collar,
      { th0: 0.22, th1: 2 * Math.PI - 0.22, n: 10 }
    ),
    hoodDown: loft(
      [
        [0.57, 0.1, 0.06, -0.08],
        [0.49, 0.17, 0.1, -0.06],
        [0.38, 0.12, 0.05, -0.1],
      ],
      R.collar,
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
      R.hair,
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
      R.hair,
      { th0: 0.95, th1: 2 * Math.PI - 0.95, n: 8 }
    ),
    tail: loft(
      [
        [0.0, 0.035, 0.035],
        [-0.05, 0.045, 0.04],
        [-0.26, 0.02, 0.02],
      ],
      R.hair,
      { n: 5, capTop: true }
    ),
    bun: loft(
      [
        [0.07, 0.02, 0.02],
        [0.05, 0.055, 0.055],
        [0.0, 0.06, 0.06],
        [-0.04, 0.03, 0.03],
      ],
      R.hair,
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
      R.hair,
      { th0: 0.8, th1: 2 * Math.PI - 0.8, n: 8 }
    ),
    cap: loft(
      [
        [0.3, 0.03, 0.03],
        [0.285, 0.085, 0.09],
        [0.22, 0.112, 0.122],
      ],
      R.hat,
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
      R.hat,
      { capTop: true, n: 10 }
    ),
    backpack: new THREE.BoxGeometry(0.28, 0.36, 0.13),
    shoulderBag: new THREE.BoxGeometry(0.07, 0.24, 0.3),
    shopBag: loft(
      [
        [0.0, 0.11, 0.06],
        [-0.26, 0.12, 0.065],
      ],
      R.bag,
      { n: 4, capBot: true }
    ),
    canopy: new THREE.ConeGeometry(0.52, 0.22, 8, 1, true),
    stick: new THREE.CylinderGeometry(0.01, 0.01, 0.95, 4),
    phone: new THREE.BoxGeometry(0.035, 0.07, 0.01),
  };
})();
// flat shading: each face lit as one plane, so the low-poly shapes read clearly even at night
for (const k of Object.keys(GEO)) {
  if (GEO[k].index) {
    GEO[k] = GEO[k].toNonIndexed();
    GEO[k].computeVertexNormals();
  }
}
// small parts use plain uv boxes; point their uvs at one atlas region
for (const [k, reg] of [
  ["brim", R.hat],
  ["kettleBrim", R.hat],
  ["wizBrim", R.hat],
  ["backpack", R.bag],
  ["shoulderBag", R.bag],
] as [string, number[]][]) {
  const { uv } = GEO[k].attributes;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(
      i,
      (reg[0] + uv.getX(i) * reg[2]) / TW,
      1 - (reg[1] + (1 - uv.getY(i)) * reg[3]) / TW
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
const OUTFITS = {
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

const shade = (hex, k) => {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
};
const mix = (a, b, t) => {
  const c = new THREE.Color(a).lerp(new THREE.Color(b), t);
  return `#${c.getHexString()}`;
};

// paint a person's texture: laid out in 64 units, drawn at 2x so faces and seams get real pixels.
// Bold, readable shapes (big eyes, striped ties, clear buttons) rather than fine noise.
function paint(o, r) {
  return canvasTex(TEX, TEX, (g) => paintPerson(g, o, r));
}

// how far down the head the hair runs at column x (side: 0 front .. 1 back)
function hairRowEnd(o, x, side, back) {
  let to: number;
  if (side < 0.24) {
    if (o.hairStyle === "buzz") {
      to = 5;
    } else if (o.fringe) {
      to = 8 + (x % 4 === 0 ? 1 : 0);
    } else {
      to = 6;
    }
  } else if (side < 0.4) {
    to = o.hairStyle === "buzz" ? 6 : 11;
  } else {
    to = Math.round(11 + ((side - 0.4) / 0.6) * (back - 11));
  }
  return o.hairStyle === "buzz" ? Math.min(to, 8) : to;
}

function paintPerson(g, o, r) {
  g.scale(2, 2);
  const px = (x, y, c, w = 1, h = 1) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const fp = (x, y, c, w = 1, h = 1) => px(x / 2, y / 2, c, w / 2, h / 2); // one real pixel
  const MAJOR = new Set(Object.values(R)),
    shadeRegs = new Map();
  // flat fill now; the cylinder light (front bright, back dark) is applied at the end, once per region
  const wrap = (reg, col, { top = 0.08, bot = 0.1, noise = 0.05 } = {}) => {
    px(reg[0], reg[1], col, reg[2], reg[3]);
    if (MAJOR.has(reg)) {
      shadeRegs.set(reg, { top, bot, noise });
    }
  };
  const mid = (reg) => reg[0] + reg[2] / 2;
  const D = (c, k) => shade(c, k);
  const dash = (x, y, w, c) => {
    for (let i = 0; i < w * 2; i += 2) {
      fp(x * 2 + i, y * 2, c);
    }
  };

  const torsoCaseSuit = () => {
    for (let y = 0; y < 11; y += 1) {
      const w = Math.max(0, 5 - Math.floor(y / 2));
      px(tx - w, ty + y, o.inner, w * 2, 1);
    }
    if (o.kind === "suit") {
      suitTie();
    } else {
      button(tx - 0.5, ty + 3);
      if (o.necklace) {
        for (let i = -2; i <= 2; i += 1) {
          fp(tx * 2 + i * 2, (ty + 1.5) * 2 + Math.abs(i), "#e8d890");
        }
      }
    }
    suitLapelEdges();
    px(tx - 0.25, ty + 11, D(T, 0.55), 0.5, 12); // front edge
    button(tx - 1.5, ty + 14);
    button(tx - 1.5, ty + 18);
    px(tx - 10, ty + 16, D(T, 0.6), 4, 0.5);
    px(tx + 6, ty + 16, D(T, 0.6), 4, 0.5); // pocket flaps
    px(tx + 5, ty + 7, D(T, 0.6), 3, 0.5);
    if (o.pocketSq) {
      px(tx + 5.5, ty + 6, o.pocketSq, 2, 1); // breast pocket
    }
  };
  const torsoCaseHoodie = () => {
    px(tx - 5, ty + 13, D(T, 0.86), 10, 7);
    dash(tx - 5, ty + 13, 10, D(T, 1.25));
    px(tx - 5.5, ty + 13, D(T, 0.62), 0.5, 7);
    px(tx + 5, ty + 13, D(T, 0.62), 0.5, 7);
    for (const x of [tx - 2, tx + 1.5]) {
      px(x, ty + 1, "#ececec", 0.5, 6);
      px(x, ty + 7, "#9a9aa0", 0.5, 1);
    }
    for (let x = 0; x < 32; x += 1) {
      px(R.torso[0] + x, ty + 21, D(T, x % 2 ? 0.7 : 0.85), 1, 2);
    }
    if (o.print) {
      px(tx - 4, ty + 5, o.print, 8, 1.5);
      px(tx - 3, ty + 7.5, o.print, 6, 1);
      px(tx - 4, ty + 9.5, D(o.print, 0.7), 8, 0.5);
    }
  };
  const torsoCaseTrench = () => {
    px(tx - 4, ty, D(T, 1.12), 4, 22);
    px(tx - 4.5, ty, D(T, 0.6), 0.5, 22); // storm flap
    for (const y of [7, 11, 15]) {
      button(tx - 3, y + ty, "#2a1c12");
      button(tx + 2, y + ty, "#2a1c12");
    }
    px(R.torso[0], ty + 19, D(T, 0.72), 32, 2);
    px(tx - 1, ty + 18.75, "#d8c070", 2, 2.5);
    px(tx - 0.5, ty + 19.25, D(T, 0.72), 1, 1.5); // belt, buckle
    px(R.torso[0] + 6, ty, D(T, 1.2), 4, 1);
    px(R.torso[0] + 22, ty, D(T, 1.2), 4, 1); // epaulettes
  };
  const torsoCasePuffer = () => {
    for (let y = 3; y < 24; y += 4) {
      px(R.torso[0], ty + y, D(T, 0.62), 32, 0.5);
      px(R.torso[0], ty + y - 1.5, D(T, 1.18), 32, 0.5);
    }
    for (let y = 0; y < 24; y += 0.5) {
      px(tx - 0.25, ty + y, (y * 2) % 2 ? "#d0d0d8" : "#5a5a62", 0.5, 0.5); // zip teeth
    }
    px(tx + 4, ty + 5, o.kind === "rider" ? "#e8e8e8" : D(T, 1.4), 3, 1.5);
    if (o.kind === "rider") {
      px(tx - 8, ty + 6, "#d02a2a", 3, 3);
      px(tx - 7.5, ty + 6.5, "#f0f0f0", 2, 0.5);
    }
  };
  const torsoCaseSailor = () => {
    px(R.torso[0], ty, "#1a2040", 32, 2);
    px(0, ty, "#1a2040", 7, 8);
    px(25, ty, "#1a2040", 7, 8);
    for (let y = 0; y < 8; y += 1) {
      px(tx - 6 + y * 0.7, ty + y, "#1a2040", 2, 1);
      px(tx + 4 - y * 0.7, ty + y, "#1a2040", 2, 1);
    }
    px(0, ty + 6.5, "#f0f0f6", 7, 0.5);
    px(25, ty + 6.5, "#f0f0f6", 7, 0.5);
    px(tx - 2.5, ty + 8, "#c81f30", 5, 2.5);
    px(tx - 1, ty + 10.5, "#c81f30", 2, 4);
    px(tx - 2, ty + 8, "#e84050", 2, 0.5);
    px(tx + 4, ty + 7, D(T, 0.75), 3, 0.5);
  };
  const torsoCaseGakuran = () => {
    for (let y = 2; y < 22; y += 4) {
      px(tx - 0.75, ty + y, "#c8a040", 1.5, 1.5);
      fp(tx * 2 - 1, (ty + y) * 2, "#fff0a0");
    }
    px(tx - 0.25, ty + 1, D(T, 0.55), 0.5, 22);
  };
  const torsoCaseCyber = () => {
    px(tx - 6, ty, o.trim, 0.5, 24);
    px(tx + 5.5, ty, o.trim, 0.5, 24);
    px(R.torso[0], ty + 3, o.trim, 32, 0.5);
    px(tx - 0.25, ty + 2, "#9a9aa4", 0.5, 20);
    px(tx - 5, ty + 9, D(o.trim, 0.55), 3, 3);
    px(tx - 4.5, ty + 9.5, o.trim, 2, 0.5);
    px(0, ty + 4, D(o.trim, 0.7), 3, 0.5);
    px(29, ty + 4, D(o.trim, 0.7), 3, 0.5);
    for (const y of [14, 17]) {
      px(tx + 2, ty + y, D(T, 1.5), 3, 0.5);
    }
  };
  const torsoCaseTee = () => {
    px(tx - 3, ty, D(o.skin, 0.95), 6, 1.5);
    px(tx - 3.5, ty + 1.5, D(T, 0.7), 7, 0.5);
    if (o.print) {
      px(tx - 4, ty + 5, o.print, 8, 6);
      px(tx - 3, ty + 6, D(T, 1), 6, 1);
      px(tx - 2, ty + 8, D(T, 1), 4, 2);
      px(tx - 4, ty + 12, o.print, 8, 0.5);
    }
  };
  const torsoCaseWorker = () => {
    px(R.torso[0], ty + 9, "#eceff4", 32, 2);
    px(R.torso[0], ty + 16, "#eceff4", 32, 2);
    px(tx - 0.25, ty, "#3a3a3a", 0.5, 24);
    px(tx + 3, ty + 4, D(T, 0.75), 4, 3);
    px(tx + 3, ty + 4, D(T, 0.55), 4, 0.5);
  };
  const torsoCaseHero = () => {
    // zip-up jacket with a light chest band, a satchel strap across the chest, scarf ends and a badge
    px(R.torso[0], ty + 7, D(T, 1.3), 32, 1.5);
    px(R.torso[0], ty + 8.5, D(T, 0.75), 32, 0.5);
    for (let y = 0; y < 23; y += 0.5) {
      px(tx - 0.25, ty + y, (y * 2) % 2 ? "#e0e0e8" : "#7a7a84", 0.5, 0.5);
    }
    for (let i = 0; i < 22; i += 1) {
      px(tx - 9 + i * 0.85, ty + 1 + i, "#6a4022", 1.5, 1);
      px(tx - 9 + i * 0.85, ty + 1 + i, "#8a5a32", 0.5, 0.5);
    }
    px(tx - 1.5, ty + 10.5, "#e8c860", 2, 1.5);
    px(tx - 1, ty + 11, "#6a4022", 1, 0.5);
    px(tx - 6.5, ty, "#ef7a2a", 4, 8);
    px(tx - 6, ty + 8, "#c85a1a", 3, 2.5);
    px(tx - 6.5, ty + 2, "#ffa050", 4, 0.5);
    px(tx - 6.5, ty + 5, "#ffa050", 4, 0.5);
    px(tx + 4, ty + 4, "#f4d03a", 2.5, 2.5);
    fp((tx + 4.5) * 2, (ty + 4.5) * 2, "#fff8c0");
    for (const x of [R.torso[0] + 2, R.torso[0] + 28]) {
      px(x, ty + 2, D(T, 0.7), 2, 20);
    }
  };
  const torsoCaseFisher = () => {
    // a wool tunic: knit rows, a laced neck, a rope belt, a patch
    for (let y = 2; y < 24; y += 2.5) {
      px(R.torso[0], ty + y, D(T, 0.88), 32, 0.5);
    }
    px(tx - 0.75, ty, "#2a1e14", 1.5, 6);
    for (let y = 1; y < 6; y += 1.5) {
      px(tx - 1.75, ty + y, "#c8a870", 3.5, 0.5);
    }
    px(R.torso[0], ty + 19, "#c8a870", 32, 1.2);
    px(R.torso[0], ty + 19, "#e0c890", 32, 0.4);
    px(tx + 3, ty + 19, "#c8a870", 1, 4);
    px(tx - 10, ty + 10, D(T, 1.22), 4, 4);
    for (let i = 0; i < 4; i += 1) {
      px(tx - 10 + i, ty + 9.75, "#2a1e14", 0.5, 0.5);
      px(tx - 10 + i, ty + 13.75, "#2a1e14", 0.5, 0.5);
    }
  };
  const torsoCaseBaker = () => {
    // a laced bodice over the chemise, a floury apron
    const bod = "#7a2230";
    px(R.torso[0], ty + 7, bod, 32, 17);
    px(R.torso[0], ty + 7, D(bod, 1.35), 32, 0.5);
    px(tx - 2.5, ty + 8, D(bod, 0.55), 0.5, 15);
    px(tx + 2, ty + 8, D(bod, 0.55), 0.5, 15);
    for (let y = 9; y < 22; y += 2.5) {
      px(tx - 2, ty + y, "#f0dca0", 4, 0.5);
      px(tx - 2, ty + y + 1.25, "#f0dca0", 0.5, 0.5);
      px(tx + 1.5, ty + y + 1.25, "#f0dca0", 0.5, 0.5);
    }
    px(tx - 6, ty + 16, "#f2ead8", 12, 8);
    px(tx - 6, ty + 16, "#d8ccb4", 12, 0.5);
    for (let i = 0; i < 10; i += 1) {
      fp((tx - 5 + r() * 10) * 2, (ty + 17 + r() * 6) * 2, "#ffffff");
    }
  };
  const torsoCaseDigger = () => {
    // a patched tunic, a mud-caked leather apron
    const lea = "#3e2a1c";
    px(R.torso[0] + 3, ty + 9, D(T, 1.25), 4, 4);
    px(R.torso[0] + 25, ty + 13, D(T, 0.8), 4, 4);
    for (const [x0, y0] of [
      [R.torso[0] + 3, ty + 9],
      [R.torso[0] + 25, ty + 13],
    ]) {
      for (let i = 0; i < 4; i += 1) {
        px(x0 + i, y0 - 0.25, "#1e160e", 0.5, 0.5);
        px(x0 + i, y0 + 3.75, "#1e160e", 0.5, 0.5);
      }
    }
    px(tx - 6, ty, lea, 1, 7);
    px(tx + 5, ty, lea, 1, 7);
    px(tx - 7, ty + 7, lea, 14, 17);
    px(tx - 7, ty + 7, "#5a3e28", 14, 0.5);
    for (let i = 0; i < 14; i += 1) {
      px(tx - 6 + r() * 12, ty + 14 + r() * 9, "#6a4a30", 1, 0.5);
    }
    px(R.torso[0], ty + 18, "#2a1e14", 32, 1);
  };
  const torsoCaseWizard = () => {
    // a robe of night: silver stars, gold down the front, a rope belt
    for (let i = 0; i < 22; i += 1) {
      const x = R.torso[0] + ((i * 11) % 31),
        y = ty + ((i * 7) % 23);
      px(x, y, "#e8ecff", 0.5, 0.5);
      if (i % 3 === 0) {
        px(x - 0.5, y, "#b8c0ff", 1.5, 0.5);
        px(x, y - 0.5, "#b8c0ff", 0.5, 1.5);
      }
    }
    px(tx - 1.5, ty, "#e0b040", 3, 24);
    px(tx - 1.5, ty, "#ffe090", 0.5, 24);
    px(tx + 1, ty, "#8a6018", 0.5, 24);
    px(R.torso[0], ty + 18, "#c8a048", 32, 1.2);
    px(tx + 2, ty + 18, "#c8a048", 1, 5);
    px(tx + 1.5, ty + 22.5, "#e0c070", 2, 1);
  };
  const torsoCaseGuard = () => {
    // mail under a crimson tabard with the town's gold bell
    const mail = "#8a8e9a",
      gold = "#e0b040";
    for (const [x0, w] of [
      [R.torso[0], 8],
      [R.torso[0] + 24, 8],
    ]) {
      px(x0, ty, mail, w, 24);
      for (let y = 0; y < 24; y += 1) {
        for (let x = 0; x < w; x += 1) {
          if ((x + y) % 2 === 0) {
            px(x0 + x, ty + y, "#5a5e6a", 0.5, 0.5);
          }
        }
      }
    }
    px(R.torso[0] + 8, ty, gold, 0.5, 24);
    px(R.torso[0] + 23.5, ty, gold, 0.5, 24);
    px(tx - 0.5, ty + 5.5, gold, 1, 1);
    for (const [y, hw] of [
      [6.5, 1],
      [7.5, 1.5],
      [8.5, 1.5],
      [9.5, 2],
      [10.5, 2.5],
    ]) {
      px(tx - hw, ty + y, "#e8eaf4", hw * 2, 1);
      px(tx + hw - 0.5, ty + y, "#a8acbc", 0.5, 1);
    }
    px(tx - 3.5, ty + 11.5, gold, 7, 1);
    px(tx - 0.5, ty + 12.5, "#c8c8d0", 1, 1); // the bell of Hollowmere
    px(R.torso[0], ty + 19, "#3a2618", 32, 1.5);
    px(tx - 1, ty + 18.75, gold, 2, 2);
    px(tx - 0.5, ty + 19.25, "#3a2618", 1, 1);
  };
  const torsoCaseCook = () => {
    for (const y of [5, 10, 15]) {
      button(tx - 4, ty + y, "#8a8a8a");
      button(tx + 3, ty + y, "#8a8a8a");
    }
    px(tx - 5, ty, "#d8d8d4", 3, 18);
    px(R.torso[0], ty + 17, "#1a2a6a", 32, 7);
    px(R.torso[0], ty + 17, "#2a3a8a", 32, 0.5); // apron
  };
  const torsoByKind = {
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
  const paintEye = (s) => {
    const ex = s < 0 ? X - 7 : X + 3; // eye: 4 px wide
    fp(ex - (s < 0 ? 1 : 0), 9, brow, 5, 1);
    fp(ex + (s < 0 ? 0 : 1), 8, brow, 3, 1); // brow, thicker at the inside
    fp(ex - 1, 11, lid, 6, 1); // upper lid line
    fp(ex, 12, "#f2eee8", 4, 2);
    fp(ex + 1, 12, o.iris, 2, 2);
    fp(ex + (s < 0 ? 2 : 1), 12, "#08060a", 1, 2); // white, iris, pupil
    fp(ex + (s < 0 ? 1 : 2), 12, "#ffffff"); // catchlight
    fp(ex, 14, D(sk, 0.86), 4, 1); // under-eye
    if (o.lashes) {
      fp(ex + (s < 0 ? -1 : 4), 10, lid);
    }
  };
  const paintMask = () => {
    fp(X - 9, 15, "#eef0f3", 19, 9);
    fp(X - 8, 18, "#cdd1d8", 17, 1);
    fp(X - 8, 21, "#cdd1d8", 17, 1);
    fp(X - 9, 23, "#d8dce2", 19, 1);
    fp(X - 15, 15, "#c8ccd2", 6, 1);
    fp(X + 10, 15, "#c8ccd2", 6, 1); // ear loops
  };
  const paintMouth = () => {
    const lip = o.lipstick ? "#c02838" : mix(sk, "#b04848", 0.35);
    fp(X - 3, 20, D(mix(sk, "#5a2020", 0.5), 0.9), 7, 1);
    fp(X - 2, 21, lip, 5, 1); // mouth, lower lip
    fp(X - 4, 20, D(sk, 0.85));
    fp(X + 4, 20, D(sk, 0.85));
    fp(X - 8, 16, mix(sk, "#ff7a7a", 0.15), 3, 2);
    fp(X + 6, 16, mix(sk, "#ff7a7a", 0.15), 3, 2); // cheeks
    if (o.beard || o.moustache) {
      paintBeard();
    }
    if (o.stubble) {
      paintStubble();
    }
  };
  // a beard (round the chin and up the jaw) or a moustache
  const paintBeard = () => {
    const bc = o.beardCol || o.hair;
    if (o.beard) {
      paintBeardFill(bc);
    }
    for (let x = X - 5; x <= X + 5; x += 1) {
      fp(x, 19 - (Math.abs(x - X) > 3 ? 0 : 0), D(bc, x % 2 ? 0.9 : 1.1));
    }
    fp(X - 5, 20, D(bc, 0.85));
    fp(X + 5, 20, D(bc, 0.85));
  };
  const paintBeardFill = (bc) => {
    for (let y = 17; y < 25; y += 1) {
      for (let x = X - 9; x <= X + 9; x += 1) {
        if (beardGap(x, y)) {
          continue;
        }
        fp(x, y, D(bc, (x + y) % 3 ? 1 : 0.8));
      }
    }
  };
  const beardGap = (x, y) =>
    (y >= 20 && y <= 21 && Math.abs(x - X) < 4) ||
    Math.abs(x - X) > 9 - Math.max(0, y - 22) * 2;
  const paintStubble = () => {
    for (let i = 0; i < 40; i += 1) {
      const x = X - 8 + Math.trunc(r() * 17),
        y = 19 + Math.trunc(r() * 6);
      if (!(y >= 20 && y <= 21 && Math.abs(x - X) < 4)) {
        fp(x, y, D(sk, 0.72));
      }
    }
  };
  const paintHairCap = () => {
    let back = 24;
    if (o.hairStyle === "buzz") {
      back = 8;
    } else if (o.hairStyle === "short") {
      back = 18;
    }
    for (let x = 0; x < 64; x += 1) {
      const side = Math.abs((x + 0.5) / 64 - 0.5) * 2; // 0 front .. 1 back
      const to = hairRowEnd(o, x, side, back);
      const strand = [1, 0.84, 0.94, 0.9][x % 4];
      for (let y = 0; y < to; y += 1) {
        let shadeK = 1;
        if (y === 3 || y === 4) {
          shadeK = 1.45;
        } else if (y >= to - 1) {
          shadeK = 0.75;
        }
        fp(x, y, D(o.hair, strand * shadeK));
      }
    }
  };
  const hatKettle = () => {
    for (let x = 0; x < 16; x += 2) {
      px(R.hat[0] + x, R.hat[1] + 2, D(o.hat, 1.25), 1, 9);
    }
    px(R.hat[0], R.hat[1] + 11, D(o.hat, 0.6), 16, 1);
    for (let x = 1; x < 16; x += 3) {
      px(R.hat[0] + x, R.hat[1] + 12.5, "#d8dce8", 0.5, 0.5);
    }
    px(R.hat[0], R.hat[1] + 14, D(o.hat, 1.3), 16, 1);
  };
  const hatWizard = () => {
    for (let i = 0; i < 14; i += 1) {
      const x = R.hat[0] + ((i * 7) % 15),
        y = R.hat[1] + ((i * 5) % 11);
      px(x, y, "#e8ecff", 1, 0.5);
      px(x + 0.25, y - 0.25, "#e8ecff", 0.5, 1);
    }
    px(R.hat[0], R.hat[1] + 13, "#e0b040", 16, 1.5);
    px(R.hat[0], R.hat[1] + 13, "#ffe090", 16, 0.5);
  };
  const hatKnit = () => {
    for (let x = 0; x < 16; x += 1) {
      px(R.hat[0] + x, R.hat[1], D(o.hat, x % 2 ? 0.78 : 1.08), 0.5, 16);
    }
    px(R.hat[0], R.hat[1] + 11, D(o.hat, 1.2), 16, 4);
    px(R.hat[0], R.hat[1] + 11, D(o.hat, 0.7), 16, 0.5);
  };
  const hatHelmet = () => {
    px(R.hat[0] + 3.5, R.hat[1] + 8, "#1e2432", 9, 6);
    px(R.hat[0] + 4.5, R.hat[1] + 9, "#7aa8e0", 3, 1);
    px(R.hat[0], R.hat[1] + 3, "#f0f0f0", 16, 1);
    px(R.hat[0], R.hat[1] + 4, o.trim || "#d02a2a", 16, 0.5);
  };
  const paintHatDetail = () => {
    if (o.kettle) {
      hatKettle();
    } else if (o.wizardHat) {
      hatWizard();
    } else if (o.knit) {
      hatKnit();
    } else if (o.helmet) {
      hatHelmet();
    } else if (o.hatLogo) {
      px(mid(R.hat) - 2, R.hat[1] + 9, o.hatLogo, 4, 3);
    }
  };
  const suitTie = () => {
    for (let y = 1; y < 14; y += 1) {
      let w = 2;
      if (y > 11) {
        w = 1.5;
      }
      px(tx - w / 2, ty + y, y < 2 ? D(o.tie, 0.75) : o.tie, w, 1);
      if (y > 2 && y % 2 === 0) {
        px(tx - w / 2, ty + y, o.tie2, w, 0.5);
      }
    }
    px(tx - 0.5, ty + 13.5, D(o.tie, 0.7), 1, 1);
  };
  const suitLapelEdges = () => {
    for (let y = 0; y < 11; y += 1) {
      const w = Math.max(0, 5 - Math.floor(y / 2));
      px(tx - w - 1, ty + y, D(T, 1.25), 0.5, 1);
      px(tx + w + 0.5, ty + y, D(T, 1.25), 0.5, 1);
      px(tx - w - 1.5, ty + y, D(T, 0.62), 0.5, 1);
      px(tx + w + 1, ty + y, D(T, 0.62), 0.5, 1);
    }
  };
  const hipsGown = () => {
    wrap(R.hips, o.bottom);
    for (let x = 0; x < 32; x += 2) {
      px(R.hips[0] + x, hy + 1, D(o.bottom, 1.15), 1, 11);
      px(R.hips[0] + x + 1, hy + 1, D(o.bottom, 0.8), 0.5, 11);
    }
    px(R.hips[0], hy, D(o.bottom, 0.6), 32, 1);
    px(R.hips[0], hy + 11, D(o.bottom, 0.6), 32, 1);
    if (o.kind === "wizard") {
      for (let i = 0; i < 20; i += 1) {
        const x = R.hips[0] + ((i * 13) % 31),
          y = hy + 1 + ((i * 5) % 9);
        px(x, y, "#e8ecff", 0.5, 0.5);
      }
      px(R.hips[0], hy + 10.5, "#e0b040", 32, 1.5);
      px(tx - 1.5, hy, "#e0b040", 3, 12);
    }
    if (o.kind === "baker") {
      px(tx - 6, hy, "#f2ead8", 12, 10);
      px(tx - 6, hy + 9.5, "#d8ccb4", 12, 0.5);
      px(R.hips[0], hy, "#f2ead8", 32, 0.75);
      for (let i = 0; i < 12; i += 1) {
        fp((tx - 5 + r() * 10) * 2, (hy + 1 + r() * 8) * 2, "#ffffff");
      }
    }
  };
  const hipsGuard = () => {
    wrap(R.hips, "#8a8e9a");
    for (let y = 0; y < 12; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        if ((x + y) % 2 === 0) {
          px(R.hips[0] + x, hy + y, "#5a5e6a", 0.5, 0.5);
        }
      }
    }
    for (const [x0, w] of [
      [tx - 6, 12],
      [R.hips[0], 5],
      [R.hips[0] + 27, 5],
    ]) {
      px(x0, hy, T, w, 12);
      px(x0, hy + 11.5, "#e0b040", w, 0.5);
    }
    px(tx - 6, hy, "#e0b040", 0.5, 12);
    px(tx + 5.5, hy, "#e0b040", 0.5, 12);
  };
  const hipsCoat = () => {
    wrap(R.hips, T);
    px(tx - 4, hy, D(T, 1.12), 4, 12);
    px(tx - 4.5, hy, D(T, 0.55), 0.5, 12);
    px(R.hips[0], hy, D(T, 0.5), 0.5, 12);
    px(R.hips[0] + 31.5, hy, D(T, 0.5), 0.5, 12);
  };
  const hipsSkirt = () => {
    wrap(R.hips, o.bottom);
    for (let x = 0; x < 32; x += 2) {
      px(R.hips[0] + x, hy + 2, D(o.bottom, 1.15), 1, 10);
      px(R.hips[0] + x + 1, hy + 2, D(o.bottom, 0.78), 0.5, 10);
    }
    if (o.kind === "sailor") {
      px(R.hips[0], hy, "#1a2040", 32, 2);
    } else {
      px(R.hips[0], hy, D(o.bottom, 0.7), 32, 1);
    }
  };
  const hipsTrousers = () => {
    wrap(R.hips, o.bottom);
    px(R.hips[0], hy, "#16141a", 32, 1.5);
    px(tx - 1.25, hy - 0.25, "#b8b8c0", 2.5, 2);
    px(tx - 0.75, hy + 0.25, "#16141a", 1.5, 1);
    px(tx - 0.25, hy + 2, D(o.bottom, 0.6), 0.5, 9);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) {
        px(tx + sx * (7 + i * 0.7), hy + 2 + i, D(o.bottom, 0.65), 0.5, 0.5); // pocket curves
      }
    }
  };
  const forearmDetail = () => {
    for (let i = 0; i < 3; i += 1) {
      px(fx0 + 5 + i * 2, fy + 0.5 + i * 0.5, D(T, 0.72), 1.5, 0.5); // elbow creases
    }
    px(fx0, fy + 11, D(T, 0.62), 16, 1);
    px(fx0 + 6, fy + 11.25, "#c8c8d0", 0.5, 0.5);
    if (o.kind === "suit" || o.kind === "officeLady" || o.kind === "gakuran") {
      px(fx0, fy + 12, "#ececf0", 16, 1);
    }
    if (o.kind === "hoodie" || o.kind === "puffer") {
      for (let x = 0; x < 16; x += 1) {
        px(fx0 + x, fy + 11, D(T, x % 2 ? 0.6 : 0.8), 1, 1.5);
      }
    }
    if (o.kind === "cyber") {
      px(fx0, fy + 10, o.trim, 16, 0.5);
    }
  };
  const mailSleeves = () => {
    for (const reg of [R.upper, R.fore]) {
      const hh = reg === R.fore ? 12 : reg[3];
      px(reg[0], reg[1], "#8a8e9a", 16, hh);
      for (let y = 0; y < hh; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          if ((x + y) % 2 === 0) {
            px(reg[0] + x, reg[1] + y, "#5a5e6a", 0.5, 0.5);
          }
        }
      }
    }
  };
  const headBase = () => {
    // ----- head: skin, face, hair (real-pixel coordinates; the face is centred on x = 32) -----
    wrap(R.head, o.skin, { top: 0.04, bot: 0.12, noise: 0.025 });
    const X = 32,
      sk = o.skin,
      skD = D(sk, 0.8),
      brow = D(o.hair, 0.55),
      lid = "#1a1214";
    return { X, sk, skD, brow, lid };
  };
  const { X, sk, skD, brow, lid } = headBase();
  const headFace = () => {
    fp(X - 1, 12, D(sk, 1.08), 1, 4); // nose bridge highlight
    fp(X + 1, 14, skD, 2, 3);
    fp(X - 2, 16, D(sk, 0.86), 1, 1); // nose side shadow
    fp(X - 2, 17, D(sk, 0.62));
    fp(X + 2, 17, D(sk, 0.62));
    fp(X - 1, 17, D(sk, 0.9), 3, 1); // nostrils
    for (const s of [-1, 1]) {
      paintEye(s);
    }
  };
  headFace();
  const headMouth = () => {
    if (o.mask) {
      paintMask();
    } else {
      paintMouth();
    }
  };
  headMouth();
  const headEars = () => {
    fp(X - 6, 23, D(sk, 0.88), 13, 1); // under the chin
    for (const ex of [16, 47]) {
      fp(ex - 1, 11, skD, 2, 7);
      fp(ex - (ex < 32 ? 0 : 1), 13, D(sk, 0.66), 1, 3);
    } // ears
    if (o.glasses) {
      g.strokeStyle = "#141418";
      g.lineWidth = 0.5;
      for (const gx of [X - 8, X + 2]) {
        g.strokeRect((gx + 0.5) / 2, 10.25 / 2 + 0.125, 2.75, 2);
      }
      fp(X - 2, 11, "#141418", 4, 1);
    }
  };
  headEars();
  const hairPaint = () => {
    // hair painted onto the head: crown, sides and back, with a sheen band and strands
    paintHairCap();
    if (o.band) {
      fp(0, 6, "#f2f2f0", 64, 3);
      fp(X - 2, 6, "#c02020", 4, 3);
    }
  };
  hairPaint();
  const hairShell = () => {
    // hair shell (bob, long, tail, bun), hood, hats
    wrap(R.hair, o.hair, { top: 0.15, bot: 0.25, noise: 0.03 });
    for (let x = 0; x < 64; x += 1) {
      const k = [1, 0.82, 0.95, 0.88][x % 4];
      fp(x, 104, D(o.hair, k * 1.4), 1, 3);
      for (let y = 107; y < 128; y += 1) {
        if ((x + y) % 7 === 0) {
          fp(x, y, D(o.hair, 0.7));
        }
      }
    }
    if (o.hood) {
      const hc = o.hoodCol || o.top;
      wrap(R.hair, hc, { top: 0.1, bot: 0.3 });
      px(R.hair[0], R.hair[1] + 10, D(hc, 0.6), 32, 2);
      px(R.hair[0], R.hair[1], D(hc, 1.15), 32, 1);
    }
  };
  hairShell();
  const hat = () => {
    wrap(R.hat, o.hat || "#1a1a1a", { top: 0.2, bot: 0.1 });
    paintHatDetail();
  };
  hat();
  const collar = () => {
    // ----- collar (shirt collar, standing collar, or a hood lying on the back) -----
    wrap(R.collar, o.collarCol || o.top, { top: 0.15, bot: 0.15 });
    px(R.collar[0], R.collar[1] + 7, D(o.collarCol || o.top, 0.6), 32, 1);
    if (o.kind === "gakuran") {
      px(R.collar[0], R.collar[1], "#f0f0f0", 32, 0.5);
    }
    if (o.kind === "cyber") {
      px(R.collar[0], R.collar[1] + 1, o.trim, 32, 0.5);
    }
    if (o.kind === "hoodie") {
      px(R.collar[0], R.collar[1], D(o.top, 0.55), 32, 3);
    }
  };
  collar();
  const torso = () => {
    // ----- torso -----
    wrap(R.torso, o.top);
    const tx = mid(R.torso);
    const [, ty] = R.torso;
    const T = o.top;
    for (let i = 0; i < 5; i += 1) {
      const x = R.torso[0] + 2 + r() * 28,
        y = ty + 4 + r() * 16;
      px(x, y, D(T, 0.78), 0.5, 1.5);
      px(x + 0.5, y + 1.5, D(T, 0.85), 0.5, 1);
    } // folds
    px(R.torso[0], ty + 23, D(T, 0.6), 32, 1); // hem
    const button = (x, y, c = "#141016") => {
      px(x, y, c, 1, 1);
      fp(x * 2, y * 2, "#c8c8d0");
    };
    return { tx, ty, T, button };
  };
  const { tx, ty, T, button } = torso();
  const torsoPaint = () => {
    torsoByKind[o.kind]?.();
  };
  torsoPaint();
  const hipsBase = () => {
    // ----- hips: belt and trousers, pleated skirt, or the coat's tails -----
    const [, hy] = R.hips;
    return { hy };
  };
  const { hy } = hipsBase();
  const hips = () => {
    if (o.hips === "gown") {
      hipsGown();
    } else if (o.kind === "guard") {
      hipsGuard();
    } else if (o.hips === "coat") {
      hipsCoat();
    } else if (o.hips === "skirt") {
      hipsSkirt();
    } else {
      hipsTrousers();
    }
    if (o.kind === "digger") {
      px(tx - 7, hy, "#3e2a1c", 14, 11);
      for (let i = 0; i < 10; i += 1) {
        px(tx - 6 + r() * 12, hy + 4 + r() * 7, "#6a4a30", 1, 0.5);
      }
    }
    if (o.kind === "fisher") {
      px(R.hips[0], hy, D(T, 0.75), 32, 0.5);
    }
    if (o.kind === "cook") {
      px(R.hips[0], hy, "#1a2a6a", 32, 12);
      px(R.hips[0] + 4, hy, "#ececec", 0.5, 6);
    }
  };
  hips();
  const arms = () => {
    // ----- arms: sleeve, elbow folds, cuff, hand with fingers -----
    const sleeve = o.short ? o.skin : T;
    wrap(R.upper, sleeve);
    wrap(R.fore, sleeve);
    if (o.short) {
      px(R.upper[0], R.upper[1], T, 16, 5);
      px(R.upper[0], R.upper[1] + 4.5, D(T, 0.65), 16, 0.5);
    }
    const [fx0, fy] = R.fore;
    return { fx0, fy };
  };
  const { fx0, fy } = arms();
  const forearm = () => {
    if (!o.short) {
      forearmDetail();
    }
  };
  forearm();
  const hands = () => {
    if (o.watch) {
      px(fx0 + 4, fy + 10, "#1a1a1e", 8, 1);
      px(fx0 + 7, fy + 10, "#c8c8d0", 2, 1);
    }
    px(fx0, fy + 13, o.skin, 16, 5);
    for (let x = 0; x < 32; x += 3) {
      fp(fx0 * 2 + x, (fy + 15.5) * 2, D(o.skin, 0.72), 1, 5); // fingers
    }
    fp(fx0 * 2, (fy + 14.5) * 2, D(o.skin, 1.08), 32, 1); // knuckles
    if (o.gloves) {
      px(fx0, fy + 12, "#1a1a1a", 16, 6);
    }
    if (o.mail) {
      mailSleeves();
    }
    if (o.mail) {
      px(fx0, fy + 11, "#4a3020", 16, 7);
      px(fx0, fy + 11, "#6a4a30", 16, 0.5);
    }
  };
  hands();
  const armsKind = () => {
    if (o.kind === "baker") {
      px(fx0, fy + 3, o.skin, 16, 10);
      px(fx0, fy + 2, D(T, 0.85), 16, 1.5);
    }
    if (o.kind === "wizard") {
      px(fx0, fy + 9.5, "#e0b040", 16, 2);
      px(fx0, fy + 9.5, "#ffe090", 16, 0.5);
    }
    if (o.kind === "worker") {
      px(R.upper[0], R.upper[1], T, 16, 3);
    }
  };
  armsKind();
  const legs = () => {
    // ----- legs: trouser crease, knee folds, hem; socks or tights; shoes with soles and laces -----
    let legCol = o.bottom;
    if (o.legs === "tights") {
      legCol = o.tights;
    } else if (o.legs === "socks") {
      legCol = o.skin;
    }
    wrap(R.thigh, legCol);
    wrap(R.shin, legCol);
    const lx = mid(R.thigh);
    if (o.legs === "socks") {
      px(R.shin[0], R.shin[1] + 3, "#f0f0ec", 16, 10);
      px(R.shin[0], R.shin[1] + 3, "#d8d8d4", 16, 0.5);
    }
    if (!o.legs) {
      px(lx - 0.25, R.thigh[1] + 1, D(legCol, 1.2), 0.5, 13);
      px(lx - 0.25, R.shin[1], D(legCol, 1.2), 0.5, 12); // crease
      for (let i = 0; i < 3; i += 1) {
        px(
          lx - 3 + i * 2,
          R.shin[1] + 0.5 + (i % 2) * 0.5,
          D(legCol, 0.72),
          1.5,
          0.5
        ); // knee folds
      }
      px(R.shin[0], R.shin[1] + 12, D(legCol, 0.65), 16, 1); // hem
    }
    const sy = R.shin[1] + 13,
      sh = o.shoe;
    px(R.shin[0], sy, sh, 16, 5);
    px(R.shin[0], sy, D(sh, 1.35), 16, 0.5);
    px(R.shin[0] + 6, sy + 2.5, D(sh, 1.5), 4, 1); // toe cap shine
    if (o.sneaker) {
      px(R.shin[0], sy + 3.5, "#f4f4f0", 16, 1.5);
      px(R.shin[0], sy + 4.5, "#b8b8b4", 16, 0.5);
      for (let i = 0; i < 3; i += 1) {
        fp(R.shin[0] * 2 + 13, (sy + 0.5) * 2 + i * 2, "#f0f0f0", 6, 1);
      } // laces
      px(R.shin[0] + 2, sy + 2, o.swoosh, 3, 0.5);
      px(R.shin[0] + 11, sy + 2, o.swoosh, 3, 0.5);
    } else {
      px(R.shin[0], sy + 4.5, "#0e0c0c", 16, 0.5);
    }
  };
  legs();
  const bagPatch = () => {
    // ----- bag -----
    const bag = o.bag || "#2a2a2a";
    wrap(R.bag, bag, { top: 0.2, bot: 0.2 });
    px(R.bag[0] + 2, R.bag[1] + 2, D(bag, 0.6), 12, 0.5);
    px(R.bag[0] + 7, R.bag[1] + 2, "#c8c8d0", 2, 1.5);
    if (o.bagLogo) {
      px(R.bag[0] + 5, R.bag[1] + 7, o.bagLogo, 6, 4);
    }
  };
  bagPatch();
  const shading = () => {
    // shading pass at full resolution: front lit, back in shadow, a little cloth grain
    g.setTransform(1, 0, 0, 1, 0, 0);
    const id = g.getImageData(0, 0, TEX, TEX),
      d = id.data;
    for (const [reg, p] of shadeRegs) {
      const x0 = reg[0] * 2,
        y0 = reg[1] * 2,
        w = reg[2] * 2,
        h = reg[3] * 2;
      for (let y = 0; y < h; y += 1) {
        const kv = 1 + p.top * (1 - y / (h - 1)) - p.bot * (y / (h - 1));
        for (let x = 0; x < w; x += 1) {
          const k =
            (0.78 + 0.22 * Math.cos(((x + 0.5) / w - 0.5) * 2 * Math.PI)) *
            kv *
            (1 + (r() - 0.5) * 2 * p.noise);
          const i = ((y0 + y) * TEX + x0 + x) * 4;
          d[i] = Math.min(255, d[i] * k);
          d[i + 1] = Math.min(255, d[i + 1] * k);
          d[i + 2] = Math.min(255, d[i + 2] * k);
        }
      }
    }
    g.putImageData(id, 0, 0);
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
  look?: Record<string, unknown>;
}

interface PersonLook {
  kind: string;
  top: string;
  skin: string;
  hair: string;
  shoe: string;
  bottom: string;
  inner: string;
  tie: string;
  hips: string;
  legs: string;
  tights: string;
  short: boolean;
  trim: string;
  print: string | null;
  band: unknown;
  sneaker: boolean;
  mask: boolean;
  glasses: boolean;
  hood: boolean;
  helmet: unknown;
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
  [key: string]: unknown;
}

// build one person. o: { outfit, umb: 'clear'|'color'|'none', phone, smoke, seed, hairStyle, ... }
// the random part of a person's look: skin, hair, clothes colours, accessories (the r() calls run in this order)
function rollLook(o: PersonOpts, r, pick, kind, F, top, female): PersonLook {
  return {
    kind,
    top,
    skin: pick(SKIN),
    hair: pick(F.young ? HAIR.slice(0, 5) : HAIR),
    shoe: pick(F.shoe),
    bottom: F.bottom === "same" ? top : pick(F.bottom),
    inner: F.inner,
    tie: pick(["#8a1a2a", "#1a2a6a", "#2a2a2a", "#6a4a1a"]),
    hips: F.hips,
    legs: F.legs,
    tights: pick(["#1a1418", "#3a2e2a", "#c8a890"]),
    short: F.short,
    trim: pick(F.trim || ["#fff"]),
    print:
      r() < 0.6 ? pick(["#ff3ab0", "#3affe8", "#ffd23a", "#ffffff"]) : null,
    band: F.band,
    sneaker: kind === "hoodie" || kind === "tee" || kind === "puffer",
    mask: o.mask ?? r() < 0.28,
    glasses: r() < 0.2,
    hood: F.hood && (o.hood ?? r() < 0.35),
    helmet: o.helmet,
    hat: o.helmet
      ? pick(["#e8e8e8", "#d02a2a", "#1a1a1a"])
      : pick(["#1a1a1a", "#2a3a6a", "#c8c0b0", "#8a2a2a"]),
    bag: pick(["#1a1a1a", "#5a3a22", "#c8c0b0", "#2a2a3a"]),
    iris: pick(["#3a2418", "#2a1c14", "#4a3424", "#2a3a4a"]),
    lashes: female,
    lipstick: female && r() < 0.4,
    stubble: !(female || F.young) && r() < 0.3,
    pocketSq: r() < 0.4 ? pick(["#f0f0f0", "#c02a3a", "#2a6ac0"]) : null,
    necklace: r() < 0.4,
    watch: r() < 0.35,
    swoosh: pick(["#c02a2a", "#2a5ad0", "#1a1a1a", "#e8a020"]),
  };
}

// the look's derived parts: the tie's stripe, collar colour, hair style, whether a knit cap or wizard hat is worn
function finishLook(
  look: PersonLook,
  o: PersonOpts,
  r,
  pick,
  kind,
  F,
  top,
  female
) {
  Object.assign(look, o.look || {});
  look.tie2 = shade(look.tie, 1.7);
  let collarCol: string = top;
  if (o.look?.collarCol) {
    collarCol = o.look.collarCol as string;
  } else if (kind === "suit" || kind === "officeLady") {
    collarCol = F.inner;
  } else if (kind === "hero") {
    collarCol = "#ef7a2a";
  }
  look.collarCol = collarCol;
  const styles = female
    ? ["bob", "long", "tail", "bun", "short"]
    : ["short", "short", "buzz", "short", "cap"];
  look.hairStyle = o.hairStyle || look.hairStyle || pick(styles);
  look.fringe = o.look?.fringe ?? (look.hairStyle !== "buzz" && r() < 0.6);
  if (look.hood || o.helmet) {
    look.hairStyle = "short";
  }
  look.knit = look.hairStyle === "knit";
  look.wizardHat = look.hairStyle === "wizard";
}

// the look pipeline, split out of makePerson so the bake can run it
// without a scene: same seed, same rng call order, same pixels out
function deriveLook(seed: number, o: PersonOpts) {
  const r = rng(seed * 7919 + 13);
  const pick = (a) => (Array.isArray(a) ? a[Math.trunc(r() * a.length)] : a);
  const kind = o.outfit || pick(STREET_OUTFITS);
  const F = OUTFITS[kind];
  const top = pick(o.top || F.top);
  const rf = r();
  const female =
    o.female ??
    (kind === "officeLady" ||
      kind === "sailor" ||
      (kind !== "suit" &&
        kind !== "gakuran" &&
        kind !== "worker" &&
        rf < 0.45));
  const look = rollLook(o, r, pick, kind, F, top, female);
  finishLook(look, o, r, pick, kind, F, top, female);
  return { r, kind, F, female, look };
}

export function makePerson(parent, seed, o: PersonOpts = {}) {
  const { r, kind, F, female, look } = deriveLook(seed, o);
  // named people (the page option) take their texture from the sprite
  // register when the files served one — the bake proves those bytes are
  // the canvas's. The paint always runs, so r advances exactly as it
  // always did and the rest of the body never notices the swap.
  const painted = paint(look, r);
  const tex = o.page && spriteIsBaked(o.page) ? spriteTex(o.page) : painted;
  const M = mat({ map: tex, amb: o.amb ?? 0.22, sunK: o.sunK });
  const M2 = mat({
    map: tex,
    side: THREE.DoubleSide,
    amb: o.amb ?? 0.22,
    sunK: o.sunK,
  });

  const rig = () => {
    const root = new THREE.Group();
    const scale =
      (female ? 0.92 : 0.98) * (F.young ? 0.96 : 1) * (0.95 + r() * 0.08);
    root.scale.setScalar(scale);
    const body = new THREE.Group();
    root.add(body); // bob and sway
    const hips = new THREE.Group();
    hips.position.y = 0.94;
    body.add(hips);
    let hipsGeo = "hips";
    if (look.hips === "coat") {
      hipsGeo = "coat";
    } else if (look.hips === "skirt") {
      hipsGeo = "skirt";
    } else if (look.hips === "gown") {
      hipsGeo = "gown";
    }
    hips.add(new THREE.Mesh(GEO[hipsGeo], look.hips === "pants" ? M : M2));
    const torso = new THREE.Group();
    torso.position.y = 0.07;
    hips.add(torso);
    torso.add(new THREE.Mesh(GEO[F.torso], M));
    const head = new THREE.Group();
    head.position.y = 0.48;
    torso.add(head);
    head.scale.setScalar(o.headScale ?? 1.1); // a slightly big head reads better at this size
    head.add(new THREE.Mesh(GEO.head, M));
    return { root, scale, body, hips, torso, head };
  };
  const { root, scale, body, hips, torso, head } = rig();
  const collarGeo = () => {
    const collar = {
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
    }[kind];
    if (collar) {
      torso.add(new THREE.Mesh(GEO[collar], M2));
    }
  };
  collarGeo();
  const hairGeo = () => {
    const hs = look.hairStyle;
    if (look.hood) {
      head.add(new THREE.Mesh(GEO.hood, M2));
    } else if (o.helmet) {
      if (look.kettle) {
        head.add(new THREE.Mesh(GEO.kettle, M));
        head.add(new THREE.Mesh(GEO.kettleBrim, M));
      } else {
        head.add(new THREE.Mesh(GEO.helmet, M));
      }
    } else if (hs === "bob" || hs === "long") {
      head.add(new THREE.Mesh(GEO[hs], M2));
    } else if (hs === "tail") {
      head.add(new THREE.Mesh(GEO.bob, M2));
      const t = new THREE.Mesh(GEO.tail, M);
      t.position.set(0, 0.2, -0.12);
      t.rotation.x = 0.35;
      head.add(t);
    } else if (hs === "bun") {
      head.add(new THREE.Mesh(GEO.bob, M2));
      const b = new THREE.Mesh(GEO.bun, M);
      b.position.set(0, 0.25, -0.08);
      head.add(b);
    } else if (hs === "cap") {
      head.add(new THREE.Mesh(GEO.cap, M));
      head.add(new THREE.Mesh(GEO.brim, M));
    } else if (hs === "knit") {
      head.add(new THREE.Mesh(GEO.cap, M)); // a knitted cap: no peak
    } else if (hs === "wizard") {
      head.add(new THREE.Mesh(GEO.wizHat, M2));
      head.add(new THREE.Mesh(GEO.wizBrim, M));
    }
    if (look.longBeard) {
      head.add(new THREE.Mesh(GEO.longBeard, M));
    }
  };
  hairGeo();
  const limbs = () => {
    const limb = (limbParent, x, y, geoA, geoB, lenA) => {
      const a = new THREE.Group();
      a.position.set(x, y, 0);
      limbParent.add(a);
      a.add(new THREE.Mesh(GEO[geoA], M));
      const b = new THREE.Group();
      b.position.y = -lenA;
      a.add(b);
      b.add(new THREE.Mesh(GEO[geoB], M));
      return [a, b];
    };
    const legs = [-1, 1].map((s) =>
      limb(hips, 0.09 * s, -0.02, "thigh", "shin", 0.42)
    );
    let sw = 0.188;
    if (F.torso === "puffer") {
      sw = 0.215;
    } else if (F.torso === "slim") {
      sw = 0.175;
    }
    const arms = [-1, 1].map((s) => {
      const [a, b] = limb(
        torso,
        sw * s,
        0.4,
        "upper",
        s < 0 ? "foreL" : "foreR",
        0.28
      );
      a.rotation.z = -0.07 * s;
      return [a, b];
    });
    return { legs, arms };
  };
  const { legs, arms } = limbs();
  const bags = () => {
    // bags
    const bagR = r();
    if (o.bag !== false && !o.seated) {
      if (o.backpack || (!o.noBag && bagR < 0.18)) {
        const b = new THREE.Mesh(GEO.backpack, M);
        b.position.set(0, 0.25, -0.18);
        torso.add(b);
      } else if (o.noBag) {
        /* none */
      } else if (bagR < 0.38) {
        const b = new THREE.Mesh(GEO.shoulderBag, M);
        b.position.set(-0.22, -0.08, 0.0);
        hips.add(b);
      } else if (bagR < 0.48) {
        const b = new THREE.Mesh(GEO.shopBag, M);
        b.position.set(0, -0.33, 0.02);
        arms[0][1].add(b);
      }
    }
  };
  bags();
  const umbrella = () => {
    // umbrella in the right hand (held in front of the chest)
    let umbKind = o.umb;
    if (!umbKind) {
      if (r() < 0.55) {
        umbKind = "clear";
      } else if (r() < 0.72) {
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
    const p: {
      root: THREE.Group;
      body: THREE.Group;
      hips: THREE.Group;
      torso: THREE.Group;
      head: THREE.Group;
      legs: THREE.Group[][];
      arms: THREE.Group[][];
      umb: THREE.Group | null;
      phase: number;
      scale: number;
      fixed: Record<string, number[]>;
      seed: number;
      stride: number;
      seated?: boolean;
      tip?: THREE.Mesh;
      smoker?: boolean;
    } = {
      root,
      body,
      hips,
      torso,
      head,
      legs,
      arms,
      umb: null,
      phase: r() * 6.28,
      scale,
      fixed: {},
      seed,
      stride,
    };
    return { umbKind, p };
  };
  const { umbKind, p } = umbrella();
  const umbUse = () => {
    if (umbKind !== "none" && !look.hood) {
      const umb = new THREE.Group();
      umb.position.set(0.15, 0.06, 0.3);
      torso.add(umb);
      const um =
        umbKind === "clear"
          ? clearUmb()
          : mat({
              map: umbTex(Math.trunc(r() * UMB_COLORS.length)),
              side: THREE.DoubleSide,
            });
      const st = new THREE.Mesh(GEO.stick, STICK);
      st.position.y = 0.4;
      umb.add(st);
      const cn = new THREE.Mesh(GEO.canopy, um);
      cn.position.y = 0.95;
      umb.add(cn);
      p.umb = umb;
      p.fixed.arm1 = [-0.2, -1.35];
    }
  };
  umbUse();
  const phone = () => {
    if (o.phone) {
      p.fixed.arm0 = [-0.35, -2.0];
      arms[0][0].rotation.z = 0.35;
      const ph = new THREE.Mesh(GEO.phone, PHONE);
      ph.position.set(0.0, -0.33, 0.03);
      arms[0][1].add(ph);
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
    if (o.smoke) {
      const tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.02, 0.02),
        mat({ color: "#ff7a2a", unlit: true, intensity: 2 })
      );
      tip.position.set(0, -0.34, 0.03);
      arms[0][1].add(tip);
      p.tip = tip;
      p.smoker = true;
    }
  };
  smoke();
  parent.add(root);
  return p;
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
  const v = VILLAGERS.find((p) => p.name === name);
  if (!v) {
    throw new Error(`villager: no such person "${name}"`);
  }
  return v;
}
// pages registered for the bake: the site's own look pipeline run from
// the table, so the file carries exactly the pixels the site would paint
for (const v of VILLAGERS) {
  defineSprite(
    `person-${v.name}`,
    TEX,
    TEX,
    (g) => {
      const d = deriveLook(v.seed, v.o);
      paintPerson(g, d.look, d.r);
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
const paintUmbrella = (g: CanvasRenderingContext2D, c: string) => {
  g.fillStyle = c;
  g.fillRect(0, 0, 16, 8);
  for (let x = 0; x < 16; x += 2) {
    g.fillStyle = shade(c, 0.7);
    g.fillRect(x, 0, 1, 8);
  }
  g.fillStyle = shade(c, 1.4);
  g.fillRect(0, 0, 16, 2);
  g.fillStyle = shade(c, 0.5);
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
for (const c of UMB_COLORS) {
  defineSprite(
    `umbrella-${c.slice(1)}`,
    16,
    8,
    (g) => paintUmbrella(g, c),
    true
  );
}
const umbTex = (i: number) => spriteTex(`umbrella-${UMB_COLORS[i].slice(1)}`);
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
  p,
  { legs = -1.45, knees = 1.45, arms = [-0.7, -0.8] } = {}
) {
  p.seated = true;
  for (const [a, b] of p.legs) {
    a.rotation.x = legs;
    b.rotation.x = knees;
  }
  p.fixed.arm0 = arms;
  p.fixed.arm1 = arms;
}

// walk cycle (speed in m/s) or idle when speed is 0
export function animate(p, speed, dt, t) {
  const moving = speed > 0.05;
  const k = moving ? Math.min(1, speed / 1.1) : 0;
  p.phase += (dt * speed * 4.6) / p.scale;
  const s = Math.sin(p.phase),
    c = Math.cos(p.phase);
  if (!p.seated) {
    const st = 0.48 * p.stride; // shorter steps in a skirt or long coat
    p.legs[0][0].rotation.x = -s * st * k;
    p.legs[1][0].rotation.x = s * st * k;
    p.legs[0][1].rotation.x = 0.04 + Math.max(0, c) * 0.85 * k;
    p.legs[1][1].rotation.x = 0.04 + Math.max(0, -c) * 0.85 * k;
    p.body.position.y = (Math.abs(c) - 0.6) * 0.04 * k;
    p.hips.rotation.y = -s * 0.07 * k;
    p.torso.rotation.y = s * 0.12 * k;
    p.hips.rotation.z = c * 0.03 * k;
    p.torso.rotation.x =
      0.05 * k + (moving ? 0 : Math.sin(t * 1.7 + p.phase) * 0.012);
  }
  const arm = (i, sw) => {
    const f = p.fixed[`arm${i}`];
    if (f) {
      p.arms[i][0].rotation.x = f[0];
      p.arms[i][1].rotation.x = f[1];
      return;
    }
    p.arms[i][0].rotation.x = sw * 0.42 * k;
    p.arms[i][1].rotation.x = -0.18 - Math.max(0, -sw) * 0.45 * k;
  };
  arm(0, s);
  arm(1, -s);
  if (p.smoker) {
    // a drag every few seconds
    const q = (t * 0.22 + p.phase) % 1,
      up = q < 0.25 ? Math.sin((q / 0.25) * Math.PI) : 0;
    p.arms[0][0].rotation.x = -0.1 - up * 0.45;
    p.arms[0][1].rotation.x = -0.4 - up * 1.75;
    p.arms[0][0].rotation.z = 0.1 + up * 0.35;
  }
  if (p.wave) {
    p.arms[1][0].rotation.x = -1.1 + Math.sin(t * 3.2) * 0.75;
    p.arms[1][1].rotation.x = -0.15;
  }
  if (p.cook) {
    p.arms[0][1].rotation.x = -1.2 + Math.sin(t * 5) * 0.25;
    p.arms[1][1].rotation.x = -1.1 + Math.sin(t * 3.3 + 1) * 0.2;
  }
  if (moving) {
    p.head.rotation.y *= 0.9;
  } else {
    p.head.rotation.y = Math.sin(t * 0.4 + p.phase) * 0.35 + (p.look || 0);
  }
  if (p.umb) {
    p.umb.rotation.z = Math.sin(p.phase * 0.5) * 0.04 * k;
  }
}
