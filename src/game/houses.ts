// Houses you can go into: cottages and shops built as "rooms" the camera can fade out, with real
// interiors — a hearth, furniture, stairs to a loft. The wall builder lays each face as a grid of
// cells (wallTile/wallRows), windows and doors are their own cells (wallFace -> houseWallColumn ->
// doorArch/doorOpening), the roof is gabled over the room (houseRoof), and furnishBakery /
// furnishCottage dress the inside. enterable() is the shared front door.
import * as THREE from "three";
import { GLOW, chimney, gable, timbers } from "./structures.ts";
import { add, dot, len, lerp3, mul, norm, sub } from "@df/engine/v3.ts";

// ---------- houses you can go into ----------
// Thick walls (timber framing outside; panelling and warm plaster inside), a real doorway with jambs, a floor,
// a beamed ceiling and the roof. Each wall and the roof is its own fade group, so the camera can see in when
// they're in the way. The room is registered with its lights and windows for the bake and the camera.
// a wall slab between two distances along the face (for the colliders)
function houseSlab(C, f, a0, a1, ya, yb) {
  const { W, T, hi, x0, z0, x1, z1 } = C;
  let bx: number[] | undefined;
  if (f === "s") {
    bx = [x0 + a0, z1 - T, x0 + a1, z1];
  }
  if (f === "n") {
    bx = [x1 - a1, z0, x1 - a0, z0 + T];
  }
  if (f === "e") {
    bx = [x1 - T, z1 - a1, x1, z1 - a0];
  }
  if (f === "w") {
    bx = [x0, z0 + a0, x0 + T, z0 + a1];
  }
  W.box(bx[0], ya, bx[1], bx[2], yb, bx[3], { house: hi });
}
// which tile (and uv mode) a row of a wall cell gets
export function wallTile(side, ri, op) {
  let tile: string;
  if (side === "out") {
    tile = "plaster";
  } else if (ri === 0) {
    tile = "wainscot";
  } else {
    tile = "plasterIn";
  }
  let uv = "world",
    hint: { mode?: number; k?: number } | undefined;
  if (op?.k === "window" && ri === 1) {
    tile = side === "out" ? "window" : "windowIn";
    uv = "cell";
    if (side === "out") {
      hint = GLOW;
    }
  }
  return { tile, uv, hint };
}
// the rows of one side of one wall cell
export function wallRows(C, F, op, side, O, want, s0, s1) {
  const { B, y0, rows } = C;
  let y = y0;
  for (let ri = 0; ri < rows.length; ri += 1) {
    const h = rows[ri];
    if (op?.k === "door" && ri < 2) {
      y += h;
      continue;
    }
    const { tile, uv, hint } = wallTile(side, ri, op);
    const A = add(O, mul(F.u, s0)),
      Bq = add(O, mul(F.u, s1));
    A[1] = y;
    Bq[1] = y;
    const pa =
      tile === "wainscot"
        ? { uv: "param", uRep: (s1 - s0) / 1.0, vRep: 1, nv: 1 }
        : {
            uv,
            uDir: F.u,
            vDir: [0, 1, 0],
            scale: 2,
            nv: uv === "cell" ? 1 : Math.ceil(h / 1.3),
          };
    B.patch(A, Bq, add(Bq, [0, h, 0]), add(A, [0, h, 0]), {
      tile,
      nu: 1,
      want,
      hint,
      ...pa,
    });
    y += h;
  }
}
// both faces (outside, inside) of one column of a wall
export function houseWallColumn(C, F, op, ci, cw, oIn, inn) {
  const { T } = C;
  for (const side of ["out", "in"]) {
    const O = side === "out" ? F.o : oIn,
      want = side === "out" ? F.out : inn;
    let s0 = ci * cw,
      s1 = (ci + 1) * cw;
    if (side === "in") {
      s0 = Math.max(0, s0 - T);
      s1 = Math.min(F.L - 2 * T, s1 - T);
      if (s1 <= s0) {
        continue;
      }
    }
    wallRows(C, F, op, side, O, want, s0, s1);
  }
}
// a round arch: the top corners of the opening filled in, both faces, and a timber soffit under it
export function doorArch(C, F, P0, P1, I0, inn) {
  const { B, y0, doorH } = C;
  const up = (q, h) => [q[0], q[1] + h, q[2]];
  const ys = y0 + 1.5,
    yt = y0 + doorH,
    wd = len(sub(P1, P0)),
    uu = norm(sub(P1, P0));
  const arc = (Pa, th) => {
    const q = add(Pa, mul(uu, wd / 2 - (wd / 2) * Math.cos(th)));
    q[1] = ys + (yt - ys) * Math.sin(th);
    return q;
  };
  for (const [Pa, nrm, tl] of [
    [P0, F.out, "plaster"],
    [I0, inn, "plasterIn"],
  ]) {
    const Pb = add(Pa, mul(uu, wd)),
      TL = up(Pa, doorH),
      TR = up(Pb, doorH),
      uvq = (q) => [dot(q, uu) / 2, q[1] / 2];
    for (let i = 0; i < 8; i += 1) {
      const a0 = (i / 8) * Math.PI,
        a1 = ((i + 1) / 8) * Math.PI,
        corner = i < 4 ? TL : TR,
        qa = arc(Pa, a0),
        qb = arc(Pa, a1);
      B.tri(corner, qa, qb, uvq(corner), uvq(qa), uvq(qb), tl, {
        want: nrm,
      });
    }
  }
  for (let i = 0; i < 8; i += 1) {
    const a0 = (i / 8) * Math.PI,
      a1 = ((i + 1) / 8) * Math.PI,
      qa = arc(P0, a0),
      qb = arc(P0, a1),
      ia = arc(I0, a0),
      ib = arc(I0, a1);
    const mid = lerp3(qa, qb, 0.5),
      cen = add(lerp3(P0, P1, 0.5), [0, ys - P0[1], 0]);
    B.patch(qa, qb, ib, ia, {
      tile: "wood",
      nu: 1,
      nv: 1,
      uRep: 0.3,
      vRep: 0.1,
      want: norm(sub(cen, mid)),
    });
  }
}
// a stone step outside a doorway
export function houseDoorStep(C, F, f, P0, P1) {
  const { B, W, base, y0, ids } = C;
  const st = add(lerp3(P0, P1, 0.5), mul(F.out, 0.43)),
    a = [
      Math.abs(F.u[0]) * 0.8 + Math.abs(F.out[0]) * 0.31,
      0,
      Math.abs(F.u[2]) * 0.8 + Math.abs(F.out[2]) * 0.31,
    ];
  B.fadeId = 0;
  B.box(
    st[0] - a[0],
    base - 0.6,
    st[2] - a[2],
    st[0] + a[0],
    y0,
    st[2] + a[2],
    { tile: "stone", skip: ["bottom"] }
  ); // flush with the floor: no lip at the threshold
  W.box(st[0] - a[0], base - 0.6, st[2] - a[2], st[0] + a[0], y0, st[2] + a[2]);
  B.fadeId = ids[f];
}
// the doorway in one column of a wall: jambs, lintel, arch, the door record, the step; returns its span
export function doorOpening(C, f, F, ci, cw, inn) {
  const { B, T, y0, doorH, ids, doors } = C;
  const s0 = ci * cw,
    s1 = (ci + 1) * cw,
    P0 = add(F.o, mul(F.u, s0)),
    P1 = add(F.o, mul(F.u, s1));
  const I0 = add(P0, mul(inn, T)),
    I1 = add(P1, mul(inn, T)),
    up = (q, h) => [q[0], q[1] + h, q[2]];
  B.patch(P0, I0, up(I0, doorH), up(P0, doorH), {
    tile: "wood",
    want: F.u,
    nu: 1,
    nv: 2,
    uRep: 0.2,
    vRep: 1,
  });
  B.patch(P1, I1, up(I1, doorH), up(P1, doorH), {
    tile: "wood",
    want: mul(F.u, -1),
    nu: 1,
    nv: 2,
    uRep: 0.2,
    vRep: 1,
  });
  B.patch(up(P0, doorH), up(P1, doorH), up(I1, doorH), up(I0, doorH), {
    tile: "wood",
    want: [0, -1, 0],
    nu: 1,
    nv: 1,
    uRep: 0.6,
    vRep: 0.1,
  });
  doorArch(C, F, P0, P1, I0, inn);
  doors.push({
    center: lerp3(lerp3(P0, P1, 0.5), lerp3(I0, I1, 0.5), 0.5),
    w: cw,
    h: doorH,
    u: F.u,
    out: F.out,
    y0,
    fade: ids[f],
  });
  houseDoorStep(C, F, f, P0, P1);
  return [s0, s1];
}
// one wall of a house: cells inside and out, windows, a doorway, and the collider slabs
export function wallFace(C, f, F, open) {
  const { B, T, base, y0, y1, doorH, ids, windows } = C;
  B.fadeId = ids[f];
  const cols = Math.max(1, Math.round(F.L / 1.25)),
    cw = F.L / cols;
  const ops = (open[f] || []).map((q) => ({
    ...q,
    col: Math.min(cols - 1, Math.floor(q.at * cols)),
  }));
  const inn = mul(F.out, -1),
    oIn = add(add(F.o, mul(F.u, T)), mul(inn, T));
  let door: number[] | null = null;
  for (let ci = 0; ci < cols; ci += 1) {
    const op = ops.find((q) => q.col === ci);
    houseWallColumn(C, F, op, ci, cw, oIn, inn);
    if (op?.k === "window") {
      const c = add(oIn, mul(F.u, (ci + 0.5) * cw - T));
      c[1] = y0 + C.rows[0] + C.rows[1] / 2;
      windows.push({ p: c, n: inn });
    }
    if (op?.k === "door") {
      door = doorOpening(C, f, F, ci, cw, inn);
    }
  }
  if (door) {
    houseSlab(C, f, 0, door[0], base, y1);
    houseSlab(C, f, door[1], F.L, base, y1);
    houseSlab(C, f, door[0], door[1], y0 + doorH, y1);
  } else {
    houseSlab(C, f, 0, F.L, base, y1);
  }
}
// the house's corner posts and jetty beam, its beamed ceiling, the roof and a chimney
export function houseRoof(C, o, rise, ch) {
  const { B, W, T, y0, y1, ids, hi, x0, z0, x1, z1 } = C;
  B.fadeId = ids.s;
  timbers(B, x0, z1 - 0.01, x1, z1, y0, y1);
  B.fadeId = ids.roof;
  B.patch(
    [x0 + T, y1, z1 - T],
    [x1 - T, y1, z1 - T],
    [x1 - T, y1, z0 + T],
    [x0 + T, y1, z0 + T],
    {
      tile: "planks",
      uv: "world",
      uDir: [1, 0, 0],
      vDir: [0, 0, -1],
      scale: 2,
      want: [0, -1, 0],
      hint: { k: 0.85 },
    }
  );
  const nb = Math.max(2, Math.round((x1 - x0) / 2.2));
  for (let i = 1; i < nb; i += 1) {
    const x = x0 + ((x1 - x0) * i) / nb;
    B.box(x - 0.09, y1 - 0.2, z0 + T, x + 0.09, y1, z1 - T, {
      tile: "wood",
      skip: ["top"],
    });
  }
  W.box(x0, y1, z0, x1, y1 + 0.3, z1, { house: hi });
  gable(B, W, x0, z0, x1, z1, y1, rise, "x", 0.45, "plaster", o.roof ?? "roof");
  if (ch) {
    chimney(B, W, ch, y1, rise);
  }
}
export function enterable(B, W, o) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 1.7,
    open = {},
    hi,
    chimney: ch,
  } = o;
  const T = 0.2,
    base = 1.0,
    y0 = base + 0.32,
    y1 = y0 + wallH,
    ids = {
      s: hi * 5 + 1,
      n: hi * 5 + 2,
      e: hi * 5 + 3,
      w: hi * 5 + 4,
      roof: hi * 5 + 5,
    };
  B.fadeId = 0;
  B.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y0, z1 + 0.12, {
    tiles: { top: "planks", side: "stone" },
    skip: ["bottom"],
  });
  W.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y0, z1 + 0.12, {
    house: hi,
  });
  const rows = [0.8, 1.25, wallH - 2.05],
    doorH = rows[0] + rows[1];
  const faces = {
    s: { o: [x0, y0, z1], u: [1, 0, 0], L: x1 - x0, out: [0, 0, 1] },
    n: { o: [x1, y0, z0], u: [-1, 0, 0], L: x1 - x0, out: [0, 0, -1] },
    e: { o: [x1, y0, z1], u: [0, 0, -1], L: z1 - z0, out: [1, 0, 0] },
    w: { o: [x0, y0, z0], u: [0, 0, 1], L: z1 - z0, out: [-1, 0, 0] },
  };
  const C = {
    B,
    W,
    T,
    base,
    y0,
    y1,
    rows,
    doorH,
    ids,
    hi,
    x0,
    z0,
    x1,
    z1,
    windows: [] as unknown[],
    doors: [] as unknown[],
  };
  for (const [f, F] of Object.entries(faces)) {
    wallFace(C, f, F, open);
  }
  houseRoof(C, o, rise, ch);
  B.fadeId = 0;
  const room = {
    hi,
    name: o.name,
    x0: x0 + T,
    z0: z0 + T,
    x1: x1 - T,
    z1: z1 - T,
    y0,
    y1,
    yaw: o.yaw ?? 0.45,
    ids,
    windows: C.windows,
    doors: C.doors,
    lights: [],
    amb: new THREE.Color(o.amb ?? "#4a4250"),
    outer: { x0, z0, x1, z1, top: y1 + rise },
    w: 0,
  };
  W.rooms.push(room);
  return room;
}
export const light = (room, p, col, k, r) =>
  room.lights.push({ p, col: new THREE.Color(col), k, r });
