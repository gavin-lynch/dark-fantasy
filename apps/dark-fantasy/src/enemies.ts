// The dead of Hollowmere, risen in the long dusk. Rigid segmented bodies like the PS1's (every part its own
// low-poly mesh on a joint, flat shaded, all painted on one small 128 px page), each run by a little state machine:
//  - Grave thralls: skeletons with notched swords (some with a rusty helm and a buckler). They wander near home,
//    spot you, rattle and shamble over, raise the sword (eyes flare: your cue to roll), and cut. Three hits and they
//    fall apart into bones that bounce, settle and sink away. In the graveyard they lie under the turf and claw
//    their way up when you come close.
//  - Gloom bats: hang in the air, circle you, then swoop at you. One hit. Their wings are a real bat's frame (arm,
//    forearm, three fingers) with the membrane stretched between, rebuilt each frame as they beat, fold and sweep.
//  - Barrow brutes: hulking armoured dead with a stone maul. Slow, with a long wind-up and a ground slam that
//    throws you from 2.6 m. Eight hits; only the overhead chop (or every third hit) staggers one.
// Thralls and brutes are kinematic capsules on Rapier's character controller (steps, slopes, walls, props), and
// won't walk off a ledge or into deep water. They only think while you're within 70 m, stay on a leash round
// home, stay destroyed once destroyed (a cleared place stays cleared), and at dawn they all crumble.
import * as THREE from "three";
import { mat, rng, ps1Texture } from "@df/engine/ps1.ts";
import { defineSprite, spriteTex } from "@df/engine/textures.ts";
import { RAPIER, GROUP, groups, flags, GRAVITY } from "@df/engine/physics.ts";
import { blobShadow } from "@df/kit/shadow.ts";
import { damp, wrapA } from "@df/engine/motion.ts";
import { clamp } from "@df/engine/v3.ts";

type Vec2 = [number, number];
type KindKey = "thrall" | "brute" | "bat";
interface KindStats {
  hp: number;
  h?: number;
  r?: number;
  sight?: number;
  eye?: string;
  atk?: number;
  wind?: number;
  rec?: number;
  stag?: number;
  turn?: number;
  dmg?: number;
  knock?: number;
  lunge?: number;
}
interface EnemyFoe {
  kind: KindKey;
  K: KindStats;
  home: THREE.Vector3;
  o: Record<string, unknown>;
  seed: number;
  alive?: boolean;
  state?: string;
  pos?: THREE.Vector3;
  hp?: number;
  root?: THREE.Object3D;
  J?: Record<string, THREE.Object3D>;
  parts?: THREE.Object3D[];
  r?: () => number;
  yaw?: number;
  st?: number;
  cd?: number;
  flash?: number;
  speed?: number;
  phase?: number;
  vel?: THREE.Vector3;
  body?: import("@dimforge/rapier3d-compat").RigidBody;
  col?: import("@dimforge/rapier3d-compat").Collider;
  mat?: ReturnType<typeof mat>;
  thin?: ReturnType<typeof mat>;
  eyeMat?: ReturnType<typeof mat>;
  eyeCol?: THREE.Color;
  shadow?: THREE.Object3D;
  wings?: unknown[];
  wp?: Record<string, number>;
  prevYaw?: number;
  circT?: number;
  [key: string]: unknown;
}

const ease = (x) => x * x * (3 - 2 * x);
const pick = (rand, options) => options[Math.trunc(rand() * options.length)];

