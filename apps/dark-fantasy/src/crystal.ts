// The dawn crystal: once the bells have rung, a crystal of morning light hangs over the fountain with the
// fifteen freed souls circling it, and flowers open round the basin's rim and on its water. It all grows in the first
// time you come back to the square.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import { ease } from "./finale.ts";
import type { Player } from "./player.ts";
import type { Sfx } from "./sfx.ts";

/** The slice of game state the crystal reads. */
export interface CrystalGameStatus {
  mode: string;
}

/** Everything in main.ts the crystal needs, passed in explicitly. */
export interface CrystalDeps {
  scene: THREE.Scene;
  level: { gemSpots: THREE.Vector3[] };
  state: CrystalGameStatus;
  player: Player;
  sfx: Sfx;
  gemGeo: THREE.BufferGeometry;
  gemCols: string[];
  fx: (
    pos,
    color,
    n,
    opts?: {
      speed?: number;
      up?: number;
      size?: number;
      life?: number;
      grav?: number;
    }
  ) => void;
  /** seconds since the finale started; the crystal waits for it to be done (past 1e8) */
  finaleT: () => number;
}

export function createBloom(deps: CrystalDeps) {
  const { scene, level, state, player, sfx, gemGeo, gemCols } = deps;
  const FX = 0,
    FZ = -4,
    Y = 4.9,
    C = (h) => new THREE.Color(h);
  const root = new THREE.Group();
  root.position.set(FX, 0, FZ);
  root.visible = false;
  scene.add(root);
  const mesh = (p, c, m) => {
    // flat triangles, vertex-coloured
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)
    );
    g.computeVertexNormals();
    return new THREE.Mesh(g, m);
  };
  const glow = (col, k) =>
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity: k,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  // the crystal: an eight-sided bipyramid, its facets pre-lit light and dark in turn so it reads as cut stone
  const spin = new THREE.Group();
  spin.position.y = Y;
  root.add(spin);
  {
    const n = 8,
      top = 1.0,
      bot = -0.9,
      r = 0.44,
      ry = 0.12,
      p: number[] = [],
      c: number[] = [];
    const up = [C("#fffaf0"), C("#ffe08a")],
      dn = [C("#ffb060"), C("#ff7a9a")];
    for (let i = 0; i < n; i += 1) {
      const a0 = (i / n) * Math.PI * 2,
        a1 = ((i + 1) / n) * Math.PI * 2;
      const A = [Math.cos(a0) * r, ry, Math.sin(a0) * r],
        B = [Math.cos(a1) * r, ry, Math.sin(a1) * r];
      const faces: [number[][], THREE.Color][] = [
        [[[0, top, 0], B, A], up[i % 2]],
        [[[0, bot, 0], A, B], dn[i % 2]],
      ];
      for (const [tri, col] of faces) {
        for (const v of tri) {
          p.push(...v);
          c.push(col.r, col.g, col.b);
        }
      }
    }
    spin.add(
      mesh(
        p,
        c,
        mat({ mode: "prelit", intensity: 1.2, side: THREE.DoubleSide })
      )
    );
  }
  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 0),
    glow("#ffd890", 0.1)
  );
  halo.position.y = Y;
  halo.renderOrder = 3;
  root.add(halo);
  const aura = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.25, 1),
    glow("#ff9a60", 0.03)
  );
  aura.position.y = Y;
  aura.renderOrder = 3;
  root.add(aura);
  // a pool of warm light on the water of both bowls
  for (const [y, r, k] of [
    [2.52, 0.86, 0.16],
    [1.38, 2.0, 0.08],
  ]) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 16).rotateX(-Math.PI / 2),
      glow("#ffcf80", k)
    );
    m.position.y = y;
    m.renderOrder = 3;
    root.add(m);
  }
  // the souls: one mote for each skull, in its colour (solid, so it holds its colour against the bright dawn sky), on tilted orbits
  const souls = level.gemSpots.map((_, i) => {
    const m = new THREE.Mesh(
      gemGeo,
      mat({
        color: gemCols[i % gemCols.length],
        mode: "unlit",
        intensity: 1.05,
      })
    );
    m.renderOrder = 4;
    root.add(m);
    return {
      m,
      r: 1.15 + (i % 3) * 0.2,
      sp: 0.55 + (i % 4) * 0.07,
      ph: (i / level.gemSpots.length) * Math.PI * 2,
      tilt: ((i % 5) - 2) * 0.16,
    };
  });
  // the flowers: five or six petals round a gold eye, two leaves under them; each cluster is its own mesh so it can open
  const flowers: { m: THREE.Mesh; d: number }[] = [];
  const HUES = [
    "#ff5a8a",
    "#ffd04a",
    "#b47aff",
    "#fff2e2",
    "#ff8a3a",
    "#7ac8ff",
  ];
  function cluster(x, y, z, heads, leafCol, pad) {
    const p: number[] = [],
      c: number[] = [],
      push = (tri: number[][], col: THREE.Color) => {
        for (const v of tri) {
          p.push(v[0], v[1], v[2]);
          c.push(col.r, col.g, col.b);
        }
      };
    // a lily pad: a flat fan with a notch cut out of it
    const lilyPad = (R) => {
      const n = 9,
        cx = 0,
        cz = 0,
        k0 = Math.random() * 6.3;
      for (let i = 0; i < n; i += 1) {
        const a0 = k0 + (i / (n + 1)) * Math.PI * 2,
          a1 = k0 + ((i + 1) / (n + 1)) * Math.PI * 2;
        push(
          [
            [cx, 0, cz],
            [cx + Math.cos(a1) * R, 0, cz + Math.sin(a1) * R],
            [cx + Math.cos(a0) * R, 0, cz + Math.sin(a0) * R],
          ],
          i % 2 ? C("#3a9a48") : C("#4ab858")
        );
      }
    };
    // leaves
    const leafPair = (h, L, cols) => {
      for (let k = 0; k < 2; k += 1) {
        const a = h.a + k * Math.PI + 0.5,
          l = L * 1.5;
        push(
          [
            [h.x, 0.01, h.z],
            [
              h.x + Math.cos(a + 0.35) * l * 0.5,
              0.04,
              h.z + Math.sin(a + 0.35) * l * 0.5,
            ],
            [h.x + Math.cos(a) * l, 0.02, h.z + Math.sin(a) * l],
          ],
          C(cols[k % 2])
        );
        push(
          [
            [h.x, 0.01, h.z],
            [h.x + Math.cos(a) * l, 0.02, h.z + Math.sin(a) * l],
            [
              h.x + Math.cos(a - 0.35) * l * 0.5,
              0.04,
              h.z + Math.sin(a - 0.35) * l * 0.5,
            ],
          ],
          C(cols[(k + 1) % 2])
        );
      }
    };
    // petals: a diamond from the eye out, tipped up
    const petals = (h, n, L, col, inner, lift, yy) => {
      for (let i = 0; i < n; i += 1) {
        const a = h.a + (i / n) * Math.PI * 2,
          w = (Math.PI / n) * 0.9,
          o = [h.x, yy, h.z];
        const side = (da, f) => [
          h.x + Math.cos(a + da) * L * f,
          yy + L * f * lift * 0.6,
          h.z + Math.sin(a + da) * L * f,
        ];
        const tip = [
          h.x + Math.cos(a) * L,
          yy + L * lift,
          h.z + Math.sin(a) * L,
        ];
        const s0 = side(-w, 0.55),
          s1 = side(w, 0.55);
        push([o, s1, s0], inner);
        push([s0, s1, tip], col);
      }
    };
    if (pad) {
      lilyPad(pad);
    }
    for (const h of heads) {
      const n = h.n ?? 5,
        L = h.s,
        col = C(h.col),
        inner = col.clone().lerp(C("#ffffff"), 0.35),
        lift = h.lift ?? 0.45,
        yy = h.y ?? 0.06;
      if (leafCol) {
        leafPair(h, L, leafCol);
      }
      petals(h, n, L, col, inner, lift, yy);
      const e = L * 0.28; // the eye
      push(
        [
          [h.x - e, yy + 0.01, h.z],
          [h.x, yy + e * 1.2, h.z],
          [h.x + e, yy + 0.01, h.z],
        ],
        C("#ffe060")
      );
      push(
        [
          [h.x, yy + 0.01, h.z - e],
          [h.x, yy + e * 1.2, h.z],
          [h.x, yy + 0.01, h.z + e],
        ],
        C("#f0b030")
      );
    }
    const m = mesh(
      p,
      c,
      mat({ mode: "prelit", intensity: 1.05, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.scale.setScalar(0.001);
    root.add(m);
    flowers.push({ m, d: flowers.length * 0.07 });
  }
  // round the rim, in little clumps of two or three
  for (let k = 0; k < 10; k += 1) {
    const a = (k / 10) * Math.PI * 2 + 0.2,
      r = 2.27,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      heads: {
        x: number;
        z: number;
        a: number;
        s: number;
        col: string;
        n?: number;
        lift?: number;
        y?: number;
      }[] = [];
    const m = 2 + (k % 2);
    for (let j = 0; j < m; j += 1) {
      const da = (j - (m - 1) / 2) * 0.09,
        rr = r + (j % 2 ? 0.08 : -0.06);
      heads.push({
        x: Math.cos(a + da) * rr - x,
        z: Math.sin(a + da) * rr - z,
        a: k + j * 1.7,
        s: 0.13 + ((k + j) % 3) * 0.025,
        col: HUES[(k * 2 + j) % HUES.length],
      });
    }
    cluster(x, 1.62, z, heads, ["#4aa848", "#2e7a36"], undefined);
  }
  // water lilies on the basin, and a few small blossoms afloat in the top bowl
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 + 0.6,
      r = 1.25 + (k % 2) * 0.4;
    cluster(
      Math.cos(a) * r,
      1.37,
      Math.sin(a) * r,
      [
        {
          x: 0.05,
          z: 0.04,
          a: k,
          s: 0.16,
          n: 6,
          lift: 0.9,
          y: 0.03,
          col: ["#fff2f6", "#ff9ac0", "#ffe8a0"][k % 3],
        },
      ],
      null,
      0.3
    );
  }
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    cluster(
      Math.cos(a) * 0.6,
      2.51,
      Math.sin(a) * 0.6,
      [
        {
          x: 0,
          z: 0,
          a: k,
          s: 0.1,
          n: 5,
          lift: 0.7,
          y: 0.02,
          col: HUES[(k * 2 + 1) % HUES.length],
        },
      ],
      null,
      undefined
    );
  }
  const S0 = { t: -1 };

  return {
    update(dt, t) {
      if (S0.t < 0) {
        // waiting: the bells must have rung, and you must be back in the square
        if (
          !(deps.finaleT() > 1e8) ||
          state.mode !== "play" ||
          Math.hypot(player.pos.x - FX, player.pos.z - FZ) > 30
        ) {
          return;
        }
        S0.t = 0;
        root.visible = true;
        sfx.spell();
        deps.fx(new THREE.Vector3(FX, Y, FZ), "#ffe8a8", 18, {
          speed: 2.2,
          up: 2,
          size: 0.12,
          life: 1.1,
          grav: -1,
        });
      }
      S0.t += dt;
      const u = S0.t;
      const g = ease(u / 1.6),
        bob = Math.sin(t * 1.3) * 0.12;
      spin.scale.setScalar(Math.max(0.001, g));
      spin.position.y = Y + bob;
      spin.rotation.y = t * 0.6;
      halo.position.y = Y + bob;
      aura.position.y = Y + bob;
      halo.scale.setScalar(Math.max(0.001, g * (1 + 0.12 * Math.sin(t * 2.4))));
      aura.scale.setScalar(Math.max(0.001, g * (1 + 0.06 * Math.sin(t * 1.1))));
      for (const s of souls) {
        const a = s.ph + t * s.sp,
          r = s.r * (0.3 + 0.7 * g),
          k = ease((u - 0.4) / 1.6);
        s.m.position.set(
          Math.cos(a) * r,
          Y + bob + Math.sin(a) * r * s.tilt + Math.sin(t * 1.7 + s.ph) * 0.1,
          Math.sin(a) * r
        );
        s.m.scale.setScalar(Math.max(0.001, 0.3 * k));
        s.m.rotation.y = t * 2 + s.ph;
      }
      for (const f of flowers) {
        const k = ease((u - 0.8 - f.d) / 0.7);
        f.m.scale.setScalar(
          Math.max(0.001, k * (1 + 0.25 * Math.sin(Math.min(1, k) * Math.PI)))
        );
      }
    },
    get open() {
      return S0.t >= 0;
    },
  };
}