// the bakery: brick oven, counter, shelves of bread, a table with stools, flour sacks, lanterns
export function furnishBakery(B, BDec, W, R, fires, props) {
  const { y0, y1 } = R;
  // the oven against the back wall: base, dome, flue, a glowing mouth
  B.box(1.3, y0, -23.8, 3.7, y0 + 0.9, -22.0, {
    tile: "brick",
    skip: ["bottom", "n"],
  });
  B.prism(2.5, -22.9, y0 + 0.9, y0 + 2.0, 1.15, 0.38, 8, {
    tile: "brick",
    uRep: 3,
    vRep: 1,
    a0: Math.PI / 8,
  });
  B.box(2.25, y0 + 1.95, -23.15, 2.75, y1, -22.65, {
    tile: "brick",
    skip: ["bottom", "top"],
  });
  BDec.patch(
    [2.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.75, -21.98],
    [2.0, y0 + 0.75, -21.98],
    {
      tile: "iron",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: [0, 0, 1],
      hint: { mode: 2, k: 0.25 },
    }
  );
  fires.push({ p: [2.5, y0 + 0.18, -22.02], w: 0.9, h: 0.55, dir: [0, 0, 1] });
  W.box(1.3, y0, -23.8, 3.7, y0 + 2.0, -22.0, { house: R.hi });
  light(R, [2.5, y0 + 0.55, -21.4], "#ff8a3a", 1.6, 4.2);
  // a counter down the west wall with loaves on it
  B.box(-2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, {
    tiles: { top: "planks", side: "wood" },
    skip: ["bottom"],
  });
  W.box(-2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, { house: R.hi });
  for (let i = 0; i < 6; i += 1) {
    B.box(
      -2.6,
      y0 + 0.98,
      -22.6 + i * 0.68,
      -2.2,
      y0 + 1.12,
      -22.2 + i * 0.68,
      { tile: "dirt", uv: "cell", cell: 5, hint: { k: 1.4 }, skip: ["bottom"] }
    );
  }
  // shelves of bread on the east wall
  for (const y of [y0 + 0.75, y0 + 1.35, y0 + 1.95]) {
    B.box(4.3, y - 0.05, -23.2, 4.8, y, -19.5, { tile: "wood", skip: [] });
    for (let i = 0; i < 5; i += 1) {
      B.box(4.4, y, -23.0 + i * 0.7, 4.75, y + 0.15, -22.6 + i * 0.7, {
        tile: "dirt",
        uv: "cell",
        cell: 5,
        hint: { k: 1.4 },
        skip: ["bottom"],
      });
    }
  }
  for (const z of [-23.2, -19.55]) {
    B.box(4.3, y0, z, 4.8, y0 + 2.0, z + 0.05, {
      tile: "wood",
      skip: ["bottom"],
    });
  }
  W.box(4.3, y0, -23.2, 4.8, y0 + 2.0, -19.5, { house: R.hi });
  // a table in the middle, stools and cups (the stools and cups are loose)
  B.box(0.2, y0 + 0.78, -20.6, 2.2, y0 + 0.86, -19.2, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [0.3, -20.5],
    [2.1, -20.5],
    [0.3, -19.3],
    [2.1, -19.3],
  ]) {
    B.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.78, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  W.box(0.2, y0, -20.6, 2.2, y0 + 0.86, -19.2, { house: R.hi });
  for (const [x, z] of [
    [-0.35, -19.9],
    [2.75, -19.9],
    [1.2, -21.15],
  ]) {
    props.push({ kind: "stool", x, y: y0, z });
  }
  for (const [x, z] of [
    [0.7, -19.9],
    [1.3, -19.6],
    [1.8, -20.2],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.86, z });
  }
  // flour sacks in the corner, a barrel by the door
  for (const [x, y, z] of [
    [-1.45, 0, -23.35],
    [-0.75, 0, -23.35],
    [-1.1, 0.42, -23.3],
    [-1.5, 0, -22.65],
  ]) {
    props.push({ kind: "sack", x, y: y0 + y, z });
  }
  props.push({ kind: "barrel", x: 3.9, y: y0, z: -18.1 });
  props.push({ kind: "pot", x: -2.35, y: y0, z: -17.9 });
  // a mat inside the door and two lanterns hanging from the beams
  BDec.patch(
    [0.7, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -18.9],
    [0.7, y0 + 0.012, -18.9],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  for (const [x, z] of [
    [-0.2, -20.6],
    [3.0, -20.6],
  ]) {
    B.box(x - 0.015, y1 - 0.75, z - 0.015, x + 0.015, y1 - 0.2, z + 0.015, {
      tile: "iron",
    });
    B.prism(x, z, y1 - 1.1, y1 - 0.8, 0.14, 0.17, 4, {
      tile: "lamp",
      a0: Math.PI / 4,
      uRep: 4,
      vRep: 1,
      top: false,
      hint: { mode: 2, k: 1.3 },
    });
    B.prism(x, z, y1 - 0.8, y1 - 0.7, 0.2, 0.02, 4, {
      tile: "iron",
      a0: Math.PI / 4,
    });
    light(R, [x, y1 - 0.95, z], "#ffd08a", 1.15, 5.2);
  }
}

