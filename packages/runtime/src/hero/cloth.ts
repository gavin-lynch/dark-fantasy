// The hero's cloth: the scarf tails and plume (verlet ribbons drawn as
// strips) and the cloak (a verlet grid pinned across the shoulders), on the
// sim's shared verlet, sliding round the body's spheres. The shape names
// the cloth and where it hangs; the motion is here.

import { pageUV } from "@df/render/texture/page.ts";
import type { Mat } from "@df/render/material/material.ts";
import { integrate, relax } from "@df/sim/verlet.ts";
import * as THREE from "three";
import type { Hero, HeroBones, Tuple3 } from "./rig.ts";

export interface RibbonCloth {
  bone: keyof HeroBones;
  anchor: THREE.Vector3;
  pts: THREE.Vector3[];
  prev: THREE.Vector3[];
  seg: number;
  w: number;
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  init: boolean;
  grav: number;
  wind: number;
  dir: THREE.Vector3 | null;
  stiff: number;
}
export interface GridCloth {
  cols: number;
  rows: number;
  width: number;
  seg: number;
  pts: THREE.Vector3[];
  prev: THREE.Vector3[];
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  init: boolean;
}

// cloth helpers: a ribbon (a rope drawn as a strip) and a grid (the cloak)
export interface RibbonOptions {
  bone: keyof HeroBones;
  anchor: Tuple3;
  n: number;
  seg: number;
  w: number;
  reg: number[];
  ts: number;
  dir?: Tuple3 | null;
  stiff?: number;
  grav?: number;
  wind?: number;
}
// a cloth's mesh: its positions and normals are rewritten every frame, and it hangs off a moving hero, so it
// is never culled
function clothMesh(
  scene: THREE.Object3D,
  material: Mat,
  positions: Float32Array,
  normals: Float32Array,
  UVs: Float32Array
) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(UVs, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { geo, mesh };
}
export function makeRibbon(
  scene: THREE.Object3D,
  material: Mat,
  {
    bone,
    anchor,
    n: count,
    seg,
    w: width,
    reg,
    ts: texSize,
    grav = 1,
    wind = 0.5,
    dir = null,
    stiff = 0,
  }: RibbonOptions
): RibbonCloth {
  const pts = Array.from({ length: count }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const positions = new Float32Array((count - 1) * 6 * 3),
    normals = new Float32Array(positions.length),
    UVs = new Float32Array((count - 1) * 6 * 2);
  for (let i = 0; i < count - 1; i += 1) {
    const v0 = 1 - (reg[1] + (i / (count - 1)) * reg[3]) / texSize,
      v1 = 1 - (reg[1] + ((i + 1) / (count - 1)) * reg[3] - 0.5) / texSize,
      u0 = (reg[0] + 2) / texSize,
      u1 = (reg[0] + reg[2] - 2) / texSize;
    UVs.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], i * 12);
  }
  const { geo, mesh } = clothMesh(scene, material, positions, normals, UVs);
  return {
    bone,
    anchor: new THREE.Vector3(...anchor),
    pts,
    prev,
    seg,
    w: width,
    geo,
    mesh,
    init: false,
    grav,
    wind,
    dir: dir && new THREE.Vector3(...dir).normalize(),
    stiff,
  };
}
export interface GridOptions {
  cols: number;
  rows: number;
  width: number;
  seg: number;
  reg: number[];
  ts: number;
}
export function makeCloth(
  scene: THREE.Object3D,
  material: Mat,
  { cols, rows, width, seg, reg, ts: texSize }: GridOptions
): GridCloth {
  const count = cols * rows,
    pts = Array.from({ length: count }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const quads = (cols - 1) * (rows - 1),
    positions = new Float32Array(quads * 6 * 3),
    normals = new Float32Array(positions.length),
    UVs = new Float32Array(quads * 6 * 2);
  const pageAt = pageUV(texSize);
  let quad = 0;
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      const uvAt = (gridCol: number, gridRow: number) =>
        pageAt(reg, gridCol / (cols - 1), gridRow / (rows - 1));
      UVs.set(
        [
          ...uvAt(col, row),
          ...uvAt(col + 1, row),
          ...uvAt(col + 1, row + 1),
          ...uvAt(col, row),
          ...uvAt(col + 1, row + 1),
          ...uvAt(col, row + 1),
        ],
        quad * 12
      );
      quad += 1;
    }
  }
  const { geo, mesh } = clothMesh(scene, material, positions, normals, UVs);
  return { cols, rows, width, seg, pts, prev, geo, mesh, init: false };
}

