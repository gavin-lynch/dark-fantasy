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
// biome-ignore lint/style/noExcessiveClassesPerFile: pre-existing game code; clean up incrementally
import * as THREE from "three";
import { mat, rng, canvasTex, ps1Texture } from "./ps1.ts";
import { RAPIER, G, groups, GRAVITY } from "./physics.ts";
import { blobShadow } from "./player.ts";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (x) => x * x * (3 - 2 * x);
// biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
const pick = (r, a) => a[(r() * a.length) | 0];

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
const shade = (hex, k) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `rgb(${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.r * 255) | 0
  },${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.g * 255) | 0
  },${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.b * 255) | 0
  })`;
};
function paint(g) {
  const r = rng(4242);
  const P = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h))
    );
  };
  const disc = (cx, cy, rad, c) => {
    for (let j = -rad; j <= rad; j += 1) {
      for (let i = -rad; i <= rad; i += 1) {
        if (i * i + j * j <= rad * rad) {
          P(cx + i, cy + j, 1, 1, c);
        }
      }
    }
  };
  const cells = {
    bone() {
      // ivory, grooved
      P(0, 0, 32, 32, "#e6dabc");
      for (let i = 0; i < 50; i += 1) {
        P(
          r() * 32,
          r() * 32,
          1,
          2 + r() * 4,
          pick(r, ["#c8b894", "#f6eed8", "#b8a47e"])
        );
      }
      P(0, 0, 32, 1, "#a8946c");
      P(0, 31, 32, 1, "#a8946c");
      P(0, 15, 32, 1, "#cbb890");
    },
    skull() {
      // brow, deep sockets, the nose hole, a row of teeth
      P(0, 0, 32, 32, "#e6dabc");
      P(0, 0, 32, 4, "#f6eed8");
      for (const x of [4, 18]) {
        P(x, 8, 10, 9, "#1a1014");
        P(x + 1, 9, 8, 7, "#2a1418");
        P(x, 7, 10, 1, "#a8946c");
        P(x, 17, 10, 1, "#f6eed8");
      }
      P(14, 18, 4, 5, "#2a1418");
      P(15, 23, 2, 1, "#2a1418");
      P(5, 25, 22, 6, "#f6eed8");
      P(5, 24, 22, 1, "#6a5a44");
      for (let x = 5; x < 27; x += 3) {
        P(x, 25, 1, 6, "#7a6a50");
      }
      for (let i = 0; i < 20; i += 1) {
        P(r() * 32, r() * 6, 1, 1, "#c8b894");
      }
    },
    ribs() {
      // cut out: bone bands round the cage, the sternum, the spine
      for (let k = 0; k < 5; k += 1) {
        const y = 2 + k * 6;
        for (let x = 0; x < 32; x += 1) {
          const yy = y + Math.round((Math.abs(x - 16) / 16) * 2.5);
          P(x, yy, 1, 3, k % 2 ? "#e6dabc" : "#dccfae");
          P(x, yy + 2, 1, 1, "#a8946c");
        }
      }
      P(14, 0, 4, 30, "#e6dabc");
      P(15, 0, 1, 30, "#f6eed8");
      P(0, 0, 2, 32, "#d4c6a4");
      P(30, 0, 2, 32, "#d4c6a4");
    },
    rust() {
      // pitted iron with an orange bloom
      P(0, 0, 32, 32, "#5e5460");
      for (let i = 0; i < 12; i += 1) {
        disc(
          r() * 32,
          r() * 32,
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          1 + ((r() * 3) | 0),
          pick(r, ["#a8602a", "#8a4a26", "#6a4a40", "#c07a3a"])
        );
      }
      for (let i = 0; i < 30; i += 1) {
        P(r() * 32, r() * 32, 1, 1, "#9a94a8");
      }
      P(0, 0, 32, 1, "#a8a0b0");
    },
    rag() {
      // dark red cloth, folds, torn at the bottom (cut out)
      P(0, 0, 32, 32, "#9a2434");
      for (let x = 0; x < 32; x += 4) {
        P(x, 0, 1, 32, "#5e1422");
      }
      for (let i = 0; i < 24; i += 1) {
        P(r() * 32, r() * 32, 1, 2 + r() * 3, "#c03a4a");
      }
      P(0, 0, 32, 2, "#d8b048");
      for (let x = 0; x < 32; x += 1) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        const d = 22 + ((r() * 10) | 0);
        g.clearRect(x, d, 1, 32 - d);
      }
    },
    wood() {
      // a buckler: planks, an iron rim and boss
      P(0, 0, 32, 32, "#8a5a34");
      for (let x = 0; x < 32; x += 6) {
        P(x, 0, 1, 32, "#4a3018");
      }
      for (let i = 0; i < 20; i += 1) {
        P(r() * 32, r() * 32, 2 + r() * 4, 1, "#a8703e");
      }
      for (let a = 0; a < 64; a += 1) {
        const t = (a / 64) * Math.PI * 2;
        P(16 + Math.cos(t) * 14.5, 16 + Math.sin(t) * 14.5, 2, 2, "#4a4858");
      }
      disc(16, 16, 4, "#9a98a8");
      disc(15, 15, 1, "#e0e0f0");
    },
    fur() {
      // bat fur in tufts
      P(0, 0, 32, 32, "#583656");
      for (let i = 0; i < 140; i += 1) {
        P(
          r() * 32,
          r() * 32,
          1,
          2 + r() * 3,
          pick(r, ["#7e5480", "#3a2438", "#9a6a9a", "#6a4466"])
        );
      }
      for (const x0 of [0, 26]) {
        P(x0, 0, 6, 32, "#9a7088");
        for (let i = 0; i < 30; i += 1) {
          P(
            x0 + r() * 6,
            r() * 32,
            1,
            2 + r() * 2,
            pick(r, ["#b88aa0", "#8a6078"])
          );
        }
      } // the pale belly
      P(0, 0, 32, 2, "#2a1a28");
    },
    wing() {
      // leathery membrane, finger bones, a scalloped edge (cut out)
      P(0, 0, 32, 32, "#74408a");
      for (let i = 0; i < 16; i += 1) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        disc(r() * 32, 6 + r() * 20, 2 + ((r() * 3) | 0), "#8a56a0");
      }
      for (let k = 0; k < 4; k += 1) {
        let y = 3 + k * 7;
        for (let x = 0; x < 32; x += 1) {
          y += (r() - 0.5) * 0.8 + 0.25;
          P(x, y, 1, 1, "#3a1a4a");
        }
      }
      P(0, 0, 32, 3, "#2a1a2a");
      P(0, 1, 32, 1, "#5a3a5a");
      for (let x = 0; x < 32; x += 1) {
        const d =
          24 + Math.round(Math.abs(Math.sin((x / 32) * Math.PI * 3)) * 7);
        g.clearRect(x, d, 1, 32 - d);
      }
    },
    plate() {
      // blackened armour: a bright edge, rivets, rust runs
      P(0, 0, 32, 32, "#4c4c5e");
      P(0, 0, 32, 2, "#9a9ab4");
      P(0, 30, 32, 2, "#26262e");
      P(0, 15, 32, 1, "#3a3a48");
      for (let x = 3; x < 32; x += 7) {
        P(x, 4, 2, 2, "#b8b8c8");
        P(x, 26, 2, 2, "#b8b8c8");
      }
      for (let i = 0; i < 7; i += 1) {
        P(r() * 32, 6 + r() * 8, 1, 4 + r() * 12, "#8a4a2a");
      }
      for (let i = 0; i < 25; i += 1) {
        P(r() * 32, r() * 32, 1, 1, "#6a6a80");
      }
    },
    flesh() {
      // grey-green dead skin, veins, a stitched seam
      P(0, 0, 32, 32, "#7e8e74");
      for (let i = 0; i < 12; i += 1) {
        disc(
          r() * 32,
          r() * 32,
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          2 + ((r() * 3) | 0),
          pick(r, ["#6e7e64", "#8e9e82", "#6a7466"])
        );
      }
      for (let k = 0; k < 4; k += 1) {
        let x = r() * 32;
        for (let y = 0; y < 32; y += 1) {
          x += (r() - 0.5) * 1.6;
          P(x, y, 1, 1, "#4e5a4a");
        }
      }
      P(4, 16, 24, 1, "#2a2020");
      for (let x = 5; x < 28; x += 3) {
        P(x, 15, 1, 3, "#2a2020");
      }
    },
    stone() {
      // the maul's head: grey, cracked, a glowing rune
      P(0, 0, 32, 32, "#7a7684");
      for (let i = 0; i < 14; i += 1) {
        disc(
          r() * 32,
          r() * 32,
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          2 + ((r() * 3) | 0),
          pick(r, ["#6a6674", "#8a8694", "#726e7c"])
        );
      }
      for (let k = 0; k < 3; k += 1) {
        let x = r() * 32,
          y = 0;
        while (y < 32) {
          P(x, y, 1, 1, "#3a3640");
          x += (r() - 0.5) * 3;
          y += 1;
        }
      }
      P(0, 0, 32, 1, "#aaa6b4");
      P(13, 10, 6, 1, "#ff8a3a");
      P(15, 10, 2, 10, "#ff8a3a");
      P(12, 19, 8, 1, "#ff8a3a");
    },
    horn() {
      for (let y = 0; y < 32; y += 1) {
        P(0, y, 32, 1, shade("#e0d0a8", 0.45 + (y / 32) * 0.6));
      }
      for (let y = 2; y < 32; y += 4) {
        P(0, y, 32, 1, "#6a5a3a");
      }
    },
    strap() {
      // leather, a stitched edge, a brass buckle
      P(0, 0, 32, 32, "#5e3c26");
      P(0, 0, 32, 1, "#7e5a3a");
      for (let x = 1; x < 32; x += 3) {
        P(x, 2, 1, 1, "#c8a070");
        P(x, 29, 1, 1, "#c8a070");
      }
      for (let i = 0; i < 20; i += 1) {
        P(r() * 32, r() * 32, 3, 1, "#4a2e1c");
      }
      P(12, 10, 8, 11, "#d8a840");
      P(14, 12, 4, 7, "#5e3c26");
      P(12, 10, 8, 1, "#ffe090");
    },
    shroud() {
      // a grave-shroud: deep teal, gold-edged, rotted to rags at the hem (cut out)
      P(0, 0, 32, 32, "#245a5e");
      for (let x = 0; x < 32; x += 5) {
        P(x, 0, 2, 32, "#1a4448");
      }
      for (let i = 0; i < 30; i += 1) {
        P(
          r() * 32,
          r() * 32,
          1,
          3 + r() * 4,
          pick(r, ["#2e7070", "#3a8484", "#163a3e"])
        );
      }
      P(0, 0, 32, 2, "#d8b048");
      P(0, 2, 32, 1, "#8a6a2a");
      for (let x = 0; x < 32; x += 1) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        const d = 18 + ((r() * 14) | 0);
        g.clearRect(x, d, 1, 32 - d);
      }
      for (let i = 0; i < 5; i += 1) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        g.clearRect((r() * 30) | 0, (6 + r() * 10) | 0, 2, 2);
      }
    },
    glow() {
      P(0, 0, 32, 32, "#ffffff");
    },
    blade() {
      // a notched, rusty sword
      for (let y = 0; y < 32; y += 1) {
        const d = Math.abs(y - 15.5) / 16;
        P(
          0,
          y,
          32,
          1,
          d > 0.8
            ? "#d8dce8"
            : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
              d < 0.15
              ? "#6a6a7a"
              : shade("#a4a8b8", 1.02 - d * 0.35)
        );
      }
      for (let i = 0; i < 6; i += 1) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        disc(r() * 32, 4 + r() * 24, 1 + ((r() * 2) | 0), "#9a5a30");
      }
      for (let i = 0; i < 5; i += 1) {
        const x = r() * 30;
        P(x, 0, 2, 2, "#3a3440");
        P(x + 3, 30, 2, 2, "#3a3440");
      }
    },
  };
  let seed = 3;
  for (const [name, [cx, cy]] of Object.entries(CELL)) {
    g.save();
    g.translate(cx * 32, cy * 32);
    g.beginPath();
    g.rect(0, 0, 32, 32);
    g.clip();
    cells[name]();
    g.restore();
    if (name !== "glow") {
      ps1Texture(g, 32, 32, {
        colors: 12,
        mottle: 0.05,
        // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
        seed: (seed += 1) - 1,
        dither: 8,
        x0: cx * 32,
        y0: cy * 32,
      });
    }
  }
}
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
let PAGE = null;
// biome-ignore lint/suspicious/noReturnAssign: pre-existing game code; clean up incrementally
const page = () => (PAGE ??= canvasTex(128, 128, paint, { repeat: false }));