// Tam's cottage: a fireplace, a quilted bed, a bookshelf, a table and two chairs, a chest, a rug
export function furnishCottage(B, BDec, W, R, fires, props) {
  const { y0, y1 } = R,
    wx = R.x0;
  // fireplace on the west wall: hearth, pillars, mantel, chimney breast, a brick back, logs and fire
  B.box(wx, y0, -21.25, wx + 0.95, y0 + 0.1, -18.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  for (const [za, zb] of [
    [-21.0, -20.5],
    [-19.5, -19.0],
  ]) {
    B.box(wx, y0 + 0.1, za, wx + 0.6, y0 + 1.15, zb, {
      tile: "stone",
      skip: ["bottom"],
    });
  }
  B.box(wx, y0 + 1.15, -21.15, wx + 0.75, y0 + 1.3, -18.85, { tile: "wood" });
  B.box(wx, y0 + 1.3, -20.95, wx + 0.5, y1, -19.05, {
    tile: "stone",
    skip: ["bottom", "top"],
  });
  B.patch(
    [wx + 0.02, y0 + 0.1, -20.5],
    [wx + 0.02, y0 + 0.1, -19.5],
    [wx + 0.02, y0 + 1.15, -19.5],
    [wx + 0.02, y0 + 1.15, -20.5],
    {
      tile: "brick",
      nu: 1,
      nv: 1,
      uRep: 0.8,
      vRep: 1,
      want: [1, 0, 0],
      hint: { k: 0.7 },
    }
  );
  B.patch(
    [wx, y0 + 1.15, -20.5],
    [wx + 0.6, y0 + 1.15, -20.5],
    [wx + 0.6, y0 + 1.15, -19.5],
    [wx, y0 + 1.15, -19.5],
    {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 0.5,
      vRep: 0.5,
      want: [0, -1, 0],
      hint: { k: 0.6 },
    }
  );
  for (const [z, a] of [
    [-20.15, 0.3],
    [-19.85, -0.3],
  ]) {
    B.prism(wx + 0.32, z, y0 + 0.1, y0 + 0.22, 0.07, 0.07, 5, {
      tile: "bark",
      a0: a,
    });
  }
  fires.push({
    p: [wx + 0.3, y0 + 0.12, -20.0],
    w: 0.85,
    h: 0.7,
    dir: [1, 0, 0],
  });
  W.box(wx, y0, -21.0, wx + 0.6, y1, -19.0, { house: R.hi });
  light(R, [wx + 0.9, y0 + 0.6, -20.0], "#ff7a2a", 1.9, 5.5);
  // the bed in the north-east corner
  B.box(-9.6, y0, -22.8, -7.2, y0 + 0.4, -20.7, {
    tile: "wood",
    skip: ["bottom"],
  });
  B.box(-9.55, y0 + 0.4, -22.7, -7.25, y0 + 0.58, -20.75, {
    tiles: { top: "quilt", side: "quilt" },
    skip: ["bottom"],
  });
  B.box(-9.35, y0 + 0.58, -22.65, -7.45, y0 + 0.72, -22.15, {
    tile: "sail",
    skip: ["bottom"],
    hint: { k: 1.1 },
  });
  B.box(-9.6, y0, -22.8, -7.2, y0 + 1.05, -22.66, {
    tile: "wood",
    skip: ["bottom"],
  });
  W.box(-9.6, y0, -22.8, -7.2, y0 + 0.58, -20.7, { house: R.hi });
  // chest at the foot of the bed
  B.box(-9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, {
    tiles: { top: "wood", side: "crate" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
  });
  W.box(-9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, { house: R.hi });
  // a bookshelf on the north wall
  B.box(-12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, {
    tiles: { s: "books", side: "wood", top: "wood" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
  });
  W.box(-12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, { house: R.hi });
  // a table with a candle, two chairs, cups; a rug underneath
  BDec.patch(
    [-13.0, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -21.0],
    [-13.0, y0 + 0.012, -21.0],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  B.box(-11.9, y0 + 0.76, -20.3, -10.3, y0 + 0.84, -19.3, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [-11.8, -20.2],
    [-10.4, -20.2],
    [-11.8, -19.4],
    [-10.4, -19.4],
  ]) {
    B.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.76, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  W.box(-11.9, y0, -20.3, -10.3, y0 + 0.84, -19.3, { house: R.hi });
  B.prism(-11.1, -19.8, y0 + 0.84, y0 + 0.98, 0.035, 0.035, 5, {
    tile: "sail",
    hint: { k: 1.2 },
  });
  B.prism(-11.1, -19.8, y0 + 0.98, y0 + 1.03, 0.012, 0.0, 4, {
    tile: "lamp",
    hint: { mode: 2, k: 1.8 },
  });
  light(R, [-11.1, y0 + 1.15, -19.8], "#ffcc80", 0.9, 3.8);
  props.push(
    { kind: "chair", x: -12.45, y: y0, z: -19.8, rot: Math.PI / 2 },
    { kind: "chair", x: -9.75, y: y0, z: -19.8, rot: -Math.PI / 2 }
  );
  for (const [x, z] of [
    [-11.5, -19.6],
    [-10.7, -20.0],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.84, z });
  }
  for (const [x, z] of [
    [-13.9, -21.9],
    [-13.5, -22.35],
  ]) {
    props.push({ kind: "pot", x, y: y0, z });
  }
  props.push({ kind: "crate", x: -7.65, y: y0, z: -18.0, s: 0.6 });
}