// ---------- cloth: the scarf tails, the plume and the cloak ----------
const _tmpA = new THREE.Vector3(),
  _tmpB = new THREE.Vector3(),
  _side = new THREE.Vector3(),
  _delta = new THREE.Vector3(),
  _normal = new THREE.Vector3();
type Sphere = [THREE.Vector3, number];
interface ClothEnv {
  dt: number;
  windV: THREE.Vector3;
  keep: number;
  inWater: boolean;
  front: Sphere[];
  collide: (point: THREE.Vector3, list?: Sphere[]) => void;
}
export function updateScarf(
  hero: Hero,
  dt: number,
  time: number,
  groundY: number,
  inWater = false
) {
  hero.root.updateMatrixWorld(true);
  const bodies: Sphere[] = [
    [hero.torso.localToWorld(new THREE.Vector3(0, 0.2, -0.01)), 0.2],
    [hero.hips.localToWorld(new THREE.Vector3(0, -0.03, 0)), 0.19],
    [hero.head.localToWorld(new THREE.Vector3(0, 0.17, 0)), 0.175],
    [hero.thL.localToWorld(new THREE.Vector3(0, -0.2, 0)), 0.11],
    [hero.thR.localToWorld(new THREE.Vector3(0, -0.2, 0)), 0.11],
    [hero.knL.localToWorld(new THREE.Vector3(0, -0.12, 0)), 0.085],
    [hero.knR.localToWorld(new THREE.Vector3(0, -0.12, 0)), 0.085],
  ];
  const windV = new THREE.Vector3(
    Math.sin(time * 1.7) * 0.6 + 0.8,
    0,
    Math.cos(time * 1.1) * 0.5 - 0.4
  );
  const keep = inWater ? 0.85 : 0.97;
  // the scarf tails also lie over the breastplate, which sits proud of the torso sphere
  const front: Sphere[] = [
    ...bodies,
    [hero.torso.localToWorld(new THREE.Vector3(0, 0.22, 0.04)), 0.17],
  ];
  const collide = (point: THREE.Vector3, list: Sphere[] = bodies) => {
    for (const [center, radius] of list) {
      _delta.subVectors(point, center);
      const dist = _delta.length();
      if (dist < radius) {
        point.addScaledVector(_delta, (radius - dist) / (dist || 1));
      }
    }
    if (point.y < groundY + 0.02) {
      point.y = groundY + 0.02;
    }
  };
  const env: ClothEnv = { dt, windV, keep, inWater, front, collide };
  for (const tail of hero.tails) {
    updateTail(hero, tail, env);
  }
  updateCloak(hero, env);
}
function updateTail(hero: Hero, tail: RibbonCloth, env: ClothEnv) {
  const bone = hero[tail.bone],
    anchor = bone.localToWorld(_tmpA.copy(tail.anchor));
  if (!tail.init) {
    tail.pts.forEach((point, i) => {
      point
        .copy(anchor)
        .add(
          new THREE.Vector3(
            0,
            -i * tail.seg,
            (tail.bone === "hair" ? -0.03 : 0.02) * i
          )
        );
      tail.prev[i].copy(point);
    });
    tail.init = true;
  }
  tailVerlet(tail, env);
  tail.pts[0].copy(anchor);
  tail.prev[0].copy(anchor);
  const dirW =
    tail.dir && _normal.copy(tail.dir).transformDirection(bone.matrixWorld);
  for (let pass = 0; pass < 4; pass += 1) {
    // stiff hanks (the plume) keep their curve: each point is pulled toward where the segment before it points
    if (tail.stiff) {
      if (!dirW) {
        throw new Error(`stiff ribbon on ${tail.bone} has no dir`);
      }
      stiffPull(tail, dirW);
    }
    tailLinks(tail);
    for (let i = 1; i < tail.pts.length; i += 1) {
      env.collide(tail.pts[i], env.front);
    }
  }
  tailMesh(hero, tail);
}
function tailVerlet(
  tail: Pick<RibbonCloth, "pts" | "prev" | "grav" | "wind">,
  env: ClothEnv
) {
  const { dt, windV, keep, inWater } = env;
  for (let i = 1; i < tail.pts.length; i += 1) {
    integrate(
      tail.pts[i],
      tail.prev[i],
      keep,
      _tmpB
        .set(0, (inWater ? -1.5 : -9.8) * tail.grav, 0)
        .addScaledVector(windV, inWater ? 0 : tail.wind),
      dt
    );
  }
}
function stiffPull(
  tail: Pick<RibbonCloth, "pts" | "seg" | "stiff">,
  dirW: THREE.Vector3Like
) {
  for (let i = 1; i < tail.pts.length; i += 1) {
    const a = tail.pts[i - 1],
      want =
        i === 1
          ? _tmpB.copy(dirW)
          : _tmpB.subVectors(a, tail.pts[i - 2]).normalize();
    _delta.copy(a).addScaledVector(want, tail.seg).sub(tail.pts[i]);
    tail.pts[i].addScaledVector(
      _delta,
      tail.stiff * (1 - (0.5 * i) / tail.pts.length)
    );
  }
}
// the root point is the anchor: the first link moves only the point below it
function tailLinks(tail: Pick<RibbonCloth, "pts" | "seg">) {
  for (let i = 1; i < tail.pts.length; i += 1) {
    relax(tail.pts[i - 1], tail.pts[i], tail.seg, i === 1 ? 0 : 0.5);
  }
}
// the ribbon's quads, facing the way the knight faces
function tailMesh(
  hero: Pick<Hero, "torso">,
  tail: Pick<RibbonCloth, "geo" | "pts" | "w">
) {
  const positions = tail.geo.attributes.position.array,
    normals = tail.geo.attributes.normal.array;
  const fwd = hero.torso.getWorldDirection(new THREE.Vector3());
  for (let i = 0; i < tail.pts.length - 1; i += 1) {
    const a = tail.pts[i],
      b = tail.pts[i + 1];
    _delta.subVectors(b, a).normalize();
    _side.crossVectors(_delta, fwd);
    if (_side.lengthSq() < 1e-6) {
      _side.set(1, 0, 0);
    }
    _side.normalize().multiplyScalar(tail.w * 0.5 * (1 - i * 0.05));
    _normal.crossVectors(_side, _delta).normalize();
    const taper = (1 - (i + 1) * 0.05) / (1 - i * 0.05);
    positions.set(
      [
        a.x - _side.x,
        a.y - _side.y,
        a.z - _side.z,
        a.x + _side.x,
        a.y + _side.y,
        a.z + _side.z,
        b.x + _side.x * taper,
        b.y + _side.y * taper,
        b.z + _side.z * taper,
        a.x - _side.x,
        a.y - _side.y,
        a.z - _side.z,
        b.x + _side.x * taper,
        b.y + _side.y * taper,
        b.z + _side.z * taper,
        b.x - _side.x * taper,
        b.y - _side.y * taper,
        b.z - _side.z * taper,
      ],
      i * 18
    );
    for (let k = 0; k < 6; k += 1) {
      normals.set([_normal.x, _normal.y, _normal.z], i * 18 + k * 3);
    }
  }
  tail.geo.attributes.position.needsUpdate = true;
  tail.geo.attributes.normal.needsUpdate = true;
}
// the cloak: pinned across the back of the shoulders, under the pauldrons, falling to the backs of the knees
function cloakPin(
  hero: Pick<Hero, "torso">,
  cloak: Pick<GridCloth, "cols" | "width">,
  col: number
) {
  const u = (2 * col) / (cloak.cols - 1) - 1,
    x = (u * cloak.width) / 2,
    z = -0.135 - 0.04 * (1 - u * u);
  return hero.torso.localToWorld(_tmpA.set(x, 0.37, z)).clone();
}
function updateCloak(hero: Pick<Hero, "cloak" | "torso">, env: ClothEnv) {
  const { collide } = env;
  const { cloak } = hero,
    { cols, rows } = cloak,
    idx = (row: number, col: number) => row * cols + col;
  if (!cloak.init) {
    cloakInit(hero, cloak);
  }
  cloakVerlet(cloak, env);
  for (let pass = 0; pass < 6; pass += 1) {
    for (let col = 0; col < cols; col += 1) {
      const pin = cloakPin(hero, cloak, col);
      cloak.pts[idx(0, col)].copy(pin);
      cloak.prev[idx(0, col)].copy(pin);
    }
    clothRelax(cloak);
    for (let row = 1; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        collide(cloak.pts[idx(row, col)]);
      }
    }
  }
  cloakMesh(cloak);
}
function cloakInit(hero: Pick<Hero, "torso">, cloak: GridCloth) {
  const { cols, rows, seg } = cloak;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const point = cloakPin(hero, cloak, col).add(
        new THREE.Vector3(0, -row * seg, -0.015 * row)
      );
      cloak.pts[row * cols + col].copy(point);
      cloak.prev[row * cols + col].copy(point);
    }
  }
  cloak.init = true;
}
function cloakVerlet(
  cloak: Pick<GridCloth, "pts" | "prev" | "cols" | "rows">,
  env: ClothEnv
) {
  const { dt, windV, keep, inWater } = env;
  const { cols, rows } = cloak;
  for (let row = 1; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      integrate(
        cloak.pts[row * cols + col],
        cloak.prev[row * cols + col],
        keep,
        _tmpB
          .set(0, inWater ? -1.5 : -9.8, 0)
          .addScaledVector(windV, inWater ? 0 : 0.3),
        dt
      );
    }
  }
}
// one pass over every link in the grid: down, across, and the two diagonals
function clothRelax(
  cloak: Pick<GridCloth, "width" | "pts" | "cols" | "rows" | "seg">
) {
  const { cols, rows, seg } = cloak;
  const idx = (row: number, col: number) => row * cols + col;
  const hseg = cloak.width / (cols - 1),
    diag = Math.hypot(hseg, seg);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const pinW = row === 0 ? 0 : 0.5;
      if (row + 1 < rows) {
        relax(
          cloak.pts[idx(row, col)],
          cloak.pts[idx(row + 1, col)],
          seg,
          pinW
        );
      }
      if (col + 1 < cols && row > 0) {
        relax(
          cloak.pts[idx(row, col)],
          cloak.pts[idx(row, col + 1)],
          hseg,
          0.5
        );
      }
      if (row + 1 < rows && col + 1 < cols) {
        relax(
          cloak.pts[idx(row, col)],
          cloak.pts[idx(row + 1, col + 1)],
          diag,
          pinW
        );
        relax(
          cloak.pts[idx(row, col + 1)],
          cloak.pts[idx(row + 1, col)],
          diag,
          pinW
        );
      }
    }
  }
}
function cloakMesh(cloak: Pick<GridCloth, "geo" | "pts" | "cols" | "rows">) {
  const { cols, rows } = cloak;
  const idx = (row: number, col: number) => row * cols + col;
  const positions = cloak.geo.attributes.position.array,
    normals = cloak.geo.attributes.normal.array,
    vertNormals = cloak.pts.map(() => new THREE.Vector3());
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const left = cloak.pts[idx(row, Math.max(0, col - 1))],
        right = cloak.pts[idx(row, Math.min(cols - 1, col + 1))],
        above = cloak.pts[idx(Math.max(0, row - 1), col)],
        below = cloak.pts[idx(Math.min(rows - 1, row + 1), col)];
      vertNormals[idx(row, col)]
        .crossVectors(
          _tmpA.subVectors(right, left),
          _tmpB.subVectors(below, above)
        )
        .normalize()
        .negate();
    }
  }
  let vert = 0;
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      for (const [cornerRow, cornerCol] of [
        [row, col],
        [row, col + 1],
        [row + 1, col + 1],
        [row, col],
        [row + 1, col + 1],
        [row + 1, col],
      ]) {
        const point = cloak.pts[idx(cornerRow, cornerCol)],
          normal = vertNormals[idx(cornerRow, cornerCol)];
        positions[vert * 3] = point.x;
        positions[vert * 3 + 1] = point.y;
        positions[vert * 3 + 2] = point.z;
        normals[vert * 3] = normal.x;
        normals[vert * 3 + 1] = normal.y;
        normals[vert * 3 + 2] = normal.z;
        vert += 1;
      }
    }
  }
  cloak.geo.attributes.position.needsUpdate = true;
  cloak.geo.attributes.normal.needsUpdate = true;
}
