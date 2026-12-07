// The people's geometry: lofted rings for torso, hips, head and hair, lathe limbs and the small
// uv-boxed parts, flat shaded and mapped into the regions of the page.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ATLAS_UNITS, REGIONS } from "./atlas.ts";

// a loft of elliptical rings (top to bottom), front (+z) in the middle of the texture region.
// ring: [y, rx, rz, cz = 0, nose = 0]; th0..th1 limits the angle (0 is the front, pi the back),
// so hair shells and hoods can wrap round the back and leave the face open
type Ring = [y: number, rx: number, rz: number, cz?: number, nose?: number];
export type Rng = () => number;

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
export const GEO = (() => {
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
export type GeoName = keyof typeof GEO;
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