// ---------- geometry: flat-shaded faces, each mapped into a cell of the page ----------
class GB {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  p: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  uv: any;

  constructor() {
    this.p = [];
    this.uv = [];
  }
  tri(a, b, c, ua, ub, uc) {
    this.p.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
    return this;
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  U(cell, s, t) {
    const [cx, cy] = CELL[cell];
    return [(cx + 0.03 + s * 0.94) / 4, 1 - (cy + 0.03 + t * 0.94) / 4];
  }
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
  }
  // a box; kt / kb shrink its top / bottom about the middle (tapered limbs); front: the +z face's cell
  box(
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    cell,
    { kt = 1, kb = 1, front = cell, top = cell, skip = "" } = {}
  ) {
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2,
      V = (x, y, z) => {
        const k = y === y1 ? kt : kb;
        return [cx + (x - cx) * k, y, cz + (z - cz) * k];
      };
    const a = V(x0, y0, z1),
      b = V(x1, y0, z1),
      c = V(x1, y1, z1),
      d = V(x0, y1, z1),
      e = V(x1, y0, z0),
      f = V(x0, y0, z0),
      g = V(x0, y1, z0),
      h = V(x1, y1, z0);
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
  }
  // rings from the top down: [y, rx, rz, cz]; n sides, the front (+z) first
  loft(rings, cell, n = 8, { capTop = false, capBot = false, a0 = 0 } = {}) {
    const P = (j, i) => {
      const [y, rx, rz, cz = 0] = rings[j],
        th = a0 + (i / n) * Math.PI * 2;
      return [Math.sin(th) * rx, y, Math.cos(th) * rz + cz];
    };
    const R = rings.length;
    for (let j = 0; j < R - 1; j += 1) {
      for (let i = 0; i < n; i += 1) {
        this.quad(P(j + 1, i), P(j + 1, i + 1), P(j, i + 1), P(j, i), cell, [
          i / n,
          j / (R - 1),
          (i + 1) / n,
          (j + 1) / (R - 1),
        ]);
      }
    }
    const cap = (j, up) => {
      const [y, , , cz = 0] = rings[j],
        c = [0, y, cz],
        uc = this.U(cell, 0.5, 0.5);
      for (let i = 0; i < n; i += 1) {
        const p = P(j, i),
          q = P(j, i + 1);
        if (up) {
          this.tri(c, p, q, uc, this.U(cell, 0, 1), this.U(cell, 1, 1));
        } else {
          this.tri(c, q, p, uc, this.U(cell, 1, 1), this.U(cell, 0, 1));
        }
      }
    };
    if (capTop) {
      cap(0, true);
    }
    if (capBot) {
      cap(R - 1, false);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals(); // not indexed: every face keeps its own normal
    return g;
  }
}
// mirror a geometry left to right (and turn its triangles round so they still face out)
function _mirrorX(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    p.setX(i, -p.getX(i));
  }
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const ix = [];
  for (let i = 0; i < p.count; i += 3) {
    ix.push(i, i + 2, i + 1);
  }
  return reorder(g, ix);
}
function reorder(g, ix) {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "uv"]) {
    const a = g.attributes[name],
      n = a.itemSize,
      arr = new Float32Array(ix.length * n);
    ix.forEach((k, i) => {
      for (let c = 0; c < n; c += 1) {
        arr[i * n + c] = a.array[k * n + c];
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, n));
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
function wing(w, { a, ao, fold, sweep }) {
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const sd = w.sd,
    S = [0.07, 0.035, 0.07],
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    P = [],
    uvs = [],
    cell = CELL.wing,
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    fur = CELL.fur;
  const U = (c, s, t) => [
    (c[0] + 0.03 + s * 0.94) / 4,
    1 - (c[1] + 0.03 + t * 0.94) / 4,
  ];
  // the frame, flat (x out, z forward)
  const a0 = 0.28 - sweep * 0.7,
    E = [S[0] + 0.22 * Math.cos(a0), S[2] + 0.22 * Math.sin(a0)];
  const a1 = a0 - 0.3 - 1.55 * fold,
    Wr = [E[0] + 0.32 * Math.cos(a1), E[1] + 0.32 * Math.sin(a1)];
  const sp = 1 - 0.72 * fold,
    ln = 1 - 0.42 * fold;
  const F = [
    [0.4, 0.47],
    [-0.45, 0.42],
    [-1.15, 0.32],
  ].map(([da, l]) => [
    Wr[0] + l * ln * Math.cos(a1 + da * sp),
    Wr[1] + l * ln * Math.sin(a1 + da * sp),
  ]);
  const B = [0.06, -0.21];
  // lift each point by its beat (inner: a, the hand: ao) about the body's long axis through the shoulder
  const up = (q, ang) => {
    const dx = q[0] - S[0];
    return [S[0] + dx * Math.cos(ang), S[1] + dx * Math.sin(ang), q[1]];
  };
  const pS = [S[0], S[1], S[2]],
    pE = up(E, a),
    pW = up(Wr, ao),
    pF = F.map((q) => up(q, ao)),
    pB = [B[0], -0.01, B[1]];
  const X = (q) => [q[0] * sd, q[1], q[2]];
  const tri = (p0, p1, p2, u0, u1, u2) => {
    if (sd < 0) {
      // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
      [p1, p2] = [p2, p1];
      // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
      [u1, u2] = [u2, u1];
    }
    P.push(...X(p0), ...X(p1), ...X(p2));
    uvs.push(...u0, ...u1, ...u2);
  };
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const M = (k) => U(cell, ...(WUV[k] as [any, any]));
  tri(pW, pF[0], pF[1], M("Wr"), M("F1"), M("F2"));
  tri(pW, pF[1], pF[2], M("Wr"), M("F2"), M("F3"));
  tri(pW, pF[2], pB, M("Wr"), M("F3"), M("B"));
  tri(pW, pB, pE, M("Wr"), M("B"), M("E"));
  tri(pE, pB, pS, M("E"), M("B"), M("S"));
  // bones: fins along the arm, forearm and fingers
  const nrm = (ang) => [-Math.sin(ang), Math.cos(ang), 0];
  const fin = (p, q, ang, h) => {
    const n = nrm(ang),
      A = [p[0] - n[0] * h, p[1] - n[1] * h, p[2]],
      Bq = [q[0] - n[0] * h * 0.6, q[1] - n[1] * h * 0.6, q[2]],
      C = [q[0] + n[0] * h * 0.6, q[1] + n[1] * h * 0.6, q[2]],
      D = [p[0] + n[0] * h, p[1] + n[1] * h, p[2]];
    tri(A, Bq, C, U(fur, 0, 1), U(fur, 1, 1), U(fur, 1, 0));
    tri(A, C, D, U(fur, 0, 1), U(fur, 1, 0), U(fur, 0, 0));
  };
  fin(pS, pE, a, 0.022);
  fin(pE, pW, (a + ao) / 2, 0.018);
  for (const q of pF) {
    fin(pW, q, ao, 0.012);
  }
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const g = w.g,
    pa = g.attributes.position,
    ua = g.attributes.uv;
  pa.array.set(P);
  ua.array.set(uvs);
  pa.needsUpdate = true;
  ua.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
let GEO = null;
function geo() {
  if (GEO) {
    return GEO;
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const G2: any = {};
  // the grave thrall
  G2.pelvis = new GB()
    .box(-0.17, -0.07, -0.1, 0.17, 0.08, 0.1, "bone", { kb: 0.7 })
    .build();
  G2.rag = new GB()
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
  G2.spine = new GB().box(-0.05, 0, -0.05, 0.05, 0.22, 0.04, "bone").build();
  G2.ribs = new GB()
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
  G2.collar = new GB().box(-0.25, 0.3, -0.04, 0.25, 0.37, 0.05, "bone").build();
  G2.shroud = new GB()
    .quad(
      [0.25, -0.98, -0.1],
      [-0.25, -0.98, -0.1],
      [-0.2, 0, 0],
      [0.2, 0, 0],
      "shroud"
    )
    .build();
  G2.neck = new GB().box(-0.04, 0, -0.04, 0.04, 0.08, 0.04, "bone").build();
  G2.cranium = new GB()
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
  G2.face = new GB()
    .box(-0.085, 0.02, 0.0, 0.085, 0.17, 0.128, "bone", {
      front: "skull",
      kb: 0.85,
    })
    .build();
  G2.jaw = new GB()
    .box(-0.07, -0.05, -0.01, 0.07, 0.0, 0.115, "bone", { kb: 0.85 })
    .build();
  G2.eye = new GB().box(-0.03, -0.026, 0, 0.03, 0.026, 0.016, "glow").build();
  G2.upper = new GB()
    .box(-0.045, -0.3, -0.045, 0.045, 0.03, 0.045, "bone", { kb: 0.7 })
    .build();
  G2.fore = new GB()
    .box(-0.04, -0.28, -0.04, 0.04, 0.0, 0.04, "bone", { kb: 0.75 })
    .build();
  G2.hand = new GB()
    .box(-0.045, -0.12, -0.025, 0.045, 0.0, 0.055, "bone", { kb: 0.55 })
    .build();
  G2.thigh = new GB()
    .box(-0.058, -0.42, -0.058, 0.058, 0.03, 0.058, "bone", { kb: 0.7 })
    .build();
  G2.shin = new GB()
    .box(-0.05, -0.43, -0.05, 0.05, 0.0, 0.05, "bone", { kb: 0.75 })
    .build();
  G2.foot = new GB()
    .box(-0.055, -0.06, -0.05, 0.055, 0.0, 0.16, "bone", { kt: 0.9 })
    .build();
  const sw = new GB()
    .box(-0.024, -0.035, -0.09, 0.024, 0.035, 0.08, "strap")
    .box(-0.15, -0.03, 0.08, 0.15, 0.03, 0.12, "rust")
    .box(-0.05, -0.012, 0.12, 0.05, 0.012, 0.86, "blade");
  const tU = (gb, cell) => [
    gb.U(cell, 0, 1),
    gb.U(cell, 1, 1),
    gb.U(cell, 0.5, 0),
  ];
  sw.tri(
    [-0.05, 0.012, 0.86],
    [0.05, 0.012, 0.86],
    [0, 0, 0.98],
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    ...(tU(sw, "blade") as [any, any, any])
  ).tri(
    [0.05, -0.012, 0.86],
    [-0.05, -0.012, 0.86],
    [0, 0, 0.98],
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    ...(tU(sw, "blade") as [any, any, any])
  );
  G2.sword = sw.build();
  G2.buckler = new GB()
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
  G2.helm = new GB()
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
  G2.batBody = new GB()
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
  G2.batHead = new GB()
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
  G2.batSnout = new GB()
    .box(-0.038, -0.035, 0.07, 0.038, 0.012, 0.135, "fur", { kt: 0.8 })
    .box(-0.018, -0.008, 0.132, 0.018, 0.012, 0.142, "strap")
    .build();
  G2.batJaw = new GB()
    .box(-0.032, -0.03, 0.0, 0.032, -0.006, 0.075, "fur")
    .box(-0.028, -0.004, 0.058, -0.016, 0.03, 0.07, "bone", { kt: 0.2 })
    .box(0.016, -0.004, 0.058, 0.028, 0.03, 0.07, "bone", { kt: 0.2 })
    .build();
  const ears = new GB();
  for (const sd of [-1, 1]) {
    const a = [sd * 0.025, 0.05, 0.01],
      b = [sd * 0.085, 0.035, -0.04],
      c = [sd * 0.095, 0.22, -0.06];
    ears
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      .tri(a, b, c, ...(tU(ears, "wing") as [any, any, any]))
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      .tri(b, a, c, ...(tU(ears, "wing") as [any, any, any]));
  }
  G2.batEars = ears.build();
  G2.batEye = new GB()
    .box(-0.02, -0.017, 0, 0.02, 0.017, 0.012, "glow")
    .build();
  G2.batLeg = new GB()
    .box(-0.012, -0.13, -0.012, 0.012, 0, 0.012, "fur")
    .box(-0.022, -0.15, -0.01, 0.022, -0.13, 0.05, "bone", { kt: 0.6 })
    .build();
  const tail = new GB();
  {
    const a = [0.05, 0, 0.02],
      b = [-0.05, 0, 0.02],
      c = [0, -0.02, -0.26];
    tail
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      .tri(a, b, c, ...(tU(tail, "wing") as [any, any, any]))
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      .tri(b, a, c, ...(tU(tail, "wing") as [any, any, any]));
  }
  G2.batTail = tail.build();
  // the barrow brute
  G2.bPelvis = new GB()
    .box(-0.3, -0.12, -0.2, 0.3, 0.16, 0.2, "plate", { kb: 0.85 })
    .build();
  G2.bLoin = new GB()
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
  G2.bBelly = new GB().box(-0.25, 0, -0.18, 0.25, 0.27, 0.19, "flesh").build();
  G2.bTorso = new GB()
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
  G2.bPaul = new GB()
    .box(-0.2, -0.1, -0.23, 0.2, 0.16, 0.23, "plate", { kt: 0.7 })
    .build();
  G2.bHead = new GB()
    .box(-0.15, 0, -0.14, 0.15, 0.31, 0.16, "rust", {
      kt: 0.82,
      front: "plate",
    })
    .build();
  G2.bHorn = new GB()
    .box(-0.04, 0, -0.04, 0.04, 0.34, 0.04, "horn", { kt: 0.15 })
    .build();
  G2.bSlit = new GB().box(-0.11, -0.022, 0, 0.11, 0.022, 0.012, "glow").build();
  G2.bUpper = new GB()
    .box(-0.11, -0.5, -0.11, 0.11, 0.05, 0.11, "flesh", { kb: 0.8 })
    .build();
  G2.bFore = new GB()
    .box(-0.1, -0.48, -0.1, 0.1, 0, 0.1, "plate", { kb: 0.85 })
    .build();
  G2.bHand = new GB()
    .box(-0.09, -0.17, -0.07, 0.09, 0, 0.09, "flesh", { kb: 0.8 })
    .build();
  G2.bThigh = new GB()
    .box(-0.13, -0.52, -0.13, 0.13, 0.04, 0.13, "strap", { kb: 0.8 })
    .build();
  G2.bShin = new GB()
    .box(-0.12, -0.55, -0.12, 0.12, 0, 0.13, "plate", { kb: 0.85 })
    .build();
  G2.bFoot = new GB()
    .box(-0.13, -0.09, -0.12, 0.13, 0, 0.27, "plate", { kt: 0.85 })
    .build();
  G2.maul = new GB()
    .box(-0.035, -0.035, -0.35, 0.035, 0.035, 1.2, "strap")
    .box(-0.17, -0.2, 1.12, 0.17, 0.2, 1.62, "stone")
    .box(-0.19, -0.22, 1.1, 0.19, 0.22, 1.18, "rust")
    .box(-0.19, -0.22, 1.56, 0.19, 0.22, 1.64, "rust")
    .build();
  // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
  // biome-ignore lint/suspicious/noReturnAssign: pre-existing game code; clean up incrementally
  return (GEO = G2);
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

export class Enemies {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  W: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  atlas: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cc: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  debris: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  ended: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  events: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  filter: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  list: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  phys: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  player: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  rayFilter: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  scene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  sfx: any;

  constructor(scene, { W, phys, player, sfx, atlas }) {
    this.scene = scene;
    this.W = W;
    this.phys = phys;
    this.player = player;
    this.sfx = sfx;
    this.atlas = atlas;
    this.list = [];
    this.debris = [];
    this.events = [];
    this.ended = false;
    const cc = phys.world.createCharacterController(0.02);
    cc.setUp({ x: 0, y: 1, z: 0 });
    cc.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    cc.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    cc.enableAutostep(0.42, 0.12, true);
    cc.enableSnapToGround(0.4);
    cc.setApplyImpulsesToDynamicBodies(false);
    cc.setSlideEnabled(true);
    this.cc = cc;
    this.filter = groups(
      G.ENEMY,
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      G.STATIC | G.PROP | G.PLANK | G.CHAR | G.ENEMY
    );
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    this.rayFilter = groups(G.ENEMY, G.STATIC | G.PROP | G.PLANK);
  }
  // kind, where, options ({ buried, helm, shield, yaw })
  spawn(kind, x, y, z, o = {}) {
    const f = {
      kind,
      K: KIND[kind],
      home: new THREE.Vector3(x, y, z),
      o,
      seed: this.list.length * 7.31 + 1,
    };
    this.list.push(f);
    this.make(f);
    return f;
  }
  make(f) {
    const r = rng(Math.floor(f.seed * 1000)),
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      K = f.K,
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      o = f.o;
    f.r = r;
    f.alive = true;
    f.hp = K.hp;
    f.pos = f.home.clone();
    f.vel = new THREE.Vector3();
    f.yaw = o.yaw ?? r() * 6.28;
    // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
    f.state = o.buried ? "buried" : f.kind === "bat" ? "hover" : "idle";
    f.st = r() * 2;
    f.cd = 0;
    f.flash = 0;
    f.phase = r() * 6;
    f.speed = 0;
    f.hits = 0;
    f.cur = {};
    f.wander = null;
    f.deadT = 0;
    f.grounded = true;
    f.orbit = r() * 6.28;
    f.mat = mat({ map: page(), mode: "lit", amb: 0.55, alphaTest: 0.5 });
    f.thin = mat({
      map: page(),
      mode: "lit",
      amb: 0.55,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    f.eyeMat = mat({ map: page(), mode: "unlit", color: K.eye });
    f.eyeCol = new THREE.Color(K.eye);
    const model =
      f.kind === "thrall"
        ? this.thrall(f, r)
        : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          f.kind === "brute"
          ? this.brute(f, r)
          : this.bat(f, r);
    f.root = model.root;
    f.J = model.J;
    f.parts = model.parts;
    this.scene.add(f.root);
    if (this.atlas) {
      f.shadow = blobShadow(this.atlas);
      f.shadow.scale.setScalar(
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        f.kind === "brute" ? 1.9 : f.kind === "bat" ? 1.1 : 1.2
      );
      this.scene.add(f.shadow);
    }
    if (f.kind !== "bat") {
      const w = this.phys.world;
      f.body = w.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          f.pos.x,
          f.pos.y + K.half + K.rad,
          f.pos.z
        )
      );
      f.col = w.createCollider(
        RAPIER.ColliderDesc.capsule(K.half, K.rad)
          .setCollisionGroups(this.filter)
          .setFriction(0),
        f.body
      );
      if (f.state === "buried") {
        f.col.setEnabled(false);
      }
    }
    this.place(f);
  }

  // ---- models: joints are Groups; each part is a Mesh on its joint ----
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  rig() {
    const root = new THREE.Group(),
      body = new THREE.Group();
    root.add(body);
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const J: any = { body },
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      parts = [];
    const joint = (name, parent, x, y, z) => {
      const j = new THREE.Group();
      j.position.set(x, y, z);
      J[parent].add(j);
      J[name] = j;
      return j;
    };
    const part = (jn, g, m, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      J[jn].add(mesh);
      parts.push(mesh);
      return mesh;
    };
    return { root, J, parts, joint, part };
  }
  thrall(f, r) {
    const Gm = geo(),
      M = f.mat,
      T = f.thin,
      E = f.eyeMat,
      { root, J, parts, joint, part } = this.rig();
    joint("hips", "body", 0, 0.92, 0);
    part("hips", Gm.pelvis, M);
    part("hips", Gm.rag, T);
    joint("spine", "hips", 0, 0.05, -0.01);
    part("spine", Gm.spine, M);
    joint("chest", "spine", 0, 0.2, 0);
    part("chest", Gm.ribs, T);
    part("chest", Gm.collar, M);
    joint("neck", "chest", 0, 0.36, 0.01);
    part("neck", Gm.neck, M);
    joint("head", "neck", 0, 0.07, 0.01);
    J.head.scale.setScalar(1.22);
    part("head", Gm.cranium, M);
    part("head", Gm.face, M);
    for (const s of [-1, 1]) {
      part("head", Gm.eye, E, s * 0.034, 0.112, 0.128);
    }
    if (f.o.shroud ?? r() < 0.6) {
      joint("cape", "chest", 0, 0.35, -0.08);
      part("cape", Gm.shroud, T);
    }
    if (f.o.helm ?? r() < 0.45) {
      part("head", Gm.helm, M);
    }
    joint("jaw", "head", 0, 0.03, 0.02);
    part("jaw", Gm.jaw, M);
    for (const [S, s] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`sh${S}`, "chest", s * 0.21, 0.33, 0);
      part(`sh${S}`, Gm.upper, M);
      joint(`el${S}`, `sh${S}`, 0, -0.3, 0);
      part(`el${S}`, Gm.fore, M);
      joint(`wr${S}`, `el${S}`, 0, -0.28, 0);
      part(`wr${S}`, Gm.hand, M);
      joint(`th${S}`, "hips", s * 0.1, -0.03, 0);
      part(`th${S}`, Gm.thigh, M);
      joint(`kn${S}`, `th${S}`, 0, -0.42, 0);
      part(`kn${S}`, Gm.shin, M);
      joint(`ft${S}`, `kn${S}`, 0, -0.43, 0);
      part(`ft${S}`, Gm.foot, M);
    }
    joint("blade", "wrR", 0, -0.08, 0.01);
    J.blade.rotation.x = 1.15;
    part("blade", Gm.sword, M); // held point-forward, a little down
    if (f.o.shield ?? r() < 0.4) {
      part("wrL", Gm.buckler, M, 0.06, -0.08, 0.02);
    }
    return { root, J, parts };
  }
  brute(f, _r) {
    const Gm = geo(),
      M = f.mat,
      T = f.thin,
      E = f.eyeMat,
      { root, J, parts, joint, part } = this.rig();
    joint("hips", "body", 0, 1.24, 0);
    part("hips", Gm.bPelvis, M);
    part("hips", Gm.bLoin, T);
    joint("spine", "hips", 0, 0.12, 0);
    part("spine", Gm.bBelly, M);
    joint("chest", "spine", 0, 0.24, 0.02);
    part("chest", Gm.bTorso, M);
    for (const s of [-1, 1]) {
      const p = part("chest", Gm.bPaul, M, s * 0.46, 0.64, 0);
      p.rotation.z = -s * 0.35;
    }
    joint("neck", "chest", 0, 0.68, 0.16);
    joint("head", "neck", 0, 0.02, 0.02);
    part("head", Gm.bHead, M);
    part("head", Gm.bSlit, E, 0, 0.16, 0.162);
    for (const s of [-1, 1]) {
      const h = part("head", Gm.bHorn, M, s * 0.14, 0.2, 0);
      h.rotation.set(-0.3, 0, -s * 0.9);
    }
    joint("jaw", "head", 0, 0, 0);
    for (const [S, s] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`sh${S}`, "chest", s * 0.5, 0.58, 0);
      part(`sh${S}`, Gm.bUpper, M);
      joint(`el${S}`, `sh${S}`, 0, -0.5, 0);
      part(`el${S}`, Gm.bFore, M);
      joint(`wr${S}`, `el${S}`, 0, -0.48, 0);
      part(`wr${S}`, Gm.bHand, M);
      joint(`th${S}`, "hips", s * 0.2, -0.08, 0);
      part(`th${S}`, Gm.bThigh, M);
      joint(`kn${S}`, `th${S}`, 0, -0.52, 0);
      part(`kn${S}`, Gm.bShin, M);
      joint(`ft${S}`, `kn${S}`, 0, -0.55, 0);
      part(`ft${S}`, Gm.bFoot, M);
    }
    joint("blade", "wrR", 0, -0.1, 0.02);
    J.blade.rotation.x = 0.55;
    part("blade", Gm.maul, M);
    return { root, J, parts };
  }
  bat(f, _r) {
    const Gm = geo(),
      M = f.mat,
      T = f.thin,
      E = f.eyeMat,
      { root, J, parts, joint, part } = this.rig();
    J.body.scale.setScalar(1.3);
    joint("torso", "body", 0, 0, 0);
    part("torso", Gm.batBody, M);
    joint("head", "torso", 0, 0.035, 0.2);
    part("head", Gm.batHead, M);
    part("head", Gm.batSnout, M);
    part("head", Gm.batEars, T);
    for (const s of [-1, 1]) {
      part("head", Gm.batEye, E, s * 0.04, 0.03, 0.078);
    }
    joint("jaw", "head", 0, -0.02, 0.06);
    part("jaw", Gm.batJaw, M);
    for (const [S, s] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`leg${S}`, "torso", s * 0.045, -0.06, -0.15);
      part(`leg${S}`, Gm.batLeg, M);
    }
    joint("tail", "torso", 0, -0.03, -0.2);
    part("tail", Gm.batTail, T);
    // the wings: rebuilt every frame from the frame of bones (see wing())
    f.wings = [1, -1].map((sd) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
      );
      g.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 6), 2)
      );
      g.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
      );
      const m = part("torso", g, T);
      m.frustumCulled = false;
      return { sd, g };
    });
    f.wp = { a: 0.4, ao: 0.4, fold: 0.2, sweep: 0 };
    return { root, J, parts };
  }

  // ---- what the knight's sword can hit ----
  targets() {
    return this.list.filter(
      (f) =>
        f.alive && f.state !== "buried" && !(f.state === "rise" && f.st < 0.5)
    );
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  center(f) {
    return f.kind === "bat"
      ? f.pos
      : new THREE.Vector3(f.pos.x, f.pos.y + f.K.h * 0.5, f.pos.z);
  }
  // a sword hit: dir is the push direction (x, z), dmg 1 or 2; returns whether it was destroyed
  hurt(f, dir, power, dmg, step) {
    if (!f.alive) {
      return false;
    }
    f.hp -= dmg;
    f.flash = 1;
    f.hits += 1;
    if (f.hp <= 0) {
      this.kill(f, dir, power);
      return true;
    }
    const heavy = f.kind === "brute";
    f.vel.x += dir.x * (heavy ? 1.6 : 5.5) * power;
    f.vel.z += dir.z * (heavy ? 1.6 : 5.5) * power;
    if (!heavy || step === 2 || f.hits % 3 === 0) {
      this.set(f, "stagger");
    } else if (
      f.state === "idle" ||
      f.state === "return" ||
      f.state === "alert"
    ) {
      this.set(f, "chase");
    }
    this.sfx?.rattle(heavy ? 0.6 : 1);
    return false;
  }
  kill(f, dir, power) {
    f.alive = false;
    f.deadT = 0;
    if (f.col) {
      this.phys.world.removeCollider(f.col, false);
      this.phys.world.removeRigidBody(f.body);
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      f.col = f.body = null;
    }
    f.root.updateMatrixWorld(true);
    for (const m of f.parts) {
      this.scene.attach(m);
      const up = f.kind === "bat" ? 0.5 : 2.5 + Math.random() * 3;
      this.debris.push({
        m,
        v: new THREE.Vector3(
          dir.x * power * (1.5 + Math.random() * 2.5) +
            (Math.random() - 0.5) * 3,
          up,
          dir.z * power * (1.5 + Math.random() * 2.5) +
            (Math.random() - 0.5) * 3
        ),
        w: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        gy: f.kind === "bat" ? this.groundAt(f.pos) : f.pos.y,
        t: 0,
        f,
      });
    }
    this.scene.remove(f.root);
    if (f.shadow) {
      this.scene.remove(f.shadow);
    }
    this.events.push({ die: this.center(f).clone(), kind: f.kind });
    if (Math.random() < (f.kind === "brute" ? 1 : 0.4)) {
      this.events.push({
        drop: new THREE.Vector3(
          f.pos.x,
          f.kind === "bat" ? this.groundAt(f.pos) : f.pos.y,
          f.pos.z
        ),
      });
    }
  }
  groundAt(p) {
    const h = this.phys.world.castRay(
      new RAPIER.Ray({ x: p.x, y: p.y + 0.5, z: p.z }, { x: 0, y: -1, z: 0 }),
      40,
      true,
      undefined,
      this.rayFilter
    );
    return h ? p.y + 0.5 - h.timeOfImpact : p.y - 2;
  }
  set(f, s) {
    if (f.state === s && s !== "stagger") {
      return;
    }
    f.state = s;
    f.st = 0;
    f.struck = false;
    if (s === "alert") {
      this.sfx?.[
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        f.kind === "brute" ? "growl" : f.kind === "bat" ? "screech" : "hiss"
      ]?.();
    }
    if (s === "windup") {
      this.sfx?.[f.kind === "brute" ? "growl" : "rattle"]?.(
        f.kind === "brute" ? 1.3 : 0.7
      );
    }
    if (s === "strike") {
      this.sfx?.foeSwing?.(f.kind === "brute");
    }
    if (s === "swoop") {
      this.sfx?.screech?.(0.7);
    }
    if (s === "rise") {
      this.sfx?.rise?.();
      this.events.push({ rise: f.home.clone() });
    }
  }
  // every hostile one goes home (after the knight falls)
  calm() {
    for (const f of this.list) {
      if (f.alive && f.state !== "buried") {
        f.hp = f.K.hp;
        this.set(f, f.kind === "bat" ? "hover" : "return");
      }
    }
  }
  // dawn: the dead crumble, and don't come back
  dawn() {
    this.ended = true;
    for (const f of this.list) {
      if (f.alive) {
        if (f.state === "buried") {
          f.alive = false;
          this.scene.remove(f.root);
          if (f.col) {
            this.phys.world.removeCollider(f.col, false);
            this.phys.world.removeRigidBody(f.body);
            f.col = null;
          }
          continue;
        }
        this.kill(f, { x: 0, z: 0 }, 0.3);
      }
    }
  }

  // active: false while you talk, on the title screen, in the finale (they stand still; bones still fall)
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  update(dt, t, active = true) {
    const P = this.player,
      pp = P.pos;
    const able = active && !(P.down > 0) && !P.swim;
    for (const f of this.list) {
      if (!f.alive) {
        f.deadT += dt;
        // (destroyed stays destroyed: a place you've cleared stays cleared)
        continue;
      }
      const near = f.pos.distanceTo(pp) < 70;
      if (!near && f.state !== "buried") {
        f.root.visible = f.pos.distanceTo(pp) < 120;
        continue;
      }
      f.root.visible = true;
      if (!active) {
        this.pose(f, dt, t);
        continue;
      }
      f.st += dt;
      f.cd -= dt;
      f.flash = Math.max(0, f.flash - dt * 6);
      if (f.kind === "bat") {
        this.thinkBat(f, dt, t, able);
      } else {
        this.think(f, dt, t, able);
      }
      this.pose(f, dt, t);
      if (f.shadow) {
        const gy = f.kind === "bat" ? this.groundAt(f.pos) : f.pos.y,
          h = f.pos.y - gy;
        f.shadow.visible = f.state !== "buried" && h < 12;
        f.shadow.position.set(f.pos.x, gy + 0.03, f.pos.z);
        if (f.kind === "bat") {
          f.shadow.scale.setScalar(Math.max(0.45, 1.3 - h * 0.12));
        }
      }
      const k = 1 + f.flash * 2.6;
      f.mat.uniforms.uColor.value.setScalar(k);
      f.thin.uniforms.uColor.value.setScalar(k);
    }
    // bones: thrown, bouncing, settling, then sinking away
    for (let i = this.debris.length - 1; i >= 0; i -= 1) {
      const d = this.debris[i],
        // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
        m = d.m;
      d.t += dt;
      if (d.t < 4) {
        d.v.y -= GRAVITY * 0.9 * dt;
        m.position.addScaledVector(d.v, dt);
        m.rotation.x += d.w.x * dt;
        m.rotation.y += d.w.y * dt;
        m.rotation.z += d.w.z * dt;
        if (m.position.y < d.gy + 0.05) {
          m.position.y = d.gy + 0.05;
          if (d.v.y < -1.2) {
            d.v.y *= -0.32;
            d.v.x *= 0.55;
            d.v.z *= 0.55;
            d.w.multiplyScalar(0.5);
            if (Math.random() < 0.3) {
              this.sfx?.clack?.();
            }
          } else {
            d.v.set(0, 0, 0);
            d.w.multiplyScalar(0.8);
          }
        }
      } else if (d.t < 6) {
        m.position.y -= dt * 0.35;
      } else {
        this.scene.remove(m);
        this.debris.splice(i, 1);
      }
    }
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  place(f) {
    f.root.position.copy(f.pos);
    f.root.rotation.y = f.yaw;
    if (f.state === "buried") {
      f.root.position.y -= 1.95;
    }
    if (f.state === "rise") {
      f.root.position.y -= 1.95 * (1 - ease(clamp(f.st / 1.3, 0, 1)));
    }
  }
  // can it step forward this way? (not off a ledge, not into deep water)
  safe(f, dx, dz) {
    const o = {
      x: f.pos.x + dx * 0.9,
      y: f.pos.y + 0.6,
      z: f.pos.z + dz * 0.9,
    };
    const h = this.phys.world.castRay(
      new RAPIER.Ray(o, { x: 0, y: -1, z: 0 }),
      2.4,
      true,
      undefined,
      this.rayFilter
    );
    return h && o.y - h.timeOfImpact > -0.7;
  }

  // ---- thralls and brutes ----
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  think(f, dt, _t, able) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const K = f.K,
      P = this.player,
      pp = P.pos;
    const dx = pp.x - f.pos.x,
      dz = pp.z - f.pos.z,
      dy = pp.y - f.pos.y,
      dist = Math.hypot(dx, dz),
      toP = Math.atan2(dx, dz);
    const homeD = Math.hypot(f.home.x - f.pos.x, f.home.z - f.pos.z),
      sees = able && dist < K.sight && Math.abs(dy) < 4;
    let want = 0,
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      face = null,
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      turn = K.turn;
    // biome-ignore lint/style/useDefaultSwitchClause: pre-existing game code; clean up incrementally
    switch (f.state) {
      case "buried":
        if (able && dist < 8.5 && Math.abs(dy) < 3) {
          this.set(f, "rise");
          f.col.setEnabled(true);
          f.yaw = toP;
        }
        break;
      case "rise":
        face = toP;
        turn = 2;
        if (f.st > 1.5) {
          this.set(f, "chase");
        }
        break;
      case "idle": {
        if (sees) {
          this.set(f, "alert");
          break;
        }
        if (!f.wander || f.st > f.wander.t) {
          const a = f.r() * 6.28,
            d = f.r() * 4;
          f.wander = {
            x: f.home.x + Math.cos(a) * d,
            z: f.home.z + Math.sin(a) * d,
            t: f.st + 3 + f.r() * 4,
          };
        }
        const wx = f.wander.x - f.pos.x,
          wz = f.wander.z - f.pos.z;
        if (Math.hypot(wx, wz) > 0.6 && f.st < f.wander.t - 1.5) {
          want = K.walk;
          face = Math.atan2(wx, wz);
        }
        break;
      }
      case "alert":
        face = toP;
        if (f.st > 0.5) {
          this.set(f, "chase");
        }
        break;
      case "chase":
        if (!able || dist > K.sight * 1.7 || homeD > LEASH) {
          this.set(f, "return");
          break;
        }
        face = toP;
        if (dist > K.reach * 0.8) {
          want = K.run;
        }
        if (
          dist < K.reach &&
          f.cd <= 0 &&
          Math.abs(dy) < 1.6 &&
          Math.abs(wrapA(toP - f.yaw)) < 0.5
        ) {
          this.set(f, "windup");
        }
        break;
      case "windup":
        face = toP;
        turn = f.kind === "brute" ? 1.2 : 2.5;
        if (f.st > K.wind) {
          this.set(f, "strike");
        }
        break;
      case "strike":
        want = f.st < K.strike ? K.lunge : 0;
        if (!f.struck && f.st > K.strike * 0.5) {
          f.struck = true;
          this.strike(f);
        }
        if (f.st > K.strike) {
          this.set(f, "recover");
        }
        break;
      case "recover":
        if (f.st > K.rec) {
          f.cd = 0.5 + f.r() * 0.9;
          this.set(f, "chase");
        }
        break;
      case "stagger":
        if (f.st > K.stag) {
          f.cd = Math.max(f.cd, 0.35);
          this.set(f, "chase");
        }
        break;
      case "return": {
        const hx = f.home.x - f.pos.x,
          hz = f.home.z - f.pos.z;
        want = K.walk * 1.6;
        face = Math.atan2(hx, hz);
        if (homeD < 1.2) {
          f.hp = K.hp;
          this.set(f, "idle");
        } else if (sees && homeD < LEASH * 0.6 && dist < K.sight * 0.8) {
          this.set(f, "alert");
        }
        break;
      }
    }
    if (face !== null) {
      f.yaw += clamp(wrapA(face - f.yaw), -turn * dt, turn * dt);
    }
    // walk: ease toward the wanted speed along the facing; knock-back dies away; keep off ledges and deep water
    const fx = Math.sin(f.yaw),
      fz = Math.cos(f.yaw);
    if (want > 0 && !this.safe(f, fx, fz)) {
      want = 0;
    }
    const tx = fx * want,
      tz = fz * want,
      kk = damp(f.state === "strike" ? 12 : 7, dt);
    f.vel.x += (tx - f.vel.x) * kk;
    f.vel.z += (tz - f.vel.z) * kk;
    if (f.state === "rise" || f.state === "buried") {
      f.vel.set(0, 0, 0);
      this.place(f);
      return;
    }
    f.vel.y = f.grounded ? -1 : Math.max(-25, f.vel.y - GRAVITY * dt);
    const mv = { x: f.vel.x * dt, y: f.vel.y * dt, z: f.vel.z * dt };
    this.cc.computeColliderMovement(
      f.col,
      mv,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.filter
    );
    const m = this.cc.computedMovement();
    f.grounded = this.cc.computedGrounded();
    f.pos.x += m.x;
    f.pos.y += m.y;
    f.pos.z += m.z;
    if (f.pos.y < -6) {
      f.pos.copy(f.home);
      f.vel.set(0, 0, 0);
    }
    f.body.setNextKinematicTranslation({
      x: f.pos.x,
      y: f.pos.y + K.half + K.rad,
      z: f.pos.z,
    });
    f.speed = Math.hypot(m.x, m.z) / dt;
    this.place(f);
  }
  // the blow lands: a cut in front (thralls), a slam that hits all round where the maul comes down (brutes)
  strike(f) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const K = f.K,
      P = this.player,
      fx = Math.sin(f.yaw),
      fz = Math.cos(f.yaw);
    if (f.kind === "brute") {
      const c = new THREE.Vector3(
        f.pos.x + fx * 2.0,
        f.pos.y,
        f.pos.z + fz * 2.0
      );
      this.events.push({ slam: c.clone() });
      if (
        Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 2.6 &&
        Math.abs(P.pos.y - c.y) < 1.6
      ) {
        P.hurt(K.dmg, c, K.knock, 7);
      }
      for (const p of this.phys.props) {
        if (
          !p.mesh ||
          p.kind === "door" ||
          p.kind === "plank" ||
          p.kind === "boat"
        ) {
          continue;
        }
        const tr = p.body.translation(),
          ddx = tr.x - c.x,
          ddz = tr.z - c.z,
          d = Math.hypot(ddx, ddz);
        if (d > 3.2 || Math.abs(tr.y - c.y) > 1.5) {
          continue;
        }
        const J = Math.min(p.body.mass() * 6, 500);
        p.body.wakeUp();
        p.body.applyImpulse(
          {
            x: (ddx / (d || 1)) * J * 0.6,
            y: J,
            z: (ddz / (d || 1)) * J * 0.6,
          },
          true
        );
      }
      return;
    }
    const dx = P.pos.x - f.pos.x,
      dz = P.pos.z - f.pos.z,
      d = Math.hypot(dx, dz);
    if (
      d < K.reach + 0.35 &&
      Math.abs(P.pos.y - f.pos.y) < 1.5 &&
      (d < 0.5 || (dx * fx + dz * fz) / d > 0.35)
    ) {
      P.hurt(K.dmg, f.pos, K.knock, 4);
    }
  }

  // ---- bats: hover at home, circle the knight, swoop ----
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  thinkBat(f, dt, t, able) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const K = f.K,
      P = this.player,
      pp = P.pos,
      chest = new THREE.Vector3(pp.x, pp.y + 1.2, pp.z);
    const d3 = f.pos.distanceTo(chest),
      homeD = f.pos.distanceTo(f.home),
      sees = able && d3 < K.sight;
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let target = null,
      sp = 4,
      face = null;
    // biome-ignore lint/style/useDefaultSwitchClause: pre-existing game code; clean up incrementally
    switch (f.state) {
      case "hover":
        target = new THREE.Vector3(
          f.home.x + Math.cos(t * 0.6 + f.seed) * 2.2,
          f.home.y + Math.sin(t * 1.3 + f.seed) * 0.5,
          f.home.z + Math.sin(t * 0.6 + f.seed) * 2.2
        );
        sp = 2.5;
        if (sees) {
          this.set(f, "alert");
        }
        break;
      case "alert":
        target = f.pos.clone().setY(f.pos.y + 0.3);
        face = Math.atan2(pp.x - f.pos.x, pp.z - f.pos.z);
        if (f.st > 0.4) {
          this.set(f, "circle");
          f.circT = 1.3 + f.r() * 1.5;
        }
        break;
      case "circle":
        if (!able || homeD > LEASH) {
          this.set(f, "return");
          break;
        }
        f.orbit += dt * 1.8;
        target = new THREE.Vector3(
          pp.x + Math.cos(f.orbit) * 3.6,
          pp.y + 2.6 + Math.sin(t * 2 + f.seed) * 0.3,
          pp.z + Math.sin(f.orbit) * 3.6
        );
        sp = 7;
        face = Math.atan2(pp.x - f.pos.x, pp.z - f.pos.z);
        if (f.st > f.circT) {
          this.set(f, "swoop");
        }
        break;
      case "swoop":
        target = chest;
        sp = 10.5;
        face = Math.atan2(pp.x - f.pos.x, pp.z - f.pos.z);
        if (!f.struck && d3 < 0.95) {
          f.struck = true;
          P.hurt(1, f.pos, 5, 3);
          this.set(f, "climb");
        } else if (f.st > 1.1) {
          this.set(f, "climb");
        }
        break;
      case "climb":
        target = new THREE.Vector3(
          f.pos.x - Math.sin(f.yaw) * 3,
          pp.y + 4.5,
          f.pos.z - Math.cos(f.yaw) * 3
        );
        sp = 6;
        if (f.st > 0.8) {
          this.set(f, "circle");
          f.circT = 1.2 + f.r() * 1.8;
        }
        break;
      case "stagger":
        target = f.pos.clone();
        sp = 1;
        if (f.st > 0.3) {
          this.set(f, "circle");
        }
        break;
      case "return":
        target = f.home;
        sp = 4.5;
        if (homeD < 1.5) {
          this.set(f, "hover");
        } else if (sees && homeD < LEASH * 0.6) {
          this.set(f, "alert");
        }
        break;
    }
    if (target) {
      const to = target.clone().sub(f.pos),
        L = to.length();
      const want =
        L > 0.05 ? to.multiplyScalar(Math.min(sp, L * 4) / L) : to.set(0, 0, 0);
      f.vel.lerp(want, damp(f.state === "swoop" ? 4 : 3, dt));
    }
    f.pos.addScaledVector(f.vel, dt);
    const floor = this.W.H(f.pos.x, f.pos.z) + 0.7;
    if (f.pos.y < floor) {
      f.pos.y = floor;
      f.vel.y = Math.max(0, f.vel.y);
    }
    const hs = Math.hypot(f.vel.x, f.vel.z);
    if (face === null && hs > 0.5) {
      face = Math.atan2(f.vel.x, f.vel.z);
    }
    if (face !== null) {
      f.yaw += clamp(wrapA(face - f.yaw), -8 * dt, 8 * dt);
    }
    f.speed = hs;
    f.root.position.copy(f.pos);
    f.root.rotation.y = f.yaw;
  }

  // ---- poses ----
  pose(f, dt, t) {
    const p =
      f.kind === "bat" ? this.batPose(f, dt, t) : this.manPose(f, dt, t);
    const fast =
        { strike: 30, windup: 9, stagger: 22, rise: 6, recover: 7 }[f.state] ??
        12,
      k = damp(fast, dt);
    for (const c of new Set([...Object.keys(p), ...Object.keys(f.cur)])) {
      const v = p[c] ?? 0;
      f.cur[c] = (f.cur[c] ?? 0) + (v - (f.cur[c] ?? 0)) * k;
      const [jn, ax] = c.split("."),
        j = f.J[jn];
      if (!j) {
        continue;
      }
      if (jn === "body" && ax === "y") {
        j.position.y = f.cur[c];
      } else {
        j.rotation[ax] = f.cur[c];
      }
    }
    const eye = f.eyeMat.uniforms.uColor.value,
      ek =
        f.state === "windup" || f.state === "swoop"
          ? 1.6 + Math.sin(t * 40) * 0.4
          : 1;
    eye.set(f.eyeCol.r * ek, f.eyeCol.g * ek, f.eyeCol.b * ek);
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  manPose(f, dt, t) {
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const p: any = {},
      brute = f.kind === "brute",
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      K = f.K,
      S = f.state;
    const k = clamp(f.speed / K.run, 0, 1.2);
    f.phase += dt * f.speed * (brute ? 2.0 : 3.0);
    const s = Math.sin(f.phase),
      c = Math.cos(f.phase),
      st = brute ? 0.42 : 0.55;
    p["thL.x"] = -s * st * k;
    p["thR.x"] = s * st * k;
    p["knL.x"] = 0.08 + Math.max(0, c) * 0.85 * k;
    p["knR.x"] = 0.08 + Math.max(0, -c) * 0.85 * k;
    p["ftL.x"] = -Math.max(0, -c) * 0.3 * k;
    p["ftR.x"] = -Math.max(0, c) * 0.3 * k;
    p["body.y"] = (Math.abs(c) - 0.6) * (brute ? 0.08 : 0.05) * k;
    p["hips.y"] = s * 0.12 * k;
    p["chest.y"] = -s * 0.16 * k;
    p["body.z"] = brute ? c * 0.07 * k : 0;
    p["shL.x"] = s * 0.35 * k;
    p["shR.x"] = -s * 0.2 * k - 0.25;
    p["elL.x"] = -0.3;
    p["elR.x"] = -0.55;
    p["shL.z"] = brute ? 0.22 : 0.12;
    p["shR.z"] = brute ? -0.22 : -0.12;
    const chase = S === "chase" ? 1 : 0;
    p["body.x"] = (brute ? 0.1 : 0.16) * chase * k;
    p["chest.x"] = brute
      ? 0.24 + Math.sin(t * 1.6 + f.seed) * 0.04
      : 0.08 + Math.sin(t * 1.9 + f.seed) * 0.03;
    p["neck.x"] = brute ? -0.2 : 0;
    p["head.y"] = S === "idle" ? Math.sin(t * 0.5 + f.seed) * 0.6 : 0;
    // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
    p["head.z"] = brute ? 0 : Math.sin(t * 7.3 + f.seed) > 0.93 ? 0.35 : 0; // the odd twitch
    p["jaw.x"] = brute
      ? 0
      : 0.12 +
        (S === "idle" ? 0.05 : 0.28) * Math.max(0, Math.sin(t * 19 + f.seed));
    if (!brute && chase) {
      p["shL.x"] -= 0.75;
      p["elL.x"] = -0.2;
    } // the free hand reaches for you
    p["cape.x"] = 0.1 + 0.4 * k + Math.sin(t * 2.3 + f.seed) * 0.05; // the shroud streams back as it moves
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const w = (from: any, to: any, u) => {
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      for (const [kk, v] of Object.entries(to) as [string, any][]) {
        p[kk] = (from[kk] ?? p[kk] ?? 0) + (v - (from[kk] ?? p[kk] ?? 0)) * u;
      }
    };
    if (S === "windup") {
      w(
        {},
        brute
          ? {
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
            }
          : {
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
            },
        1
      );
    }
    if (S === "strike" || S === "recover") {
      w(
        {},
        brute
          ? {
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
            }
          : {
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
            },
        S === "recover"
          ? 1 - ease(clamp((f.st - K.rec * 0.4) / (K.rec * 0.6), 0, 1))
          : 1
      );
    }
    if (S === "stagger") {
      w(
        {},
        {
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
        },
        1 - clamp(f.st / K.stag - 0.5, 0, 1)
      );
    }
    if (S === "alert") {
      w(
        {},
        {
          "head.x": -0.2,
          "jaw.x": 0.55,
          "chest.x": brute ? 0.05 : -0.1,
          "shL.z": brute ? 0.5 : 0.35,
          "shR.z": brute ? -0.5 : -0.35,
        },
        Math.sin(clamp(f.st / 0.5, 0, 1) * Math.PI)
      );
    }
    if (S === "rise") {
      const u = f.st;
      p["shL.x"] = -2.7 + Math.sin(u * 9) * 0.3;
      p["shR.x"] = -2.7 + Math.sin(u * 9 + 2) * 0.3;
      p["elL.x"] = -0.3;
      p["elR.x"] = -0.3;
      p["spine.x"] = 0.25;
      p["head.x"] = -0.3;
      p["jaw.x"] = 0.5;
      p["thL.x"] = -0.3;
      p["knL.x"] = 0.6;
    }
    if (S === "buried") {
      p["shL.x"] = -2.9;
      p["shR.x"] = -2.9;
    }
    return p;
  }
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  batPose(f, dt, t) {
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const p: any = {},
      S = f.state,
      swoop = S === "swoop",
      climb = S === "climb",
      calm = S === "hover" || S === "return";
    // the beat: a quick, fully spread downstroke (40% of it), a slower upstroke with the wing half folded; the hand
    // follows the arm a moment late
    f.phase +=
      // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
      dt * Math.PI * 2 * (swoop ? 0.6 : climb ? 3.0 : calm ? 2.0 : 2.5);
    // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
    const stroke = (u) => {
      // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
      u = ((u % 1) + 1) % 1;
      return u < 0.4
        ? 1.05 - 1.85 * ease(u / 0.4)
        : -0.8 + 1.85 * ease((u - 0.4) / 0.6);
    };
    const u = f.phase / (Math.PI * 2),
      uu = ((u % 1) + 1) % 1,
      down = uu < 0.4;
    const want = swoop
      ? { a: 0.25, ao: -0.05, fold: 0.72, sweep: 0.55 }
      : {
          a: stroke(u),
          ao: stroke(u - 0.09) * 1.1,
          fold: down ? 0.04 : 0.55 * Math.sin(((uu - 0.4) / 0.6) * Math.PI),
          sweep: climb ? 0.15 : 0,
        };
    const k = damp(swoop ? 8 : 30, dt);
    for (const key of ["a", "ao", "fold", "sweep"]) {
      f.wp[key] += (want[key] - f.wp[key]) * k;
    }
    for (const w of f.wings) {
      wing(w, f.wp);
    }
    // the body rides each beat; it pitches into a dive, back for a climb, and banks into turns
    const lift = down ? ease(uu / 0.4) : 1 - ease((uu - 0.4) / 0.6);
    p["body.y"] = swoop ? 0 : (lift - 0.5) * 0.09;
    const turn = wrapA(f.yaw - (f.prevYaw ?? f.yaw)) / Math.max(dt, 1e-3);
    f.prevYaw = f.yaw;
    // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
    p["torso.x"] = swoop ? 0.55 : climb ? -0.55 : -0.12 + (lift - 0.5) * 0.12;
    p["torso.z"] = clamp(-turn * 0.16, -0.75, 0.75);
    // the head keeps level and watches the knight; the jaw opens to screech and to bite
    const pl = this.player.pos,
      look = wrapA(Math.atan2(pl.x - f.pos.x, pl.z - f.pos.z) - f.yaw);
    p["head.x"] = -p["torso.x"] * 0.65 + (S === "alert" ? -0.3 : 0);
    p["head.y"] = calm
      ? Math.sin(t * 0.9 + f.seed) * 0.4
      : clamp(look, -0.9, 0.9);
    p["jaw.x"] =
      S === "alert"
        ? 0.7
        : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          swoop
          ? 0.55
          : 0.08 + 0.08 * Math.max(0, Math.sin(t * 13 + f.seed));
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    p["legL.x"] = p["legR.x"] =
      0.5 + (swoop ? 0.6 : 0.15 * Math.sin(f.phase + 1));
    p["tail.x"] = -0.2 + (lift - 0.5) * 0.3;
    if (S === "stagger") {
      p["torso.z"] = 1.1;
      p["head.x"] = 0.5;
    }
    return p;
  }
}