// ---------- the page: 4 x 4 cells of 32 px ----------
const CELL = {
  bone: [0, 0],
  skull: [1, 0],
  ribs: [2, 0],
  rust: [3, 0],
  rag: [0, 1],
  wood: [1, 1],
  fur: [2, 1],
  wing: [3, 1],
  plate: [0, 2],
  flesh: [1, 2],
  stone: [2, 2],
  horn: [3, 2],
  strap: [0, 3],
  shroud: [1, 3],
  glow: [2, 3],
  blade: [3, 3],
};
const shade = (hex, factor) => {
  const color = new THREE.Color(hex).multiplyScalar(factor);
  return `rgb(${Math.trunc(Math.min(255, color.r * 255))},${Math.trunc(Math.min(255, color.g * 255))},${Math.trunc(
    Math.min(255, color.b * 255)
  )})`;
};
function paint(ctx) {
  const rand = rng(4242);
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h))
    );
  };
  const disc = (cx, cy, rad, color) => {
    for (let j = -rad; j <= rad; j += 1) {
      for (let i = -rad; i <= rad; i += 1) {
        if (i * i + j * j <= rad * rad) {
          rect(cx + i, cy + j, 1, 1, color);
        }
      }
    }
  };
  const cells = {
    bone() {
      // ivory, grooved
      rect(0, 0, 32, 32, "#e6dabc");
      for (let i = 0; i < 50; i += 1) {
        rect(
          rand() * 32,
          rand() * 32,
          1,
          2 + rand() * 4,
          pick(rand, ["#c8b894", "#f6eed8", "#b8a47e"])
        );
      }
      rect(0, 0, 32, 1, "#a8946c");
      rect(0, 31, 32, 1, "#a8946c");
      rect(0, 15, 32, 1, "#cbb890");
    },
    skull() {
      // brow, deep sockets, the nose hole, a row of teeth
      rect(0, 0, 32, 32, "#e6dabc");
      rect(0, 0, 32, 4, "#f6eed8");
      for (const x of [4, 18]) {
        rect(x, 8, 10, 9, "#1a1014");
        rect(x + 1, 9, 8, 7, "#2a1418");
        rect(x, 7, 10, 1, "#a8946c");
        rect(x, 17, 10, 1, "#f6eed8");
      }
      rect(14, 18, 4, 5, "#2a1418");
      rect(15, 23, 2, 1, "#2a1418");
      rect(5, 25, 22, 6, "#f6eed8");
      rect(5, 24, 22, 1, "#6a5a44");
      for (let x = 5; x < 27; x += 3) {
        rect(x, 25, 1, 6, "#7a6a50");
      }
      for (let i = 0; i < 20; i += 1) {
        rect(rand() * 32, rand() * 6, 1, 1, "#c8b894");
      }
    },
    ribs() {
      // cut out: bone bands round the cage, the sternum, the spine
      for (let k = 0; k < 5; k += 1) {
        const y = 2 + k * 6;
        for (let x = 0; x < 32; x += 1) {
          const bandY = y + Math.round((Math.abs(x - 16) / 16) * 2.5);
          rect(x, bandY, 1, 3, k % 2 ? "#e6dabc" : "#dccfae");
          rect(x, bandY + 2, 1, 1, "#a8946c");
        }
      }
      rect(14, 0, 4, 30, "#e6dabc");
      rect(15, 0, 1, 30, "#f6eed8");
      rect(0, 0, 2, 32, "#d4c6a4");
      rect(30, 0, 2, 32, "#d4c6a4");
    },
    rust() {
      // pitted iron with an orange bloom
      rect(0, 0, 32, 32, "#5e5460");
      for (let i = 0; i < 12; i += 1) {
        disc(
          rand() * 32,
          rand() * 32,
          1 + Math.trunc(rand() * 3),
          pick(rand, ["#a8602a", "#8a4a26", "#6a4a40", "#c07a3a"])
        );
      }
      for (let i = 0; i < 30; i += 1) {
        rect(rand() * 32, rand() * 32, 1, 1, "#9a94a8");
      }
      rect(0, 0, 32, 1, "#a8a0b0");
    },
    rag() {
      // dark red cloth, folds, torn at the bottom (cut out)
      rect(0, 0, 32, 32, "#9a2434");
      for (let x = 0; x < 32; x += 4) {
        rect(x, 0, 1, 32, "#5e1422");
      }
      for (let i = 0; i < 24; i += 1) {
        rect(rand() * 32, rand() * 32, 1, 2 + rand() * 3, "#c03a4a");
      }
      rect(0, 0, 32, 2, "#d8b048");
      for (let x = 0; x < 32; x += 1) {
        const hemY = 22 + Math.trunc(rand() * 10);
        ctx.clearRect(x, hemY, 1, 32 - hemY);
      }
    },
    wood() {
      // a buckler: planks, an iron rim and boss
      rect(0, 0, 32, 32, "#8a5a34");
      for (let x = 0; x < 32; x += 6) {
        rect(x, 0, 1, 32, "#4a3018");
      }
      for (let i = 0; i < 20; i += 1) {
        rect(rand() * 32, rand() * 32, 2 + rand() * 4, 1, "#a8703e");
      }
      for (let a = 0; a < 64; a += 1) {
        const t = (a / 64) * Math.PI * 2;
        rect(16 + Math.cos(t) * 14.5, 16 + Math.sin(t) * 14.5, 2, 2, "#4a4858");
      }
      disc(16, 16, 4, "#9a98a8");
      disc(15, 15, 1, "#e0e0f0");
    },
    fur() {
      // bat fur in tufts
      rect(0, 0, 32, 32, "#583656");
      for (let i = 0; i < 140; i += 1) {
        rect(
          rand() * 32,
          rand() * 32,
          1,
          2 + rand() * 3,
          pick(rand, ["#7e5480", "#3a2438", "#9a6a9a", "#6a4466"])
        );
      }
      for (const x0 of [0, 26]) {
        rect(x0, 0, 6, 32, "#9a7088");
        for (let i = 0; i < 30; i += 1) {
          rect(
            x0 + rand() * 6,
            rand() * 32,
            1,
            2 + rand() * 2,
            pick(rand, ["#b88aa0", "#8a6078"])
          );
        }
      } // the pale belly
      rect(0, 0, 32, 2, "#2a1a28");
    },
    wing() {
      // leathery membrane, finger bones, a scalloped edge (cut out)
      rect(0, 0, 32, 32, "#74408a");
      for (let i = 0; i < 16; i += 1) {
        disc(
          rand() * 32,
          6 + rand() * 20,
          2 + Math.trunc(rand() * 3),
          "#8a56a0"
        );
      }
      for (let k = 0; k < 4; k += 1) {
        let y = 3 + k * 7;
        for (let x = 0; x < 32; x += 1) {
          y += (rand() - 0.5) * 0.8 + 0.25;
          rect(x, y, 1, 1, "#3a1a4a");
        }
      }
      rect(0, 0, 32, 3, "#2a1a2a");
      rect(0, 1, 32, 1, "#5a3a5a");
      for (let x = 0; x < 32; x += 1) {
        const hemY =
          24 + Math.round(Math.abs(Math.sin((x / 32) * Math.PI * 3)) * 7);
        ctx.clearRect(x, hemY, 1, 32 - hemY);
      }
    },
    plate() {
      // blackened armour: a bright edge, rivets, rust runs
      rect(0, 0, 32, 32, "#4c4c5e");
      rect(0, 0, 32, 2, "#9a9ab4");
      rect(0, 30, 32, 2, "#26262e");
      rect(0, 15, 32, 1, "#3a3a48");
      for (let x = 3; x < 32; x += 7) {
        rect(x, 4, 2, 2, "#b8b8c8");
        rect(x, 26, 2, 2, "#b8b8c8");
      }
      for (let i = 0; i < 7; i += 1) {
        rect(rand() * 32, 6 + rand() * 8, 1, 4 + rand() * 12, "#8a4a2a");
      }
      for (let i = 0; i < 25; i += 1) {
        rect(rand() * 32, rand() * 32, 1, 1, "#6a6a80");
      }
    },
    flesh() {
      // grey-green dead skin, veins, a stitched seam
      rect(0, 0, 32, 32, "#7e8e74");
      for (let i = 0; i < 12; i += 1) {
        disc(
          rand() * 32,
          rand() * 32,
          2 + Math.trunc(rand() * 3),
          pick(rand, ["#6e7e64", "#8e9e82", "#6a7466"])
        );
      }
      for (let k = 0; k < 4; k += 1) {
        let x = rand() * 32;
        for (let y = 0; y < 32; y += 1) {
          x += (rand() - 0.5) * 1.6;
          rect(x, y, 1, 1, "#4e5a4a");
        }
      }
      rect(4, 16, 24, 1, "#2a2020");
      for (let x = 5; x < 28; x += 3) {
        rect(x, 15, 1, 3, "#2a2020");
      }
    },
    stone() {
      // the maul's head: grey, cracked, a glowing rune
      rect(0, 0, 32, 32, "#7a7684");
      for (let i = 0; i < 14; i += 1) {
        disc(
          rand() * 32,
          rand() * 32,
          2 + Math.trunc(rand() * 3),
          pick(rand, ["#6a6674", "#8a8694", "#726e7c"])
        );
      }
      for (let k = 0; k < 3; k += 1) {
        let x = rand() * 32,
          y = 0;
        while (y < 32) {
          rect(x, y, 1, 1, "#3a3640");
          x += (rand() - 0.5) * 3;
          y += 1;
        }
      }
      rect(0, 0, 32, 1, "#aaa6b4");
      rect(13, 10, 6, 1, "#ff8a3a");
      rect(15, 10, 2, 10, "#ff8a3a");
      rect(12, 19, 8, 1, "#ff8a3a");
    },
    horn() {
      for (let y = 0; y < 32; y += 1) {
        rect(0, y, 32, 1, shade("#e0d0a8", 0.45 + (y / 32) * 0.6));
      }
      for (let y = 2; y < 32; y += 4) {
        rect(0, y, 32, 1, "#6a5a3a");
      }
    },
    strap() {
      // leather, a stitched edge, a brass buckle
      rect(0, 0, 32, 32, "#5e3c26");
      rect(0, 0, 32, 1, "#7e5a3a");
      for (let x = 1; x < 32; x += 3) {
        rect(x, 2, 1, 1, "#c8a070");
        rect(x, 29, 1, 1, "#c8a070");
      }
      for (let i = 0; i < 20; i += 1) {
        rect(rand() * 32, rand() * 32, 3, 1, "#4a2e1c");
      }
      rect(12, 10, 8, 11, "#d8a840");
      rect(14, 12, 4, 7, "#5e3c26");
      rect(12, 10, 8, 1, "#ffe090");
    },
    shroud() {
      // a grave-shroud: deep teal, gold-edged, rotted to rags at the hem (cut out)
      rect(0, 0, 32, 32, "#245a5e");
      for (let x = 0; x < 32; x += 5) {
        rect(x, 0, 2, 32, "#1a4448");
      }
      for (let i = 0; i < 30; i += 1) {
        rect(
          rand() * 32,
          rand() * 32,
          1,
          3 + rand() * 4,
          pick(rand, ["#2e7070", "#3a8484", "#163a3e"])
        );
      }
      rect(0, 0, 32, 2, "#d8b048");
      rect(0, 2, 32, 1, "#8a6a2a");
      for (let x = 0; x < 32; x += 1) {
        const hemY = 18 + Math.trunc(rand() * 14);
        ctx.clearRect(x, hemY, 1, 32 - hemY);
      }
      for (let i = 0; i < 5; i += 1) {
        ctx.clearRect(
          Math.trunc(rand() * 30),
          Math.trunc(6 + rand() * 10),
          2,
          2
        );
      }
    },
    glow() {
      rect(0, 0, 32, 32, "#ffffff");
    },
    blade() {
      // a notched, rusty sword
      for (let y = 0; y < 32; y += 1) {
        const midDist = Math.abs(y - 15.5) / 16;
        rect(
          0,
          y,
          32,
          1,
          (() => {
            if (midDist > 0.8) {
              return "#d8dce8";
            }
            if (midDist < 0.15) {
              return "#6a6a7a";
            }
            return shade("#a4a8b8", 1.02 - midDist * 0.35);
          })()
        );
      }
      for (let i = 0; i < 6; i += 1) {
        disc(
          rand() * 32,
          4 + rand() * 24,
          1 + Math.trunc(rand() * 2),
          "#9a5a30"
        );
      }
      for (let i = 0; i < 5; i += 1) {
        const x = rand() * 30;
        rect(x, 0, 2, 2, "#3a3440");
        rect(x + 3, 30, 2, 2, "#3a3440");
      }
    },
  };
  let seed = 3;
  for (const [name, [cellX, cellY]] of Object.entries(CELL)) {
    ctx.save();
    ctx.translate(cellX * 32, cellY * 32);
    ctx.beginPath();
    ctx.rect(0, 0, 32, 32);
    ctx.clip();
    cells[name]();
    ctx.restore();
    if (name !== "glow") {
      const texSeed = seed;
      seed += 1;
      ps1Texture(ctx, 32, 32, {
        colors: 12,
        mottle: 0.05,
        seed: texSeed,
        dither: 8,
        x0: cellX * 32,
        y0: cellY * 32,
      });
    }
  }
}
// one 128 px page, registered for the bake (tools/bake-textures.ts): the
// page() below hands out the baked PNG once boot has loaded it, and paints
// the canvas the old way when the file is not served
defineSprite("enemies-page", 128, 128, paint, false);
let PAGE: THREE.Texture | null = null;
const page = () => {
  if (!PAGE) {
    PAGE = spriteTex("enemies-page");
  }
  return PAGE;
};

