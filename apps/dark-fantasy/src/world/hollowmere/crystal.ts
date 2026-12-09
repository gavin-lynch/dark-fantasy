// The dawn crystal: once the bells have rung, a crystal of morning light hangs over the fountain with the
// fifteen freed souls circling it, and flowers open round the basin's rim and on its water. It all grows in the first
// time you come back to the square.
import type { GameMode } from "../../shell/types.ts";
import { FOUNTAIN } from "../../content/heights.ts";
import * as THREE from "three";
import type { Mat } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import type { Player } from "../../actors/player/player.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import { easeClamped } from "@df/core/math/scalar.ts";
import { ringAngle } from "@df/core/math/ring.ts";

/** The slice of game state the crystal reads. */
export interface CrystalGameStatus {
  mode: GameMode;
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
    pos: THREE.Vector3,
    color: THREE.ColorRepresentation,
    count: number,
    opts?: {
      speed?: number;
      up?: number;
      size?: number;
      life?: number;
      grav?: number;
    }
  ) => void;
  /** seconds since the finale started; the crystal waits for it to be done (past 1e8) */
  finaleEnded: () => boolean;
}

/** One flower in a cluster: where it sits (cluster-local), its turn, size and colour; petal count, tip lift and height optional. */
interface FlowerHead {
  x: number;
  z: number;
  a: number;
  s: number;
  col: string;
  n?: number;
  lift?: number;
  y?: number;
}

