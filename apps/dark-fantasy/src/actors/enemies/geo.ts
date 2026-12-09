// The foes' geometry: flat-shaded boxes and lofts each mapped into a cell of the page, the bat's
// wing rebuilt from its bones every frame, and the parts of each kind, built once.
import * as THREE from "three";
import type { CellName } from "./paint.ts";
import { CELL } from "./paint.ts";
import type { BatWing, Vec2, WingPose } from "./types.ts";
import { ringAngle } from "@df/core/math/ring.ts";

// ---------- geometry: flat-shaded faces, each mapped into a cell of the page ----------
/** a vertex: [x, y, z] */
type Point = number[];
interface BoxOpts {
  kt?: number;
  kb?: number;
  front?: CellName;
  top?: CellName;
  skip?: string;
}
interface LoftOpts {
  capTop?: boolean;
  capBot?: boolean;
  a0?: number;
}
type GeometryBuilder = ReturnType<typeof makeGB>;
function makeGB() {
  return {
    p: [] as number[],
    uv: [] as number[],
    tri(a: Point, b: Point, c: Point, uvA: Vec2, uvB: Vec2, uvC: Vec2) {
      this.p.push(...a, ...b, ...c);
      this.uv.push(...uvA, ...uvB, ...uvC);
      return this;
    },
    U(cell: CellName, s: number, t: number): Vec2 {
      void this.p;
      const [cellX, cellY] = CELL[cell];
      return [(cellX + 0.03 + s * 0.94) / 4, 1 - (cellY + 0.03 + t * 0.94) / 4];
    },
    // a b c d going round counter-clockwise seen from outside, a at the bottom left
    quad(
      a: Point,
      b: Point,
      c: Point,
      d: Point,
      cell: CellName,
      [s0, t0, s1, t1] = [0, 0, 1, 1]
    ) {
      return this.tri(
        a,
        b,
        c,
        this.U(cell, s0, t1),
        this.U(cell, s1, t1),
        this.U(cell, s1, t0)
      ).tri(
        a,
        c,
        d,
        this.U(cell, s0, t1),
        this.U(cell, s1, t0),
        this.U(cell, s0, t0)
      );
    },
    // a box; kt / kb shrink its top / bottom about the middle (tapered limbs); front: the +z face's cell
    box(
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      cell: CellName,
      {
        kt: topScale = 1,
        kb: bottomScale = 1,
        front = cell,
        top = cell,
        skip = "",
      }: BoxOpts = {}
    ) {
      const centerX = (x0 + x1) / 2,
        centerZ = (z0 + z1) / 2,
        taper = (x: number, y: number, z: number) => {
          const scale = y === y1 ? topScale : bottomScale;
          return [
            centerX + (x - centerX) * scale,
            y,
            centerZ + (z - centerZ) * scale,
          ];
        };
      const a = taper(x0, y0, z1),
        b = taper(x1, y0, z1),
        c = taper(x1, y1, z1),
        d = taper(x0, y1, z1),
        e = taper(x1, y0, z0),
        f = taper(x0, y0, z0),
        g = taper(x0, y1, z0),
        h = taper(x1, y1, z0);
      if (!skip.includes("f")) {
        this.quad(a, b, c, d, front);
      }
      if (!skip.includes("k")) {
        this.quad(e, f, g, h, cell);
      }
      if (!skip.includes("r")) {
        this.quad(b, e, h, c, cell);
      }
      if (!skip.includes("l")) {
        this.quad(f, a, d, g, cell);
      }
      if (!skip.includes("t")) {
        this.quad(d, c, h, g, top);
      }
      if (!skip.includes("b")) {
        this.quad(f, e, b, a, cell);
      }
      return this;
    },
    // rings from the top down: [y, rx, rz, cz]; n sides, the front (+z) first
    loft(
      rings: number[][],
      cell: CellName,
      sides = 8,
      { capTop = false, capBot = false, a0: startAngle = 0 }: LoftOpts = {}
    ) {
      const ringPoint = (j: number, i: number) => {
        const [y, radiusX, radiusZ, offsetZ = 0] = rings[j],
          angle = ringAngle(i, sides, 0, startAngle);
        return [
          Math.sin(angle) * radiusX,
          y,
          Math.cos(angle) * radiusZ + offsetZ,
        ];
      };
      const ringCount = rings.length;
      for (let j = 0; j < ringCount - 1; j += 1) {
        for (let i = 0; i < sides; i += 1) {
          this.quad(
            ringPoint(j + 1, i),
            ringPoint(j + 1, i + 1),
            ringPoint(j, i + 1),
            ringPoint(j, i),
            cell,
            [
              i / sides,
              j / (ringCount - 1),
              (i + 1) / sides,
              (j + 1) / (ringCount - 1),
            ]
          );
        }
      }
      const cap = (ring: number, facingUp: boolean) => {
        const [y, , , offsetZ = 0] = rings[ring],
          center = [0, y, offsetZ],
          centerUv = this.U(cell, 0.5, 0.5);
        for (let i = 0; i < sides; i += 1) {
          const point = ringPoint(ring, i),
            nextPoint = ringPoint(ring, i + 1);
          if (facingUp) {
            this.tri(
              center,
              point,
              nextPoint,
              centerUv,
              this.U(cell, 0, 1),
              this.U(cell, 1, 1)
            );
          } else {
            this.tri(
              center,
              nextPoint,
              point,
              centerUv,
              this.U(cell, 1, 1),
              this.U(cell, 0, 1)
            );
          }
        }
      };
      if (capTop) {
        cap(0, true);
      }
      if (capBot) {
        cap(ringCount - 1, false);
      }
      return this;
    },
    build() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(this.p, 3)
      );
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
      geometry.computeVertexNormals(); // not indexed: every face keeps its own normal
      return geometry;
    },
  };
}
// mirror a geometry left to right (and turn its triangles round so they still face out)
function _mirrorX(geometry: THREE.BufferGeometry) {
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    positions.setX(i, -positions.getX(i));
  }
  const order: number[] = [];
  for (let i = 0; i < positions.count; i += 3) {
    order.push(i, i + 2, i + 1);
  }
  return reorder(geometry, order);
}
function reorder(geometry: THREE.BufferGeometry, order: number[]) {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "uv"]) {
    const attr = geometry.attributes[name],
      { itemSize } = attr,
      arr = new Float32Array(order.length * itemSize);
    order.forEach((from: number, i: number) => {
      for (let c = 0; c < itemSize; c += 1) {
        arr[i * itemSize + c] = attr.array[from * itemSize + c];
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
  }
  out.computeVertexNormals();
  return out;
}

// ---------- a bat's wing, built from its frame of bones every frame ----------
// Left wing (+x) in the torso's space: the upper arm runs out and a little forward from the shoulder, the forearm
// angles back as the wing folds, three fingers fan from the wrist, and the membrane is stretched from the fingers
// back to the hip. a: the arm's beat angle; ao: the hand's (it lags, so the beat runs out along the wing like a
// wave); fold: 0 spread .. 1 tucked; sweep: swept back for a dive. The bones are thin fins standing out of the
// membrane (not lying on it, so the two never fight for the same pixels).
export const WING_TRIS = 5 + 5 * 2;
const WUV = {
  S: [0.02, 0.1],
  E: [0.35, 0.02],
  Wr: [0.6, 0.02],
  F1: [0.98, 0.06],
  F2: [0.85, 0.98],
  F3: [0.55, 0.98],
  B: [0.08, 0.98],
} satisfies Record<string, Vec2>;
export function wing(
  batWing: BatWing,
  { a: armAngle, ao: handAngle, fold, sweep }: WingPose
) {
  const { sd: side } = batWing,
    shoulder = [0.07, 0.035, 0.07],
    positions: number[] = [],
    uvs: number[] = [],
    cell = CELL.wing;
  const { fur } = CELL;
  const U = (cellXY: Vec2, s: number, t: number) => [
    (cellXY[0] + 0.03 + s * 0.94) / 4,
    1 - (cellXY[1] + 0.03 + t * 0.94) / 4,
  ];
  // the frame, flat (x out, z forward)
  const armDir = 0.28 - sweep * 0.7,
    elbow = [
      shoulder[0] + 0.22 * Math.cos(armDir),
      shoulder[2] + 0.22 * Math.sin(armDir),
    ];
  const forearmDir = armDir - 0.3 - 1.55 * fold,
    wrist = [
      elbow[0] + 0.32 * Math.cos(forearmDir),
      elbow[1] + 0.32 * Math.sin(forearmDir),
    ];
  const spread = 1 - 0.72 * fold,
    reach = 1 - 0.42 * fold;
  const fingers = [
    [0.4, 0.47],
    [-0.45, 0.42],
    [-1.15, 0.32],
  ].map(([fanAngle, fingerLen]) => [
    wrist[0] + fingerLen * reach * Math.cos(forearmDir + fanAngle * spread),
    wrist[1] + fingerLen * reach * Math.sin(forearmDir + fanAngle * spread),
  ]);
  const hip = [0.06, -0.21];
  // lift each point by its beat (inner: a, the hand: ao) about the body's long axis through the shoulder
  const raise = (point: number[], ang: number) => {
    const dx = point[0] - shoulder[0];
    return [
      shoulder[0] + dx * Math.cos(ang),
      shoulder[1] + dx * Math.sin(ang),
      point[1],
    ];
  };
  const shoulderPt = [shoulder[0], shoulder[1], shoulder[2]],
    elbowPt = raise(elbow, armAngle),
    wristPt = raise(wrist, handAngle),
    fingerPts = fingers.map((point) => raise(point, handAngle)),
    hipPt = [hip[0], -0.01, hip[1]];
  const mirror = (point: Point) => [point[0] * side, point[1], point[2]];
  const tri = (
    p0: Point,
    p1: Point,
    p2: Point,
    u0: number[],
    u1: number[],
    u2: number[]
  ) => {
    let q1 = p1,
      q2 = p2,
      v1 = u1,
      v2 = u2;
    if (side < 0) {
      q1 = p2;
      q2 = p1;
      v1 = u2;
      v2 = u1;
    }
    positions.push(...mirror(p0), ...mirror(q1), ...mirror(q2));
    uvs.push(...u0, ...v1, ...v2);
  };
  const uvAt = (key: keyof typeof WUV) => U(cell, ...WUV[key]);
  tri(wristPt, fingerPts[0], fingerPts[1], uvAt("Wr"), uvAt("F1"), uvAt("F2"));
  tri(wristPt, fingerPts[1], fingerPts[2], uvAt("Wr"), uvAt("F2"), uvAt("F3"));
  tri(wristPt, fingerPts[2], hipPt, uvAt("Wr"), uvAt("F3"), uvAt("B"));
  tri(wristPt, hipPt, elbowPt, uvAt("Wr"), uvAt("B"), uvAt("E"));
  tri(elbowPt, hipPt, shoulderPt, uvAt("E"), uvAt("B"), uvAt("S"));
  // bones: fins along the arm, forearm and fingers
  const nrm = (ang: number) => [-Math.sin(ang), Math.cos(ang), 0];
  const fin = (from: Point, to: Point, ang: number, halfWidth: number) => {
    const normal = nrm(ang),
      fromLo = [
        from[0] - normal[0] * halfWidth,
        from[1] - normal[1] * halfWidth,
        from[2],
      ],
      toLo = [
        to[0] - normal[0] * halfWidth * 0.6,
        to[1] - normal[1] * halfWidth * 0.6,
        to[2],
      ],
      toHi = [
        to[0] + normal[0] * halfWidth * 0.6,
        to[1] + normal[1] * halfWidth * 0.6,
        to[2],
      ],
      fromHi = [
        from[0] + normal[0] * halfWidth,
        from[1] + normal[1] * halfWidth,
        from[2],
      ];
    tri(fromLo, toLo, toHi, U(fur, 0, 1), U(fur, 1, 1), U(fur, 1, 0));
    tri(fromLo, toHi, fromHi, U(fur, 0, 1), U(fur, 1, 0), U(fur, 0, 0));
  };
  fin(shoulderPt, elbowPt, armAngle, 0.022);
  fin(elbowPt, wristPt, (armAngle + handAngle) / 2, 0.018);
  for (const fingerPt of fingerPts) {
    fin(wristPt, fingerPt, handAngle, 0.012);
  }
  const { g: geometry } = batWing,
    posAttr = geometry.attributes.position,
    uvAttr = geometry.attributes.uv;
  posAttr.array.set(positions);
  uvAttr.array.set(uvs);
  posAttr.needsUpdate = true;
  uvAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

let GEO: Record<string, THREE.BufferGeometry> | null = null;
export function geo() {
  if (GEO) {
    return GEO;
  }
  const built: Record<string, THREE.BufferGeometry> = {};
  // the grave thrall
  built.pelvis = makeGB()
    .box(-0.17, -0.07, -0.1, 0.17, 0.08, 0.1, "bone", { kb: 0.7 })
    .build();
  built.rag = makeGB()
    .quad(
      [-0.14, -0.36, 0.1],
      [0.14, -0.36, 0.1],
      [0.16, 0.05, 0.1],
      [-0.16, 0.05, 0.1],
      "rag"
    )
    .quad(
      [0.15, -0.3, -0.1],
      [-0.15, -0.3, -0.1],
      [-0.16, 0.05, -0.1],
      [0.16, 0.05, -0.1],
      "rag"
    )
    .build();
  built.spine = makeGB().box(-0.05, 0, -0.05, 0.05, 0.22, 0.04, "bone").build();
  built.ribs = makeGB()
    .loft(
      [
        [0.36, 0.1, 0.08, 0],
        [0.3, 0.2, 0.13, 0.01],
        [0.16, 0.21, 0.13, 0.02],
        [0.03, 0.15, 0.1, 0.01],
      ],
      "ribs",
      10
    )
    .build();
  built.collar = makeGB()
    .box(-0.25, 0.3, -0.04, 0.25, 0.37, 0.05, "bone")
    .build();
  built.shroud = makeGB()
    .quad(
      [0.25, -0.98, -0.1],
      [-0.25, -0.98, -0.1],
      [-0.2, 0, 0],
      [0.2, 0, 0],
      "shroud"
    )
    .build();
  built.neck = makeGB().box(-0.04, 0, -0.04, 0.04, 0.08, 0.04, "bone").build();
  built.cranium = makeGB()
    .loft(
      [
        [0.27, 0.03, 0.03],
        [0.25, 0.09, 0.1],
        [0.19, 0.12, 0.13],
        [0.11, 0.115, 0.125],
        [0.05, 0.095, 0.105],
      ],
      "bone",
      8,
      { capTop: true, capBot: true }
    )
    .build();
  built.face = makeGB()
    .box(-0.085, 0.02, 0.0, 0.085, 0.17, 0.128, "bone", {
      front: "skull",
      kb: 0.85,
    })
    .build();
  built.jaw = makeGB()
    .box(-0.07, -0.05, -0.01, 0.07, 0.0, 0.115, "bone", { kb: 0.85 })
    .build();
  built.eye = makeGB()
    .box(-0.03, -0.026, 0, 0.03, 0.026, 0.016, "glow")
    .build();
  built.upper = makeGB()
    .box(-0.045, -0.3, -0.045, 0.045, 0.03, 0.045, "bone", { kb: 0.7 })
    .build();
  built.fore = makeGB()
    .box(-0.04, -0.28, -0.04, 0.04, 0.0, 0.04, "bone", { kb: 0.75 })
    .build();
  built.hand = makeGB()
    .box(-0.045, -0.12, -0.025, 0.045, 0.0, 0.055, "bone", { kb: 0.55 })
    .build();
  built.thigh = makeGB()
    .box(-0.058, -0.42, -0.058, 0.058, 0.03, 0.058, "bone", { kb: 0.7 })
    .build();
  built.shin = makeGB()
    .box(-0.05, -0.43, -0.05, 0.05, 0.0, 0.05, "bone", { kb: 0.75 })
    .build();
  built.foot = makeGB()
    .box(-0.055, -0.06, -0.05, 0.055, 0.0, 0.16, "bone", { kt: 0.9 })
    .build();
  const sword = makeGB()
    .box(-0.024, -0.035, -0.09, 0.024, 0.035, 0.08, "strap")
    .box(-0.15, -0.03, 0.08, 0.15, 0.03, 0.12, "rust")
    .box(-0.05, -0.012, 0.12, 0.05, 0.012, 0.86, "blade");
  const triUvs = (
    builder: GeometryBuilder,
    cell: CellName
  ): [Vec2, Vec2, Vec2] => [
    builder.U(cell, 0, 1),
    builder.U(cell, 1, 1),
    builder.U(cell, 0.5, 0),
  ];
  sword
    .tri(
      [-0.05, 0.012, 0.86],
      [0.05, 0.012, 0.86],
      [0, 0, 0.98],
      ...triUvs(sword, "blade")
    )
    .tri(
      [0.05, -0.012, 0.86],
      [-0.05, -0.012, 0.86],
      [0, 0, 0.98],
      ...triUvs(sword, "blade")
    );
  built.sword = sword.build();
  built.buckler = makeGB()
    .loft(
      [
        [0.025, 0.21, 0.21],
        [-0.025, 0.21, 0.21],
      ],
      "wood",
      8,
      { capTop: true, capBot: true }
    )
    .build()
    .rotateZ(-Math.PI / 2);
  built.helm = makeGB()
    .loft(
      [
        [0.31, 0.02, 0.02],
        [0.29, 0.1, 0.11],
        [0.22, 0.135, 0.145],
        [0.175, 0.21, 0.22],
        [0.155, 0.2, 0.21],
      ],
      "rust",
      8,
      { capTop: true, capBot: true }
    )
    .build();
  // the gloom bat (built along +z, its belly down)
  built.batBody = makeGB()
    .loft(
      [
        [0.21, 0.045, 0.045],
        [0.15, 0.115, 0.1],
        [0.05, 0.13, 0.115],
        [-0.07, 0.11, 0.095],
        [-0.18, 0.06, 0.055],
        [-0.22, 0.02, 0.02],
      ],
      "fur",
      8,
      { capTop: true, capBot: true }
    )
    .build()
    .rotateX(Math.PI / 2);
  built.batHead = makeGB()
    .loft(
      [
        [0.1, 0.035, 0.03],
        [0.07, 0.08, 0.075],
        [0.0, 0.085, 0.08],
        [-0.05, 0.06, 0.06],
      ],
      "fur",
      8,
      { capTop: true, capBot: true }
    )
    .build()
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0);
  built.batSnout = makeGB()
    .box(-0.038, -0.035, 0.07, 0.038, 0.012, 0.135, "fur", { kt: 0.8 })
    .box(-0.018, -0.008, 0.132, 0.018, 0.012, 0.142, "strap")
    .build();
  built.batJaw = makeGB()
    .box(-0.032, -0.03, 0.0, 0.032, -0.006, 0.075, "fur")
    .box(-0.028, -0.004, 0.058, -0.016, 0.03, 0.07, "bone", { kt: 0.2 })
    .box(0.016, -0.004, 0.058, 0.028, 0.03, 0.07, "bone", { kt: 0.2 })
    .build();
  const ears = makeGB();
  for (const side of [-1, 1]) {
    const a = [side * 0.025, 0.05, 0.01],
      b = [side * 0.085, 0.035, -0.04],
      c = [side * 0.095, 0.22, -0.06];
    ears
      .tri(a, b, c, ...triUvs(ears, "wing"))
      .tri(b, a, c, ...triUvs(ears, "wing"));
  }
  built.batEars = ears.build();
  built.batEye = makeGB()
    .box(-0.02, -0.017, 0, 0.02, 0.017, 0.012, "glow")
    .build();
  built.batLeg = makeGB()
    .box(-0.012, -0.13, -0.012, 0.012, 0, 0.012, "fur")
    .box(-0.022, -0.15, -0.01, 0.022, -0.13, 0.05, "bone", { kt: 0.6 })
    .build();
  const tail = makeGB();
  {
    const a = [0.05, 0, 0.02],
      b = [-0.05, 0, 0.02],
      c = [0, -0.02, -0.26];
    tail
      .tri(a, b, c, ...triUvs(tail, "wing"))
      .tri(b, a, c, ...triUvs(tail, "wing"));
  }
  built.batTail = tail.build();
  // the barrow brute
  built.bPelvis = makeGB()
    .box(-0.3, -0.12, -0.2, 0.3, 0.16, 0.2, "plate", { kb: 0.85 })
    .build();
  built.bLoin = makeGB()
    .quad(
      [-0.24, -0.62, 0.21],
      [0.24, -0.62, 0.21],
      [0.26, 0.06, 0.21],
      [-0.26, 0.06, 0.21],
      "rag"
    )
    .quad(
      [0.26, -0.55, -0.21],
      [-0.26, -0.55, -0.21],
      [-0.27, 0.06, -0.21],
      [0.27, 0.06, -0.21],
      "rag"
    )
    .build();
  built.bBelly = makeGB()
    .box(-0.25, 0, -0.18, 0.25, 0.27, 0.19, "flesh")
    .build();
  built.bTorso = makeGB()
    .loft(
      [
        [0.74, 0.2, 0.15, 0.02],
        [0.66, 0.44, 0.3, 0.04],
        [0.45, 0.47, 0.33, 0.06],
        [0.2, 0.38, 0.29, 0.04],
        [0.0, 0.3, 0.22, 0.02],
      ],
      "plate",
      8,
      { capTop: true, capBot: true }
    )
    .build();
  built.bPaul = makeGB()
    .box(-0.2, -0.1, -0.23, 0.2, 0.16, 0.23, "plate", { kt: 0.7 })
    .build();
  built.bHead = makeGB()
    .box(-0.15, 0, -0.14, 0.15, 0.31, 0.16, "rust", {
      kt: 0.82,
      front: "plate",
    })
    .build();
  built.bHorn = makeGB()
    .box(-0.04, 0, -0.04, 0.04, 0.34, 0.04, "horn", { kt: 0.15 })
    .build();
  built.bSlit = makeGB()
    .box(-0.11, -0.022, 0, 0.11, 0.022, 0.012, "glow")
    .build();
  built.bUpper = makeGB()
    .box(-0.11, -0.5, -0.11, 0.11, 0.05, 0.11, "flesh", { kb: 0.8 })
    .build();
  built.bFore = makeGB()
    .box(-0.1, -0.48, -0.1, 0.1, 0, 0.1, "plate", { kb: 0.85 })
    .build();
  built.bHand = makeGB()
    .box(-0.09, -0.17, -0.07, 0.09, 0, 0.09, "flesh", { kb: 0.8 })
    .build();
  built.bThigh = makeGB()
    .box(-0.13, -0.52, -0.13, 0.13, 0.04, 0.13, "strap", { kb: 0.8 })
    .build();
  built.bShin = makeGB()
    .box(-0.12, -0.55, -0.12, 0.12, 0, 0.13, "plate", { kb: 0.85 })
    .build();
  built.bFoot = makeGB()
    .box(-0.13, -0.09, -0.12, 0.13, 0, 0.27, "plate", { kt: 0.85 })
    .build();
  built.maul = makeGB()
    .box(-0.035, -0.035, -0.35, 0.035, 0.035, 1.2, "strap")
    .box(-0.17, -0.2, 1.12, 0.17, 0.2, 1.62, "stone")
    .box(-0.19, -0.22, 1.1, 0.19, 0.22, 1.18, "rust")
    .box(-0.19, -0.22, 1.56, 0.19, 0.22, 1.64, "rust")
    .build();
  GEO = built;
  return GEO;
}