// ---------- geometry: flat-shaded faces, each mapped into a cell of the page ----------
function makeGB() {
  return {
    p: [] as number[],
    uv: [] as number[],
    tri(a, b, c, uvA, uvB, uvC) {
      this.p.push(...a, ...b, ...c);
      this.uv.push(...uvA, ...uvB, ...uvC);
      return this;
    },
    U(cell, s, t) {
      void this.p;
      const [cellX, cellY] = CELL[cell];
      return [(cellX + 0.03 + s * 0.94) / 4, 1 - (cellY + 0.03 + t * 0.94) / 4];
    },
    // a b c d going round counter-clockwise seen from outside, a at the bottom left
    quad(a, b, c, d, cell, [s0, t0, s1, t1] = [0, 0, 1, 1]) {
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
      x0,
      y0,
      z0,
      x1,
      y1,
      z1,
      cell,
      {
        kt: topScale = 1,
        kb: bottomScale = 1,
        front = cell,
        top = cell,
        skip = "",
      } = {}
    ) {
      const centerX = (x0 + x1) / 2,
        centerZ = (z0 + z1) / 2,
        taper = (x, y, z) => {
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
      rings,
      cell,
      sides = 8,
      { capTop = false, capBot = false, a0: startAngle = 0 } = {}
    ) {
      const ringPoint = (j, i) => {
        const [y, radiusX, radiusZ, offsetZ = 0] = rings[j],
          angle = startAngle + (i / sides) * Math.PI * 2;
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
      const cap = (ring, facingUp) => {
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
function _mirrorX(geometry) {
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
function reorder(geometry, order) {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "uv"]) {
    const attr = geometry.attributes[name],
      { itemSize } = attr,
      arr = new Float32Array(order.length * itemSize);
    order.forEach((from, i) => {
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
const WING_TRIS = 5 + 5 * 2;
const WUV = {
  S: [0.02, 0.1],
  E: [0.35, 0.02],
  Wr: [0.6, 0.02],
  F1: [0.98, 0.06],
  F2: [0.85, 0.98],
  F3: [0.55, 0.98],
  B: [0.08, 0.98],
};
function wing(batWing, { a: armAngle, ao: handAngle, fold, sweep }) {
  const { sd: side } = batWing,
    shoulder = [0.07, 0.035, 0.07],
    positions: number[] = [],
    uvs: number[] = [],
    cell = CELL.wing;
  const { fur } = CELL;
  const U = (cellXY, s, t) => [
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
  const raise = (point, ang) => {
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
  const mirror = (point) => [point[0] * side, point[1], point[2]];
  const tri = (p0, p1, p2, u0, u1, u2) => {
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
  const uvAt = (key) => U(cell, ...(WUV[key] as Vec2));
  tri(wristPt, fingerPts[0], fingerPts[1], uvAt("Wr"), uvAt("F1"), uvAt("F2"));
  tri(wristPt, fingerPts[1], fingerPts[2], uvAt("Wr"), uvAt("F2"), uvAt("F3"));
  tri(wristPt, fingerPts[2], hipPt, uvAt("Wr"), uvAt("F3"), uvAt("B"));
  tri(wristPt, hipPt, elbowPt, uvAt("Wr"), uvAt("B"), uvAt("E"));
  tri(elbowPt, hipPt, shoulderPt, uvAt("E"), uvAt("B"), uvAt("S"));
  // bones: fins along the arm, forearm and fingers
  const nrm = (ang) => [-Math.sin(ang), Math.cos(ang), 0];
  const fin = (from, to, ang, halfWidth) => {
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
function geo() {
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
  const triUvs = (builder, cell) => [
    builder.U(cell, 0, 1),
    builder.U(cell, 1, 1),
    builder.U(cell, 0.5, 0),
  ];
  sword
    .tri(
      [-0.05, 0.012, 0.86],
      [0.05, 0.012, 0.86],
      [0, 0, 0.98],
      ...(triUvs(sword, "blade") as [Vec2, Vec2, Vec2])
    )
    .tri(
      [0.05, -0.012, 0.86],
      [-0.05, -0.012, 0.86],
      [0, 0, 0.98],
      ...(triUvs(sword, "blade") as [Vec2, Vec2, Vec2])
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
      .tri(a, b, c, ...(triUvs(ears, "wing") as [Vec2, Vec2, Vec2]))
      .tri(b, a, c, ...(triUvs(ears, "wing") as [Vec2, Vec2, Vec2]));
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
      .tri(a, b, c, ...(triUvs(tail, "wing") as [Vec2, Vec2, Vec2]))
      .tri(b, a, c, ...(triUvs(tail, "wing") as [Vec2, Vec2, Vec2]));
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

// ---------- the kinds ----------
const KIND = {
  thrall: {
    hp: 3,
    half: 0.55,
    rad: 0.3,
    h: 1.8,
    walk: 1.1,
    run: 2.9,
    sight: 12,
    reach: 1.75,
    wind: 0.55,
    strike: 0.16,
    rec: 0.55,
    stag: 0.4,
    turn: 7,
    dmg: 1,
    knock: 6.5,
    lunge: 3.2,
    eye: "#6af4ff",
  },
  brute: {
    hp: 8,
    half: 0.75,
    rad: 0.55,
    h: 2.6,
    walk: 0.9,
    run: 2.1,
    sight: 12,
    reach: 2.4,
    wind: 0.95,
    strike: 0.2,
    rec: 1.1,
    stag: 0.6,
    turn: 3.2,
    dmg: 2,
    knock: 11,
    lunge: 2.0,
    eye: "#ffa040",
  },
  bat: { hp: 1, h: 0.4, r: 0.6, sight: 13, eye: "#ff4060" },
};
const LEASH = 24;

// pose targets for the attack states (joint.axis: angle), blended in over the walk cycle
const BRUTE_WINDUP: Record<string, number> = {
  "shL.x": -2.9,
  "shR.x": -2.9,
  "shL.z": 0.3,
  "shR.z": -0.3,
  "elL.x": -0.6,
  "elR.x": -0.6,
  "spine.x": -0.32,
  "chest.x": -0.12,
  "head.x": -0.3,
  "thL.x": -0.35,
  "knL.x": 0.4,
  "thR.x": 0.3,
  "knR.x": 0.3,
  "body.y": -0.06,
  "body.x": 0,
};
const THRALL_WINDUP: Record<string, number> = {
  "shR.x": -2.55,
  "shR.z": -0.35,
  "elR.x": -1.15,
  "wrR.x": 0.3,
  "chest.y": 0.42,
  "spine.x": -0.18,
  "head.x": -0.12,
  "jaw.x": 0.5,
  "shL.x": -0.8,
  "shL.z": 0.45,
  "thL.x": -0.38,
  "knL.x": 0.4,
  "thR.x": 0.28,
  "knR.x": 0.32,
  "body.y": -0.05,
  "body.x": 0,
};
const BRUTE_STRIKE: Record<string, number> = {
  "shL.x": -0.5,
  "shR.x": -0.5,
  "shL.z": 0.12,
  "shR.z": -0.12,
  "elL.x": -0.1,
  "elR.x": -0.1,
  "spine.x": 0.6,
  "chest.x": 0.35,
  "head.x": 0.15,
  "thL.x": -0.8,
  "knL.x": 1.0,
  "thR.x": 0.5,
  "knR.x": 0.65,
  "body.y": -0.34,
  "body.x": 0,
};
const THRALL_STRIKE: Record<string, number> = {
  "shR.x": -0.15,
  "shR.z": -0.08,
  "elR.x": -0.12,
  "wrR.x": 0.55,
  "chest.y": -0.48,
  "spine.x": 0.42,
  "body.x": 0.12,
  "thL.x": -0.62,
  "knL.x": 0.72,
  "thR.x": 0.42,
  "knR.x": 0.2,
  "body.y": -0.13,
  "jaw.x": 0.5,
  "shL.x": 0.3,
  "shL.z": 0.5,
};
const STAGGER_POSE: Record<string, number> = {
  "spine.x": -0.5,
  "chest.x": -0.15,
  "head.x": -0.5,
  "head.z": 0.3,
  "shL.z": 0.75,
  "shR.z": -0.75,
  "shL.x": -0.45,
  "shR.x": -0.5,
  "thL.x": -0.3,
  "knL.x": 0.35,
  "body.y": -0.05,
  "jaw.x": 0.55,
};

// what the foes report through the horde's event queue (game/main.ts
// dispatches these): die carries the foe's kind, slam/rise/drop a point.
export interface EnemyEvent {
  die?: THREE.Vector3;
  slam?: THREE.Vector3;
  rise?: THREE.Vector3;
  drop?: THREE.Vector3;
  kind?: string;
}

export class Enemies {
  world: import("./level.ts").World;
  atlas: unknown;
  controller: import("@dimforge/rapier3d-compat").KinematicCharacterController;
  debris: Array<
    Record<string, unknown> & {
      m?: THREE.Object3D;
      t?: number;
      v?: THREE.Vector3;
      w?: THREE.Vector3;
      gy?: number;
    }
  >;
  ended: boolean;
  events: EnemyEvent[];
  filter: number;
  list: EnemyFoe[];
  phys: import("@df/engine/physics.ts").Physics;
  player: {
    pos: THREE.Vector3;
    downedT: number;
    swim: boolean;
    hurt: (
      dmg: number,
      from: THREE.Vector3,
      knock: number,
      heavy: number
    ) => void;
  };
  rayFilter: number;
  scene: THREE.Scene;
  sfx: {
    rattle?: (...a: unknown[]) => void;
    foeSwing?: (...a: unknown[]) => void;
    screech?: (...a: unknown[]) => void;
    rise?: (...a: unknown[]) => void;
    clack?: (...a: unknown[]) => void;
    growl?: (...a: unknown[]) => void;
    [key: string]: ((...a: unknown[]) => void) | undefined;
  } | null;

  constructor(scene, { world, phys, player, sfx, atlas }) {
    this.scene = scene;
    this.world = world;
    this.phys = phys;
    this.player = player;
    this.sfx = sfx;
    this.atlas = atlas;
    this.list = [];
    this.debris = [];
    this.events = [];
    this.ended = false;
    const controller = phys.world.createCharacterController(0.02);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    controller.enableAutostep(0.42, 0.12, true);
    controller.enableSnapToGround(0.4);
    controller.setApplyImpulsesToDynamicBodies(false);
    controller.setSlideEnabled(true);
    this.controller = controller;
    this.filter = groups(
      GROUP.ENEMY,
      flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK, GROUP.CHAR, GROUP.ENEMY)
    );
    this.rayFilter = groups(
      GROUP.ENEMY,
      flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK)
    );
  }
  // kind, where, options ({ buried, helm, shield, yaw })
  spawn(kind, x, y, z, opts = {}) {
    const foe = {
      kind,
      K: KIND[kind],
      home: new THREE.Vector3(x, y, z),
      o: opts,
      seed: this.list.length * 7.31 + 1,
    };
    this.list.push(foe);
    this.make(foe);
    return foe;
  }
  make(foe) {
    const rand = rng(Math.floor(foe.seed * 1000));
    const { K: stats, o: opts } = foe;
    foe.r = rand;
    foe.alive = true;
    foe.hp = stats.hp;
    foe.pos = foe.home.clone();
    foe.vel = new THREE.Vector3();
    foe.yaw = opts.yaw ?? rand() * 6.28;
    if (opts.buried) {
      foe.state = "buried";
    } else if (foe.kind === "bat") {
      foe.state = "hover";
    } else {
      foe.state = "idle";
    }
    foe.st = rand() * 2;
    foe.cd = 0;
    foe.flash = 0;
    foe.phase = rand() * 6;
    foe.speed = 0;
    foe.hits = 0;
    foe.cur = {};
    foe.wander = null;
    foe.deadT = 0;
    foe.grounded = true;
    foe.orbit = rand() * 6.28;
    foe.mat = mat({ map: page(), mode: "lit", amb: 0.55, alphaTest: 0.5 });
    foe.thin = mat({
      map: page(),
      mode: "lit",
      amb: 0.55,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    foe.eyeMat = mat({ map: page(), mode: "unlit", color: stats.eye });
    foe.eyeCol = new THREE.Color(stats.eye);
    let model: {
      root: THREE.Object3D;
      J: Record<string, THREE.Object3D>;
      parts: THREE.Object3D[];
    };
    if (foe.kind === "thrall") {
      model = this.thrall(foe, rand);
    } else if (foe.kind === "brute") {
      model = this.brute(foe, rand);
    } else {
      model = this.bat(foe, rand);
    }
    foe.root = model.root;
    foe.J = model.J;
    foe.parts = model.parts;
    this.scene.add(foe.root);
    if (this.atlas) {
      foe.shadow = blobShadow(this.atlas);
      foe.shadow.scale.setScalar(
        (() => {
          if (foe.kind === "brute") {
            return 1.9;
          }
          if (foe.kind === "bat") {
            return 1.1;
          }
          return 1.2;
        })()
      );
      this.scene.add(foe.shadow);
    }
    if (foe.kind !== "bat") {
      const physWorld = this.phys.world;
      foe.body = physWorld.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          foe.pos.x,
          foe.pos.y + stats.half + stats.rad,
          foe.pos.z
        )
      );
      foe.col = physWorld.createCollider(
        RAPIER.ColliderDesc.capsule(stats.half, stats.rad)
          .setCollisionGroups(this.filter)
          .setFriction(0),
        foe.body
      );
      if (foe.state === "buried") {
        foe.col.setEnabled(false);
      }
    }
    this.place(foe);
  }

  // ---- models: joints are Groups; each part is a Mesh on its joint ----
  rig() {
    void this.list;
    const root = new THREE.Group(),
      body = new THREE.Group();
    root.add(body);
    const joints: Record<string, THREE.Object3D> = { body },
      parts: THREE.Object3D[] = [];
    const joint = (name, parent, x, y, z) => {
      const node = new THREE.Group();
      node.position.set(x, y, z);
      joints[parent].add(node);
      joints[name] = node;
      return node;
    };
    const part = (jointName, geometry, material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      joints[jointName].add(mesh);
      parts.push(mesh);
      return mesh;
    };
    return { root, J: joints, parts, joint, part };
  }
  thrall(foe, rand) {
    const geos = geo(),
      solidMat = foe.mat,
      thinMat = foe.thin,
      { eyeMat } = foe,
      { root, J: joints, parts, joint, part } = this.rig();
    joint("hips", "body", 0, 0.92, 0);
    part("hips", geos.pelvis, solidMat);
    part("hips", geos.rag, thinMat);
    joint("spine", "hips", 0, 0.05, -0.01);
    part("spine", geos.spine, solidMat);
    joint("chest", "spine", 0, 0.2, 0);
    part("chest", geos.ribs, thinMat);
    part("chest", geos.collar, solidMat);
    joint("neck", "chest", 0, 0.36, 0.01);
    part("neck", geos.neck, solidMat);
    joint("head", "neck", 0, 0.07, 0.01);
    joints.head.scale.setScalar(1.22);
    part("head", geos.cranium, solidMat);
    part("head", geos.face, solidMat);
    for (const side of [-1, 1]) {
      part("head", geos.eye, eyeMat, side * 0.034, 0.112, 0.128);
    }
    if (foe.o.shroud ?? rand() < 0.6) {
      joint("cape", "chest", 0, 0.35, -0.08);
      part("cape", geos.shroud, thinMat);
    }
    if (foe.o.helm ?? rand() < 0.45) {
      part("head", geos.helm, solidMat);
    }
    joint("jaw", "head", 0, 0.03, 0.02);
    part("jaw", geos.jaw, solidMat);
    for (const [tag, side] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`sh${tag}`, "chest", side * 0.21, 0.33, 0);
      part(`sh${tag}`, geos.upper, solidMat);
      joint(`el${tag}`, `sh${tag}`, 0, -0.3, 0);
      part(`el${tag}`, geos.fore, solidMat);
      joint(`wr${tag}`, `el${tag}`, 0, -0.28, 0);
      part(`wr${tag}`, geos.hand, solidMat);
      joint(`th${tag}`, "hips", side * 0.1, -0.03, 0);
      part(`th${tag}`, geos.thigh, solidMat);
      joint(`kn${tag}`, `th${tag}`, 0, -0.42, 0);
      part(`kn${tag}`, geos.shin, solidMat);
      joint(`ft${tag}`, `kn${tag}`, 0, -0.43, 0);
      part(`ft${tag}`, geos.foot, solidMat);
    }
    joint("blade", "wrR", 0, -0.08, 0.01);
    joints.blade.rotation.x = 1.15;
    part("blade", geos.sword, solidMat); // held point-forward, a little down
    if (foe.o.shield ?? rand() < 0.4) {
      part("wrL", geos.buckler, solidMat, 0.06, -0.08, 0.02);
    }
    return { root, J: joints, parts };
  }
  brute(foe, _r) {
    const geos = geo(),
      solidMat = foe.mat,
      thinMat = foe.thin,
      { eyeMat } = foe,
      { root, J: joints, parts, joint, part } = this.rig();
    joint("hips", "body", 0, 1.24, 0);
    part("hips", geos.bPelvis, solidMat);
    part("hips", geos.bLoin, thinMat);
    joint("spine", "hips", 0, 0.12, 0);
    part("spine", geos.bBelly, solidMat);
    joint("chest", "spine", 0, 0.24, 0.02);
    part("chest", geos.bTorso, solidMat);
    for (const side of [-1, 1]) {
      const pauldron = part(
        "chest",
        geos.bPaul,
        solidMat,
        side * 0.46,
        0.64,
        0
      );
      pauldron.rotation.z = -side * 0.35;
    }
    joint("neck", "chest", 0, 0.68, 0.16);
    joint("head", "neck", 0, 0.02, 0.02);
    part("head", geos.bHead, solidMat);
    part("head", geos.bSlit, eyeMat, 0, 0.16, 0.162);
    for (const side of [-1, 1]) {
      const horn = part("head", geos.bHorn, solidMat, side * 0.14, 0.2, 0);
      horn.rotation.set(-0.3, 0, -side * 0.9);
    }
    joint("jaw", "head", 0, 0, 0);
    for (const [tag, side] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`sh${tag}`, "chest", side * 0.5, 0.58, 0);
      part(`sh${tag}`, geos.bUpper, solidMat);
      joint(`el${tag}`, `sh${tag}`, 0, -0.5, 0);
      part(`el${tag}`, geos.bFore, solidMat);
      joint(`wr${tag}`, `el${tag}`, 0, -0.48, 0);
      part(`wr${tag}`, geos.bHand, solidMat);
      joint(`th${tag}`, "hips", side * 0.2, -0.08, 0);
      part(`th${tag}`, geos.bThigh, solidMat);
      joint(`kn${tag}`, `th${tag}`, 0, -0.52, 0);
      part(`kn${tag}`, geos.bShin, solidMat);
      joint(`ft${tag}`, `kn${tag}`, 0, -0.55, 0);
      part(`ft${tag}`, geos.bFoot, solidMat);
    }
    joint("blade", "wrR", 0, -0.1, 0.02);
    joints.blade.rotation.x = 0.55;
    part("blade", geos.maul, solidMat);
    return { root, J: joints, parts };
  }
  bat(foe, _r) {
    const geos = geo(),
      solidMat = foe.mat,
      thinMat = foe.thin,
      { eyeMat } = foe,
      { root, J: joints, parts, joint, part } = this.rig();
    joints.body.scale.setScalar(1.3);
    joint("torso", "body", 0, 0, 0);
    part("torso", geos.batBody, solidMat);
    joint("head", "torso", 0, 0.035, 0.2);
    part("head", geos.batHead, solidMat);
    part("head", geos.batSnout, solidMat);
    part("head", geos.batEars, thinMat);
    for (const side of [-1, 1]) {
      part("head", geos.batEye, eyeMat, side * 0.04, 0.03, 0.078);
    }
    joint("jaw", "head", 0, -0.02, 0.06);
    part("jaw", geos.batJaw, solidMat);
    for (const [tag, side] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`leg${tag}`, "torso", side * 0.045, -0.06, -0.15);
      part(`leg${tag}`, geos.batLeg, solidMat);
    }
    joint("tail", "torso", 0, -0.03, -0.2);
    part("tail", geos.batTail, thinMat);
    // the wings: rebuilt every frame from the frame of bones (see wing())
    foe.wings = [1, -1].map((side) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
      );
      geometry.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 6), 2)
      );
      geometry.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
      );
      const wingMesh = part("torso", geometry, thinMat);
      wingMesh.frustumCulled = false;
      return { sd: side, g: geometry };
    });
    foe.wp = { a: 0.4, ao: 0.4, fold: 0.2, sweep: 0 };
    return { root, J: joints, parts };
  }

  // ---- what the knight's sword can hit ----
  targets() {
    return this.list.filter(
      (foe) =>
        foe.alive &&
        foe.state !== "buried" &&
        !(foe.state === "rise" && foe.st < 0.5)
    );
  }
  center(foe) {
    void this.list;
    return foe.kind === "bat"
      ? foe.pos
      : new THREE.Vector3(foe.pos.x, foe.pos.y + foe.K.h * 0.5, foe.pos.z);
  }
  // a sword hit: dir is the push direction (x, z), dmg 1 or 2; returns whether it was destroyed
  hurt(foe, dir, power, dmg, step) {
    if (!foe.alive) {
      return false;
    }
    foe.hp -= dmg;
    foe.flash = 1;
    foe.hits += 1;
    if (foe.hp <= 0) {
      this.kill(foe, dir, power);
      return true;
    }
    const heavy = foe.kind === "brute";
    foe.vel.x += dir.x * (heavy ? 1.6 : 5.5) * power;
    foe.vel.z += dir.z * (heavy ? 1.6 : 5.5) * power;
    if (!heavy || step === 2 || foe.hits % 3 === 0) {
      this.set(foe, "stagger");
    } else if (
      foe.state === "idle" ||
      foe.state === "return" ||
      foe.state === "alert"
    ) {
      this.set(foe, "chase");
    }
    this.sfx?.rattle(heavy ? 0.6 : 1);
    return false;
  }
  kill(foe, dir, power) {
    foe.alive = false;
    foe.deadT = 0;
    if (foe.col) {
      this.phys.world.removeCollider(foe.col, false);
      this.phys.world.removeRigidBody(foe.body);
      foe.col = null;
      foe.body = null;
    }
    foe.root.updateMatrixWorld(true);
    for (const piece of foe.parts) {
      this.scene.attach(piece);
      const upSpeed = foe.kind === "bat" ? 0.5 : 2.5 + Math.random() * 3;
      this.debris.push({
        m: piece,
        v: new THREE.Vector3(
          dir.x * power * (1.5 + Math.random() * 2.5) +
            (Math.random() - 0.5) * 3,
          upSpeed,
          dir.z * power * (1.5 + Math.random() * 2.5) +
            (Math.random() - 0.5) * 3
        ),
        w: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        gy: foe.kind === "bat" ? this.groundAt(foe.pos) : foe.pos.y,
        t: 0,
        f: foe,
      });
    }
    this.scene.remove(foe.root);
    if (foe.shadow) {
      this.scene.remove(foe.shadow);
    }
    this.events.push({ die: this.center(foe).clone(), kind: foe.kind });
    if (Math.random() < (foe.kind === "brute" ? 1 : 0.4)) {
      this.events.push({
        drop: new THREE.Vector3(
          foe.pos.x,
          foe.kind === "bat" ? this.groundAt(foe.pos) : foe.pos.y,
          foe.pos.z
        ),
      });
    }
  }
  groundAt(point) {
    const hit = this.phys.world.castRay(
      new RAPIER.Ray(
        { x: point.x, y: point.y + 0.5, z: point.z },
        { x: 0, y: -1, z: 0 }
      ),
      40,
      true,
      undefined,
      this.rayFilter
    );
    return hit ? point.y + 0.5 - hit.timeOfImpact : point.y - 2;
  }
  set(foe, newState) {
    if (foe.state === newState && newState !== "stagger") {
      return;
    }
    foe.state = newState;
    foe.st = 0;
    foe.struck = false;
    if (newState === "alert") {
      this.sfx?.[
        (() => {
          if (foe.kind === "brute") {
            return "growl";
          }
          if (foe.kind === "bat") {
            return "screech";
          }
          return "hiss";
        })()
      ]?.();
    }
    if (newState === "windup") {
      this.sfx?.[foe.kind === "brute" ? "growl" : "rattle"]?.(
        foe.kind === "brute" ? 1.3 : 0.7
      );
    }
    if (newState === "strike") {
      this.sfx?.foeSwing?.(foe.kind === "brute");
    }
    if (newState === "swoop") {
      this.sfx?.screech?.(0.7);
    }
    if (newState === "rise") {
      this.sfx?.rise?.();
      this.events.push({ rise: foe.home.clone() });
    }
  }
  // every hostile one goes home (after the knight falls)
  calm() {
    for (const foe of this.list) {
      if (foe.alive && foe.state !== "buried") {
        foe.hp = foe.K.hp;
        this.set(foe, foe.kind === "bat" ? "hover" : "return");
      }
    }
  }
  // dawn: the dead crumble, and don't come back
  dawn() {
    this.ended = true;
    for (const foe of this.list) {
      if (foe.alive) {
        if (foe.state === "buried") {
          foe.alive = false;
          this.scene.remove(foe.root);
          if (foe.col) {
            this.phys.world.removeCollider(foe.col, false);
            this.phys.world.removeRigidBody(foe.body);
            foe.col = null;
          }
          continue;
        }
        this.kill(foe, { x: 0, z: 0 }, 0.3);
      }
    }
  }

  // active: false while you talk, on the title screen, in the finale (they stand still; bones still fall)
  update(dt, t, active = true) {
    const { player } = this,
      playerPos = player.pos;
    const able = active && !(player.downedT > 0) && !player.swim;
    for (const foe of this.list) {
      this.updateOne(foe, dt, t, active, able, playerPos);
    }
    // bones: thrown, bouncing, settling, then sinking away
    for (let i = this.debris.length - 1; i >= 0; i -= 1) {
      this.updateBone(this.debris[i], i, dt);
    }
  }
  updateOne(foe, dt, t, active, able, playerPos) {
    if (!foe.alive) {
      foe.deadT += dt;
      // (destroyed stays destroyed: a place you've cleared stays cleared)
      return;
    }
    const near = foe.pos.distanceTo(playerPos) < 70;
    if (!near && foe.state !== "buried") {
      foe.root.visible = foe.pos.distanceTo(playerPos) < 120;
      return;
    }
    foe.root.visible = true;
    if (!active) {
      this.pose(foe, dt, t);
      return;
    }
    foe.st += dt;
    foe.cd -= dt;
    foe.flash = Math.max(0, foe.flash - dt * 6);
    if (foe.kind === "bat") {
      this.thinkBat(foe, dt, t, able);
    } else {
      this.think(foe, dt, t, able);
    }
    this.pose(foe, dt, t);
    this.updateShadow(foe);
    const brightness = 1 + foe.flash * 2.6;
    foe.mat.uniforms.uColor.value.setScalar(brightness);
    foe.thin.uniforms.uColor.value.setScalar(brightness);
  }
  updateShadow(foe) {
    if (!foe.shadow) {
      return;
    }
    const groundY = foe.kind === "bat" ? this.groundAt(foe.pos) : foe.pos.y,
      height = foe.pos.y - groundY;
    foe.shadow.visible = foe.state !== "buried" && height < 12;
    foe.shadow.position.set(foe.pos.x, groundY + 0.03, foe.pos.z);
    if (foe.kind === "bat") {
      foe.shadow.scale.setScalar(Math.max(0.45, 1.3 - height * 0.12));
    }
  }
  updateBone(bone, i, dt) {
    const { m: mesh } = bone;
    bone.t += dt;
    if (bone.t < 4) {
      this.flyBone(bone, dt);
    } else if (bone.t < 6) {
      mesh.position.y -= dt * 0.35;
    } else {
      this.scene.remove(mesh);
      this.debris.splice(i, 1);
    }
  }
  flyBone(bone, dt) {
    const { m: mesh } = bone;
    bone.v.y -= GRAVITY * 0.9 * dt;
    mesh.position.addScaledVector(bone.v, dt);
    mesh.rotation.x += bone.w.x * dt;
    mesh.rotation.y += bone.w.y * dt;
    mesh.rotation.z += bone.w.z * dt;
    if (mesh.position.y >= bone.gy + 0.05) {
      return;
    }
    mesh.position.y = bone.gy + 0.05;
    if (bone.v.y < -1.2) {
      bone.v.y *= -0.32;
      bone.v.x *= 0.55;
      bone.v.z *= 0.55;
      bone.w.multiplyScalar(0.5);
      if (Math.random() < 0.3) {
        this.sfx?.clack?.();
      }
    } else {
      bone.v.set(0, 0, 0);
      bone.w.multiplyScalar(0.8);
    }
  }
  place(foe) {
    void this.list;
    foe.root.position.copy(foe.pos);
    foe.root.rotation.y = foe.yaw;
    if (foe.state === "buried") {
      foe.root.position.y -= 1.95;
    }
    if (foe.state === "rise") {
      foe.root.position.y -= 1.95 * (1 - ease(clamp(foe.st / 1.3, 0, 1)));
    }
  }
  // can it step forward this way? (not off a ledge, not into deep water)
  safe(foe, dx, dz) {
    const rayStart = {
      x: foe.pos.x + dx * 0.9,
      y: foe.pos.y + 0.6,
      z: foe.pos.z + dz * 0.9,
    };
    const hit = this.phys.world.castRay(
      new RAPIER.Ray(rayStart, { x: 0, y: -1, z: 0 }),
      2.4,
      true,
      undefined,
      this.rayFilter
    );
    return hit && rayStart.y - hit.timeOfImpact > -0.7;
  }

  // ---- thralls and brutes ----
  think(foe, dt, _t, able) {
    const { K: stats } = foe,
      { player } = this,
      playerPos = player.pos;
    const dx = playerPos.x - foe.pos.x,
      dz = playerPos.z - foe.pos.z,
      dy = playerPos.y - foe.pos.y,
      dist = Math.hypot(dx, dz),
      toP = Math.atan2(dx, dz);
    const homeD = Math.hypot(foe.home.x - foe.pos.x, foe.home.z - foe.pos.z),
      sees = able && dist < stats.sight && Math.abs(dy) < 4;
    const intent: {
      want: number;
      face: number | null;
      turn: number;
      dy: number;
      dist: number;
      toP: number;
      homeD: number;
      sees: boolean;
      able: boolean;
    } = {
      want: 0,
      face: null,
      turn: stats.turn,
      dy,
      dist,
      toP,
      homeD,
      sees,
      able,
    };
    this.thinkState(foe, intent);
    const { turn } = intent;
    let { want } = intent;
    if (intent.face !== null) {
      foe.yaw += clamp(wrapA(intent.face - foe.yaw), -turn * dt, turn * dt);
    }
    // walk: ease toward the wanted speed along the facing; knock-back dies away; keep off ledges and deep water
    const faceX = Math.sin(foe.yaw),
      faceZ = Math.cos(foe.yaw);
    if (want > 0 && !this.safe(foe, faceX, faceZ)) {
      want = 0;
    }
    const wantVX = faceX * want,
      wantVZ = faceZ * want,
      blend = damp(foe.state === "strike" ? 12 : 7, dt);
    foe.vel.x += (wantVX - foe.vel.x) * blend;
    foe.vel.z += (wantVZ - foe.vel.z) * blend;
    if (foe.state === "rise" || foe.state === "buried") {
      foe.vel.set(0, 0, 0);
      this.place(foe);
      return;
    }
    this.moveThrall(foe, dt);
  }
  // gravity, collision, and the kinematic body follow
  moveThrall(foe, dt) {
    const { K: stats } = foe;
    foe.vel.y = foe.grounded ? -1 : Math.max(-25, foe.vel.y - GRAVITY * dt);
    const move = { x: foe.vel.x * dt, y: foe.vel.y * dt, z: foe.vel.z * dt };
    this.controller.computeColliderMovement(
      foe.col,
      move,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.filter
    );
    const moved = this.controller.computedMovement();
    foe.grounded = this.controller.computedGrounded();
    foe.pos.x += moved.x;
    foe.pos.y += moved.y;
    foe.pos.z += moved.z;
    if (foe.pos.y < -6) {
      foe.pos.copy(foe.home);
      foe.vel.set(0, 0, 0);
    }
    foe.body.setNextKinematicTranslation({
      x: foe.pos.x,
      y: foe.pos.y + stats.half + stats.rad,
      z: foe.pos.z,
    });
    foe.speed = Math.hypot(moved.x, moved.z) / dt;
    this.place(foe);
  }
  // one state's thinking: sets the wanted speed, facing and turn rate in c, and moves between states
  thinkState(foe, intent) {
    switch (foe.state) {
      case "buried":
        return this.thinkBuried(foe, intent);
      case "rise":
        intent.face = intent.toP;
        intent.turn = 2;
        if (foe.st > 1.5) {
          this.set(foe, "chase");
        }
        return;
      case "idle":
        return this.thinkIdle(foe, intent);
      case "alert":
        intent.face = intent.toP;
        if (foe.st > 0.5) {
          this.set(foe, "chase");
        }
        return;
      case "chase":
        return this.thinkChase(foe, intent);
      case "windup":
        intent.face = intent.toP;
        intent.turn = foe.kind === "brute" ? 1.2 : 2.5;
        if (foe.st > foe.K.wind) {
          this.set(foe, "strike");
        }
        return;
      case "strike":
        return this.thinkStrike(foe, intent);
      case "recover":
        if (foe.st > foe.K.rec) {
          foe.cd = 0.5 + foe.r() * 0.9;
          this.set(foe, "chase");
        }
        return;
      case "stagger":
        if (foe.st > foe.K.stag) {
          foe.cd = Math.max(foe.cd, 0.35);
          this.set(foe, "chase");
        }
        return;
      case "return":
        return this.thinkReturn(foe, intent);
      default:
    }
  }
  thinkBuried(foe, intent) {
    if (intent.able && intent.dist < 8.5 && Math.abs(intent.dy) < 3) {
      this.set(foe, "rise");
      foe.col.setEnabled(true);
      foe.yaw = intent.toP;
    }
  }
  thinkIdle(foe, intent) {
    const { K: stats } = foe;
    if (intent.sees) {
      this.set(foe, "alert");
      return;
    }
    if (!foe.wander || foe.st > foe.wander.t) {
      const angle = foe.r() * 6.28,
        radius = foe.r() * 4;
      foe.wander = {
        x: foe.home.x + Math.cos(angle) * radius,
        z: foe.home.z + Math.sin(angle) * radius,
        t: foe.st + 3 + foe.r() * 4,
      };
    }
    const toWanderX = foe.wander.x - foe.pos.x,
      toWanderZ = foe.wander.z - foe.pos.z;
    if (Math.hypot(toWanderX, toWanderZ) > 0.6 && foe.st < foe.wander.t - 1.5) {
      intent.want = stats.walk;
      intent.face = Math.atan2(toWanderX, toWanderZ);
    }
  }
  thinkChase(foe, intent) {
    const { K: stats } = foe;
    if (
      !intent.able ||
      intent.dist > stats.sight * 1.7 ||
      intent.homeD > LEASH
    ) {
      this.set(foe, "return");
      return;
    }
    intent.face = intent.toP;
    if (intent.dist > stats.reach * 0.8) {
      intent.want = stats.run;
    }
    if (
      intent.dist < stats.reach &&
      foe.cd <= 0 &&
      Math.abs(intent.dy) < 1.6 &&
      Math.abs(wrapA(intent.toP - foe.yaw)) < 0.5
    ) {
      this.set(foe, "windup");
    }
  }
  thinkStrike(foe, intent) {
    const { K: stats } = foe;
    intent.want = foe.st < stats.strike ? stats.lunge : 0;
    if (!foe.struck && foe.st > stats.strike * 0.5) {
      foe.struck = true;
      this.strike(foe);
    }
    if (foe.st > stats.strike) {
      this.set(foe, "recover");
    }
  }
  thinkReturn(foe, intent) {
    const { K: stats } = foe;
    const toHomeX = foe.home.x - foe.pos.x,
      toHomeZ = foe.home.z - foe.pos.z;
    intent.want = stats.walk * 1.6;
    intent.face = Math.atan2(toHomeX, toHomeZ);
    if (intent.homeD < 1.2) {
      foe.hp = stats.hp;
      this.set(foe, "idle");
    } else if (
      intent.sees &&
      intent.homeD < LEASH * 0.6 &&
      intent.dist < stats.sight * 0.8
    ) {
      this.set(foe, "alert");
    }
  }
  // the blow lands: a cut in front (thralls), a slam that hits all round where the maul comes down (brutes)
  strike(foe) {
    const { K: stats } = foe,
      { player } = this,
      faceX = Math.sin(foe.yaw),
      faceZ = Math.cos(foe.yaw);
    if (foe.kind === "brute") {
      this.slam(foe, faceX, faceZ);
      return;
    }
    const dx = player.pos.x - foe.pos.x,
      dz = player.pos.z - foe.pos.z,
      dist = Math.hypot(dx, dz);
    if (
      dist < stats.reach + 0.35 &&
      Math.abs(player.pos.y - foe.pos.y) < 1.5 &&
      (dist < 0.5 || (dx * faceX + dz * faceZ) / dist > 0.35)
    ) {
      player.hurt(stats.dmg, foe.pos, stats.knock, 4);
    }
  }
  slam(foe, faceX, faceZ) {
    const { K: stats } = foe,
      { player } = this;
    const impact = new THREE.Vector3(
      foe.pos.x + faceX * 2.0,
      foe.pos.y,
      foe.pos.z + faceZ * 2.0
    );
    this.events.push({ slam: impact.clone() });
    if (
      Math.hypot(player.pos.x - impact.x, player.pos.z - impact.z) < 2.6 &&
      Math.abs(player.pos.y - impact.y) < 1.6
    ) {
      player.hurt(stats.dmg, impact, stats.knock, 7);
    }
    for (const prop of this.phys.props) {
      slamProp(prop, impact);
    }
  }

  // ---- bats: hover at home, circle the knight, swoop ----
  thinkBat(foe, dt, t, able) {
    const { K: stats } = foe,
      { player } = this,
      playerPos = player.pos,
      chest = new THREE.Vector3(playerPos.x, playerPos.y + 1.2, playerPos.z);
    const chestDist = foe.pos.distanceTo(chest),
      homeD = foe.pos.distanceTo(foe.home),
      sees = able && chestDist < stats.sight;
    const intent: {
      target: THREE.Vector3 | null;
      sp: number;
      face: number | null;
      chest: THREE.Vector3;
      d3: number;
      homeD: number;
      sees: boolean;
      able: boolean;
    } = {
      target: null,
      sp: 4,
      face: null,
      chest,
      d3: chestDist,
      homeD,
      sees,
      able,
    };
    this.batState(foe, intent, dt, t);
    this.batMove(foe, intent, dt);
  }
  // one bat state's thinking: sets the target point, speed and facing in c, and moves between states
  batState(foe, intent, dt, t) {
    switch (foe.state) {
      case "hover":
        this.batHover(foe, intent, t);
        return;
      case "alert":
        intent.target = foe.pos.clone().setY(foe.pos.y + 0.3);
        intent.face = this.batToPlayer(foe);
        if (foe.st > 0.4) {
          this.set(foe, "circle");
          foe.circT = 1.3 + foe.r() * 1.5;
        }
        return;
      case "circle":
        this.batCircle(foe, intent, dt, t);
        return;
      case "swoop":
        this.batSwoop(foe, intent);
        return;
      case "climb":
        intent.target = new THREE.Vector3(
          foe.pos.x - Math.sin(foe.yaw) * 3,
          this.player.pos.y + 4.5,
          foe.pos.z - Math.cos(foe.yaw) * 3
        );
        intent.sp = 6;
        if (foe.st > 0.8) {
          this.set(foe, "circle");
          foe.circT = 1.2 + foe.r() * 1.8;
        }
        return;
      case "stagger":
        intent.target = foe.pos.clone();
        intent.sp = 1;
        if (foe.st > 0.3) {
          this.set(foe, "circle");
        }
        return;
      case "return":
        intent.target = foe.home;
        intent.sp = 4.5;
        if (intent.homeD < 1.5) {
          this.set(foe, "hover");
        } else if (intent.sees && intent.homeD < LEASH * 0.6) {
          this.set(foe, "alert");
        }
        return;
      default:
    }
  }
  batToPlayer(foe) {
    const playerPos = this.player.pos;
    return Math.atan2(playerPos.x - foe.pos.x, playerPos.z - foe.pos.z);
  }
  batHover(foe, intent, t) {
    intent.target = new THREE.Vector3(
      foe.home.x + Math.cos(t * 0.6 + foe.seed) * 2.2,
      foe.home.y + Math.sin(t * 1.3 + foe.seed) * 0.5,
      foe.home.z + Math.sin(t * 0.6 + foe.seed) * 2.2
    );
    intent.sp = 2.5;
    if (intent.sees) {
      this.set(foe, "alert");
    }
  }
  batCircle(foe, intent, dt, t) {
    const playerPos = this.player.pos;
    if (!intent.able || intent.homeD > LEASH) {
      this.set(foe, "return");
      return;
    }
    foe.orbit += dt * 1.8;
    intent.target = new THREE.Vector3(
      playerPos.x + Math.cos(foe.orbit) * 3.6,
      playerPos.y + 2.6 + Math.sin(t * 2 + foe.seed) * 0.3,
      playerPos.z + Math.sin(foe.orbit) * 3.6
    );
    intent.sp = 7;
    intent.face = this.batToPlayer(foe);
    if (foe.st > foe.circT) {
      this.set(foe, "swoop");
    }
  }
  batSwoop(foe, intent) {
    intent.target = intent.chest;
    intent.sp = 10.5;
    intent.face = this.batToPlayer(foe);
    if (!foe.struck && intent.d3 < 0.95) {
      foe.struck = true;
      this.player.hurt(1, foe.pos, 5, 3);
      this.set(foe, "climb");
    } else if (foe.st > 1.1) {
      this.set(foe, "climb");
    }
  }
  // steer toward the target, keep above the ground, and face along the flight
  batMove(foe, intent, dt) {
    const { target, sp: speed } = intent;
    let { face } = intent;
    if (target) {
      const toTarget = target.clone().sub(foe.pos),
        gap = toTarget.length();
      const want =
        gap > 0.05
          ? toTarget.multiplyScalar(Math.min(speed, gap * 4) / gap)
          : toTarget.set(0, 0, 0);
      foe.vel.lerp(want, damp(foe.state === "swoop" ? 4 : 3, dt));
    }
    foe.pos.addScaledVector(foe.vel, dt);
    const floor = this.world.H(foe.pos.x, foe.pos.z) + 0.7;
    if (foe.pos.y < floor) {
      foe.pos.y = floor;
      foe.vel.y = Math.max(0, foe.vel.y);
    }
    const flatSpeed = Math.hypot(foe.vel.x, foe.vel.z);
    if (face === null && flatSpeed > 0.5) {
      face = Math.atan2(foe.vel.x, foe.vel.z);
    }
    if (face !== null) {
      foe.yaw += clamp(wrapA(face - foe.yaw), -8 * dt, 8 * dt);
    }
    foe.speed = flatSpeed;
    foe.root.position.copy(foe.pos);
    foe.root.rotation.y = foe.yaw;
  }

  // ---- poses ----
  pose(foe, dt, t) {
    const goal =
      foe.kind === "bat" ? this.batPose(foe, dt, t) : this.manPose(foe, dt, t);
    const fast =
        { strike: 30, windup: 9, stagger: 22, rise: 6, recover: 7 }[
          foe.state
        ] ?? 12,
      blend = damp(fast, dt);
    for (const key of new Set([
      ...Object.keys(goal),
      ...Object.keys(foe.cur),
    ])) {
      const v = goal[key] ?? 0;
      foe.cur[key] = (foe.cur[key] ?? 0) + (v - (foe.cur[key] ?? 0)) * blend;
      const [jointName, axis] = key.split("."),
        joint = foe.J[jointName];
      if (!joint) {
        continue;
      }
      if (jointName === "body" && axis === "y") {
        joint.position.y = foe.cur[key];
      } else {
        joint.rotation[axis] = foe.cur[key];
      }
    }
    const eye = foe.eyeMat.uniforms.uColor.value,
      glow =
        foe.state === "windup" || foe.state === "swoop"
          ? 1.6 + Math.sin(t * 40) * 0.4
          : 1;
    eye.set(foe.eyeCol.r * glow, foe.eyeCol.g * glow, foe.eyeCol.b * glow);
  }
  manPose(foe, dt, t) {
    void this.list;
    const pose: Record<string, number> = {},
      brute = foe.kind === "brute",
      { K } = foe,
      { state } = foe;
    const stride = clamp(foe.speed / K.run, 0, 1.2);
    foe.phase += dt * foe.speed * (brute ? 2.0 : 3.0);
    manWalkPose(foe, pose, brute, stride);
    const chase = state === "chase" ? 1 : 0;
    manBodyPose(foe, pose, t, brute, stride, chase, state);
    if (!brute && chase) {
      pose["shL.x"] -= 0.75;
      pose["elL.x"] = -0.2;
    } // the free hand reaches for you
    pose["cape.x"] = 0.1 + 0.4 * stride + Math.sin(t * 2.3 + foe.seed) * 0.05; // the shroud streams back as it moves
    manStatePose(foe, pose, brute, state);
    return pose;
  }
  batPose(foe, dt, t) {
    const pose: Record<string, number> = {},
      { state } = foe,
      swoop = state === "swoop",
      climb = state === "climb",
      calm = state === "hover" || state === "return";
    const { uu: beat, down } = batWings(foe, dt, swoop, climb, calm);
    // the body rides each beat; it pitches into a dive, back for a climb, and banks into turns
    const lift = down ? ease(beat / 0.4) : 1 - ease((beat - 0.4) / 0.6);
    pose["body.y"] = swoop ? 0 : (lift - 0.5) * 0.09;
    const turn = wrapA(foe.yaw - (foe.prevYaw ?? foe.yaw)) / Math.max(dt, 1e-3);
    foe.prevYaw = foe.yaw;
    if (swoop) {
      pose["torso.x"] = 0.55;
    } else if (climb) {
      pose["torso.x"] = -0.55;
    } else {
      pose["torso.x"] = -0.12 + (lift - 0.5) * 0.12;
    }
    pose["torso.z"] = clamp(-turn * 0.16, -0.75, 0.75);
    this.batHeadPose(foe, pose, t, state, swoop, calm);
    const legX = 0.5 + (swoop ? 0.6 : 0.15 * Math.sin(foe.phase + 1));
    pose["legL.x"] = legX;
    pose["legR.x"] = legX;
    pose["tail.x"] = -0.2 + (lift - 0.5) * 0.3;
    if (state === "stagger") {
      pose["torso.z"] = 1.1;
      pose["head.x"] = 0.5;
    }
    return pose;
  }
  // the head keeps level and watches the knight; the jaw opens to screech and to bite
  batHeadPose(foe, pose: Record<string, number>, t, state, swoop, calm) {
    const playerPos = this.player.pos,
      look = wrapA(
        Math.atan2(playerPos.x - foe.pos.x, playerPos.z - foe.pos.z) - foe.yaw
      );
    pose["head.x"] = -pose["torso.x"] * 0.65 + (state === "alert" ? -0.3 : 0);
    pose["head.y"] = calm
      ? Math.sin(t * 0.9 + foe.seed) * 0.4
      : clamp(look, -0.9, 0.9);
    if (state === "alert") {
      pose["jaw.x"] = 0.7;
    } else if (swoop) {
      pose["jaw.x"] = 0.55;
    } else {
      pose["jaw.x"] = 0.08 + 0.08 * Math.max(0, Math.sin(t * 13 + foe.seed));
    }
  }
}

function slamProp(prop, center) {
  if (
    !prop.mesh ||
    prop.kind === "door" ||
    prop.kind === "plank" ||
    prop.kind === "boat"
  ) {
    return;
  }
  const propPos = prop.body.translation(),
    ddx = propPos.x - center.x,
    ddz = propPos.z - center.z,
    dist = Math.hypot(ddx, ddz);
  if (dist > 3.2 || Math.abs(propPos.y - center.y) > 1.5) {
    return;
  }
  const impulse = Math.min(prop.body.mass() * 6, 500);
  prop.body.wakeUp();
  prop.body.applyImpulse(
    {
      x: (ddx / (dist || 1)) * impulse * 0.6,
      y: impulse,
      z: (ddz / (dist || 1)) * impulse * 0.6,
    },
    true
  );
}

// the walk cycle: legs, arm swing, hips
function manWalkPose(foe, pose: Record<string, number>, brute, stride) {
  const sinPhase = Math.sin(foe.phase),
    cosPhase = Math.cos(foe.phase),
    legSwing = brute ? 0.42 : 0.55;
  pose["thL.x"] = -sinPhase * legSwing * stride;
  pose["thR.x"] = sinPhase * legSwing * stride;
  pose["knL.x"] = 0.08 + Math.max(0, cosPhase) * 0.85 * stride;
  pose["knR.x"] = 0.08 + Math.max(0, -cosPhase) * 0.85 * stride;
  pose["ftL.x"] = -Math.max(0, -cosPhase) * 0.3 * stride;
  pose["ftR.x"] = -Math.max(0, cosPhase) * 0.3 * stride;
  pose["body.y"] = (Math.abs(cosPhase) - 0.6) * (brute ? 0.08 : 0.05) * stride;
  pose["hips.y"] = sinPhase * 0.12 * stride;
  pose["chest.y"] = -sinPhase * 0.16 * stride;
  pose["body.z"] = brute ? cosPhase * 0.07 * stride : 0;
  pose["shL.x"] = sinPhase * 0.35 * stride;
  pose["shR.x"] = -sinPhase * 0.2 * stride - 0.25;
  pose["elL.x"] = -0.3;
  pose["elR.x"] = -0.55;
  pose["shL.z"] = brute ? 0.22 : 0.12;
  pose["shR.z"] = brute ? -0.22 : -0.12;
}

// lean, chest, neck, head and jaw
function manBodyPose(
  foe,
  pose: Record<string, number>,
  t,
  brute,
  stride,
  chase,
  state
) {
  pose["body.x"] = (brute ? 0.1 : 0.16) * chase * stride;
  pose["chest.x"] = brute
    ? 0.24 + Math.sin(t * 1.6 + foe.seed) * 0.04
    : 0.08 + Math.sin(t * 1.9 + foe.seed) * 0.03;
  pose["neck.x"] = brute ? -0.2 : 0;
  pose["head.y"] = state === "idle" ? Math.sin(t * 0.5 + foe.seed) * 0.6 : 0;
  if (brute) {
    pose["head.z"] = 0;
  } else if (Math.sin(t * 7.3 + foe.seed) > 0.93) {
    pose["head.z"] = 0.35;
  } else {
    pose["head.z"] = 0;
  }
  pose["jaw.x"] = brute
    ? 0
    : 0.12 +
      (state === "idle" ? 0.05 : 0.28) *
        Math.max(0, Math.sin(t * 19 + foe.seed));
}

// pull the pose toward a state's pose by u
function blendPose(
  pose: Record<string, number>,
  goal: Record<string, number>,
  u: number
) {
  for (const [key, v] of Object.entries(goal) as [string, number][]) {
    pose[key] = (pose[key] ?? 0) + (v - (pose[key] ?? 0)) * u;
  }
}

function manStatePose(foe, pose: Record<string, number>, brute, state) {
  const { K: stats } = foe;
  switch (state) {
    case "windup":
      blendPose(pose, brute ? BRUTE_WINDUP : THRALL_WINDUP, 1);
      return;
    case "strike":
    case "recover":
      blendPose(
        pose,
        brute ? BRUTE_STRIKE : THRALL_STRIKE,
        state === "recover"
          ? 1 -
              ease(clamp((foe.st - stats.rec * 0.4) / (stats.rec * 0.6), 0, 1))
          : 1
      );
      return;
    case "stagger":
      blendPose(pose, STAGGER_POSE, 1 - clamp(foe.st / stats.stag - 0.5, 0, 1));
      return;
    case "alert":
      blendPose(
        pose,
        {
          "head.x": -0.2,
          "jaw.x": 0.55,
          "chest.x": brute ? 0.05 : -0.1,
          "shL.z": brute ? 0.5 : 0.35,
          "shR.z": brute ? -0.5 : -0.35,
        },
        Math.sin(clamp(foe.st / 0.5, 0, 1) * Math.PI)
      );
      return;
    case "rise": {
      const elapsed = foe.st;
      pose["shL.x"] = -2.7 + Math.sin(elapsed * 9) * 0.3;
      pose["shR.x"] = -2.7 + Math.sin(elapsed * 9 + 2) * 0.3;
      pose["elL.x"] = -0.3;
      pose["elR.x"] = -0.3;
      pose["spine.x"] = 0.25;
      pose["head.x"] = -0.3;
      pose["jaw.x"] = 0.5;
      pose["thL.x"] = -0.3;
      pose["knL.x"] = 0.6;
      return;
    }
    case "buried":
      pose["shL.x"] = -2.9;
      pose["shR.x"] = -2.9;
      return;
    default:
  }
}

// the beat: a quick, fully spread downstroke (40% of it), a slower upstroke with the wing half folded; the hand
// follows the arm a moment late
function batWings(foe, dt, swoop, climb, calm) {
  let beatRate = 2.5;
  if (swoop) {
    beatRate = 0.6;
  } else if (climb) {
    beatRate = 3.0;
  } else if (calm) {
    beatRate = 2.0;
  }
  foe.phase += dt * Math.PI * 2 * beatRate;
  const wingStroke = (phaseU) => {
    const beat = ((phaseU % 1) + 1) % 1;
    if (beat < 0.4) {
      return 1.05 - 1.85 * ease(beat / 0.4);
    }
    return -0.8 + 1.85 * ease((beat - 0.4) / 0.6);
  };
  const cycles = foe.phase / (Math.PI * 2),
    beat = ((cycles % 1) + 1) % 1,
    down = beat < 0.4;
  const want = swoop
    ? { a: 0.25, ao: -0.05, fold: 0.72, sweep: 0.55 }
    : {
        a: wingStroke(cycles),
        ao: wingStroke(cycles - 0.09) * 1.1,
        fold: down ? 0.04 : 0.55 * Math.sin(((beat - 0.4) / 0.6) * Math.PI),
        sweep: climb ? 0.15 : 0,
      };
  const blend = damp(swoop ? 8 : 30, dt);
  for (const key of ["a", "ao", "fold", "sweep"]) {
    foe.wp[key] += (want[key] - foe.wp[key]) * blend;
  }
  for (const w of foe.wings) {
    wing(w, foe.wp);
  }
  return { uu: beat, down };
}