export function createBloom(deps: CrystalDeps) {
  const { scene, level, state, player, sfx, gemGeo, gemCols } = deps;
  const { x: fountainX, z: fountainZ, rimY } = FOUNTAIN,
    crystalY = 4.9,
    toColor = (hex: THREE.ColorRepresentation | undefined) =>
      new THREE.Color(hex);
  const root = new THREE.Group();
  root.position.set(fountainX, 0, fountainZ);
  root.visible = false;
  scene.add(root);
  const mesh = (positions: number[], colors: number[], material: Mat) => {
    // flat triangles, vertex-coloured
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3)
    );
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(
        new Array((positions.length / 3) * 2).fill(0),
        2
      )
    );
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, material);
  };
  const glow = (col: string, intensity: number) =>
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  // the crystal: an eight-sided bipyramid, its facets pre-lit light and dark in turn so it reads as cut stone
  const spin = new THREE.Group();
  spin.position.y = crystalY;
  root.add(spin);
  {
    const sides = 8,
      top = 1.0,
      bot = -0.9,
      radius = 0.44,
      girdleY = 0.12,
      positions: number[] = [],
      colors: number[] = [];
    const upperCols = [toColor("#fffaf0"), toColor("#ffe08a")],
      lowerCols = [toColor("#ffb060"), toColor("#ff7a9a")];
    for (let i = 0; i < sides; i += 1) {
      const a0 = ringAngle(i, sides),
        a1 = ringAngle(i, sides, 1);
      const cornerA = [Math.cos(a0) * radius, girdleY, Math.sin(a0) * radius],
        cornerB = [Math.cos(a1) * radius, girdleY, Math.sin(a1) * radius];
      const faces: [number[][], THREE.Color][] = [
        [[[0, top, 0], cornerB, cornerA], upperCols[i % 2]],
        [[[0, bot, 0], cornerA, cornerB], lowerCols[i % 2]],
      ];
      for (const [tri, col] of faces) {
        for (const v of tri) {
          positions.push(...v);
          colors.push(col.r, col.g, col.b);
        }
      }
    }
    spin.add(
      mesh(
        positions,
        colors,
        mat({ mode: "prelit", intensity: 1.2, side: THREE.DoubleSide })
      )
    );
  }
  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 0),
    glow("#ffd890", 0.1)
  );
  halo.position.y = crystalY;
  halo.renderOrder = 3;
  root.add(halo);
  const aura = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.25, 1),
    glow("#ff9a60", 0.03)
  );
  aura.position.y = crystalY;
  aura.renderOrder = 3;
  root.add(aura);
  // a pool of warm light on the water of both bowls
  for (const [y, radius, intensity] of [
    [2.52, 0.86, 0.16],
    [1.38, 2.0, 0.08],
  ]) {
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 16).rotateX(-Math.PI / 2),
      glow("#ffcf80", intensity)
    );
    pool.position.y = y;
    pool.renderOrder = 3;
    root.add(pool);
  }
  // the souls: one mote for each skull, in its colour (solid, so it holds its colour against the bright dawn sky), on tilted orbits
  const souls = level.gemSpots.map((_, i) => {
    const mote = new THREE.Mesh(
      gemGeo,
      mat({
        color: gemCols[i % gemCols.length],
        mode: "unlit",
        intensity: 1.05,
      })
    );
    mote.renderOrder = 4;
    root.add(mote);
    return {
      m: mote,
      r: 1.15 + (i % 3) * 0.2,
      sp: 0.55 + (i % 4) * 0.07,
      ph: ringAngle(i, level.gemSpots.length),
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
  function cluster(
    x: number,
    y: number,
    z: number,
    heads: FlowerHead[],
    leafCol: string[] | null,
    pad: number | undefined
  ) {
    const positions: number[] = [],
      colors: number[] = [],
      push = (tri: number[][], col: THREE.Color) => {
        for (const v of tri) {
          positions.push(v[0], v[1], v[2]);
          colors.push(col.r, col.g, col.b);
        }
      };
    // a lily pad: a flat fan with a notch cut out of it
    const lilyPad = (radius: number) => {
      const n = 9,
        cx = 0,
        cz = 0,
        startAngle = Math.random() * 6.3;
      for (let i = 0; i < n; i += 1) {
        const a0 = ringAngle(i, n + 1, 0, startAngle),
          a1 = ringAngle(i, n + 1, 1, startAngle);
        push(
          [
            [cx, 0, cz],
            [cx + Math.cos(a1) * radius, 0, cz + Math.sin(a1) * radius],
            [cx + Math.cos(a0) * radius, 0, cz + Math.sin(a0) * radius],
          ],
          i % 2 ? toColor("#3a9a48") : toColor("#4ab858")
        );
      }
    };
    // leaves
    const leafPair = (
      head: { a: number; x: number; z: number },
      size: number,
      cols: string[]
    ) => {
      for (let k = 0; k < 2; k += 1) {
        const angle = head.a + k * Math.PI + 0.5,
          leafLen = size * 1.5;
        push(
          [
            [head.x, 0.01, head.z],
            [
              head.x + Math.cos(angle + 0.35) * leafLen * 0.5,
              0.04,
              head.z + Math.sin(angle + 0.35) * leafLen * 0.5,
            ],
            [
              head.x + Math.cos(angle) * leafLen,
              0.02,
              head.z + Math.sin(angle) * leafLen,
            ],
          ],
          toColor(cols[k % 2])
        );
        push(
          [
            [head.x, 0.01, head.z],
            [
              head.x + Math.cos(angle) * leafLen,
              0.02,
              head.z + Math.sin(angle) * leafLen,
            ],
            [
              head.x + Math.cos(angle - 0.35) * leafLen * 0.5,
              0.04,
              head.z + Math.sin(angle - 0.35) * leafLen * 0.5,
            ],
          ],
          toColor(cols[(k + 1) % 2])
        );
      }
    };
    // petals: a diamond from the eye out, tipped up
    const petals = (
      head: { a: number; x: number; z: number },
      n: number,
      size: number,
      col: THREE.Color,
      inner: THREE.Color,
      lift: number,
      baseY: number
    ) => {
      for (let i = 0; i < n; i += 1) {
        const angle = ringAngle(i, n, 0, head.a),
          halfWidth = (Math.PI / n) * 0.9,
          eye = [head.x, baseY, head.z];
        const side = (angleOff: number, frac: number) => [
          head.x + Math.cos(angle + angleOff) * size * frac,
          baseY + size * frac * lift * 0.6,
          head.z + Math.sin(angle + angleOff) * size * frac,
        ];
        const tip = [
          head.x + Math.cos(angle) * size,
          baseY + size * lift,
          head.z + Math.sin(angle) * size,
        ];
        const sideA = side(-halfWidth, 0.55),
          sideB = side(halfWidth, 0.55);
        push([eye, sideB, sideA], inner);
        push([sideA, sideB, tip], col);
      }
    };
    if (pad) {
      lilyPad(pad);
    }
    for (const head of heads) {
      const petalCount = head.n ?? 5,
        size = head.s,
        col = toColor(head.col),
        inner = col.clone().lerp(toColor("#ffffff"), 0.35),
        lift = head.lift ?? 0.45,
        baseY = head.y ?? 0.06;
      if (leafCol) {
        leafPair(head, size, leafCol);
      }
      petals(head, petalCount, size, col, inner, lift, baseY);
      const eyeSize = size * 0.28; // the eye
      push(
        [
          [head.x - eyeSize, baseY + 0.01, head.z],
          [head.x, baseY + eyeSize * 1.2, head.z],
          [head.x + eyeSize, baseY + 0.01, head.z],
        ],
        toColor("#ffe060")
      );
      push(
        [
          [head.x, baseY + 0.01, head.z - eyeSize],
          [head.x, baseY + eyeSize * 1.2, head.z],
          [head.x, baseY + 0.01, head.z + eyeSize],
        ],
        toColor("#f0b030")
      );
    }
    const clusterMesh = mesh(
      positions,
      colors,
      mat({ mode: "prelit", intensity: 1.05, side: THREE.DoubleSide })
    );
    clusterMesh.position.set(x, y, z);
    clusterMesh.scale.setScalar(0.001);
    root.add(clusterMesh);
    flowers.push({ m: clusterMesh, d: flowers.length * 0.07 });
  }
  // round the rim, in little clumps of two or three
  for (let k = 0; k < 10; k += 1) {
    const angle = ringAngle(k, 10, 0, 0.2),
      radius = 2.27,
      x = Math.cos(angle) * radius,
      z = Math.sin(angle) * radius,
      heads: FlowerHead[] = [];
    const clumpSize = 2 + (k % 2);
    for (let j = 0; j < clumpSize; j += 1) {
      const angleOff = (j - (clumpSize - 1) / 2) * 0.09,
        headRadius = radius + (j % 2 ? 0.08 : -0.06);
      heads.push({
        x: Math.cos(angle + angleOff) * headRadius - x,
        z: Math.sin(angle + angleOff) * headRadius - z,
        a: k + j * 1.7,
        s: 0.13 + ((k + j) % 3) * 0.025,
        col: HUES[(k * 2 + j) % HUES.length],
      });
    }
    cluster(x, rimY, z, heads, ["#4aa848", "#2e7a36"], undefined);
  }
  // water lilies on the basin, and a few small blossoms afloat in the top bowl
  for (let k = 0; k < 6; k += 1) {
    const angle = ringAngle(k, 6, 0, 0.6),
      radius = 1.25 + (k % 2) * 0.4;
    cluster(
      Math.cos(angle) * radius,
      1.37,
      Math.sin(angle) * radius,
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
    const angle = ringAngle(k, 3, 0, 0.3);
    cluster(
      Math.cos(angle) * 0.6,
      2.51,
      Math.sin(angle) * 0.6,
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
  const clock = { t: -1 };

  return {
    update(dt: number, time: number) {
      if (clock.t < 0) {
        // waiting: the bells must have rung, and you must be back in the square
        if (
          !deps.finaleEnded() ||
          state.mode !== "play" ||
          Math.hypot(player.pos.x - fountainX, player.pos.z - fountainZ) > 30
        ) {
          return;
        }
        clock.t = 0;
        root.visible = true;
        sfx.spell();
        deps.fx(
          new THREE.Vector3(fountainX, crystalY, fountainZ),
          "#ffe8a8",
          18,
          {
            speed: 2.2,
            up: 2,
            size: 0.12,
            life: 1.1,
            grav: -1,
          }
        );
      }
      clock.t += dt;
      const age = clock.t;
      const grow = easeClamped(age / 1.6),
        bob = Math.sin(time * 1.3) * 0.12;
      spin.scale.setScalar(Math.max(0.001, grow));
      spin.position.y = crystalY + bob;
      spin.rotation.y = time * 0.6;
      halo.position.y = crystalY + bob;
      aura.position.y = crystalY + bob;
      halo.scale.setScalar(
        Math.max(0.001, grow * (1 + 0.12 * Math.sin(time * 2.4)))
      );
      aura.scale.setScalar(
        Math.max(0.001, grow * (1 + 0.06 * Math.sin(time * 1.1)))
      );
      for (const soul of souls) {
        const angle = soul.ph + time * soul.sp,
          radius = soul.r * (0.3 + 0.7 * grow),
          appear = easeClamped((age - 0.4) / 1.6);
        soul.m.position.set(
          Math.cos(angle) * radius,
          crystalY +
            bob +
            Math.sin(angle) * radius * soul.tilt +
            Math.sin(time * 1.7 + soul.ph) * 0.1,
          Math.sin(angle) * radius
        );
        soul.m.scale.setScalar(Math.max(0.001, 0.3 * appear));
        soul.m.rotation.y = time * 2 + soul.ph;
      }
      for (const flower of flowers) {
        const unfurl = easeClamped((age - 0.8 - flower.d) / 0.7);
        flower.m.scale.setScalar(
          Math.max(
            0.001,
            unfurl * (1 + 0.25 * Math.sin(Math.min(1, unfurl) * Math.PI))
          )
        );
      }
    },
    get open() {
      return clock.t >= 0;
    },
  };
}
