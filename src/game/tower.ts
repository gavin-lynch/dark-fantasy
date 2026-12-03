// The Stargazer's Tower: an old round tower standing in the shallows below the mill terrace, reached by an arched
// stone bridge from the terrace's edge to a landing at its door, where Osric the Stargazer practises his magic in
// the open. Unlike the timber houses it's an eight-sided stone drum on a tall foundation rising out of the water,
// ringed by a ledge, buttressed, with
// tall glowing lancets; a narrower upper drum leans a little on top of it, ringed by a wooden balcony with a brass
// telescope trained on the moon, under a tall plum roof whose tip bends over crooked, a crescent-moon vane on top.
// Glowing crystals crowd its ledge. You can walk in: flagstones, a beamed ceiling, bookcases, a potion
// shelf, a desk under the window with an open book and candles, a cauldron over a fire, a crystal ball, a ladder up
// to a hatch. Its walls fade like the cottages' when the camera looks in (fade groups 16-20, room hi 3). The moving
// magic (the rune circle, orbiting orbs, floating books, the orrery, the cauldron's glow) is main.js's.
import * as THREE from "three";

export const TOWER = { x: 31.0, z: 24.0 };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const lerp = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// B: outside; BI: inside; BD: cut-out cards; BDec: decals. helpers from level.js: rbox, decal, lamp, GLOW
export function wizardTower({
  B,
  BI,
  BD: _BD,
  BDec,
  W,
  fires,
  rbox,
  decal,
  lamp,
  GLOW,
}) {
  const TX = TOWER.x,
    TZ = TOWER.z,
    g = W.H(TX, TZ),
    n = 8,
    a0 = -Math.PI / 8;
  const Ro = 4.6,
    Ri = 3.9,
    y0 = 3.6,
    HC = 5.6,
    Y1 = y0 + HC,
    YD = y0 + 9.0,
    YU = y0 + 13.6;
  const ids = { s: 16, n: 17, e: 18, w: 19, roof: 20 },
    FACE = ["e", "e", "s", "s", "w", "w", "n", "n"];
  const ang = (k) => a0 + (k * Math.PI) / 4,
    C = (k, r, y, cx = TX, cz = TZ) => [
      cx + Math.cos(ang(k)) * r,
      y,
      cz + Math.sin(ang(k)) * r,
    ];
  const outN = (i) => [
    Math.cos((i * Math.PI) / 4),
    0,
    Math.sin((i * Math.PI) / 4),
  ];
  const DOOR = 6,
    dw = 1.3,
    dh = 2.4,
    ys = y0 + 1.6; // the door faces north, to the bridge
  // the room: you're inside anywhere within its round wall; each face fades once the camera is past its inner plane; the
  // camera settles on the door's side (north), so walking in it's already behind you, looking across at the crystal ball
  const room = {
    hi: 3,
    name: "THE STARGAZER'S TOWER",
    x0: TX - 2.6,
    z0: TZ - 2.6,
    x1: TX + 2.6,
    z1: TZ + 2.6,
    y0,
    y1: Y1,
    yaw: Math.PI,
    ids,
    round: { x: TX, z: TZ, r: Ri * Math.cos(Math.PI / 8) - 0.05 },
    planes: FACE.map((f, i) => ({
      f,
      n: [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)],
      d: Ri * Math.cos(Math.PI / 8) - 0.15,
    })),
    windows: [],
    doors: [],
    lights: [],
    amb: new THREE.Color("#4e3e70"),
    outer: { x0: TX - Ro, z0: TZ - Ro, x1: TX + Ro, z1: TZ + Ro, top: YU + 9 },
    w: 0,
  };
  const wallUV = (t) => ({ uv: "world", uDir: t, vDir: [0, 1, 0], scale: 2 });

  // a piece of a face: between s0..s1 along it (0..1), heights yLo..yHi, at radius r, facing out (or in)
  const piece = (Bx, i, r, s0, s1, yLo, yHi, tile, inward = false) => {
    const A = lerp(C(i, r, yLo), C(i + 1, r, yLo), s0),
      Bq = lerp(C(i, r, yLo), C(i + 1, r, yLo), s1),
      t = norm([Bq[0] - A[0], 0, Bq[2] - A[2]]);
    const D = [A[0], yHi, A[2]],
      Cc = [Bq[0], yHi, Bq[2]],
      o = outN(i);
    if (inward) {
      Bx.patch(Bq, A, D, Cc, {
        tile,
        ...wallUV(mul(t, -1)),
        nu: 1,
        nv: Math.max(1, Math.ceil((yHi - yLo) / 1.6)),
        want: mul(o, -1),
      });
    } else {
      Bx.patch(A, Bq, Cc, D, {
        tile,
        ...wallUV(t),
        nu: 1,
        nv: Math.max(1, Math.ceil((yHi - yLo) / 1.6)),
        want: o,
      });
    }
  };
  // the door's span along its face, at a radius
  const doorS = (r) => {
    const L = 2 * r * Math.sin(Math.PI / 8);
    return [0.5 - dw / 2 / L, 0.5 + dw / 2 / L];
  };

  const RL = Ro + 1.0,
    RC = RL + 0.08,
    SN = Math.sin(Math.PI / 8),
    CS = Math.cos(Math.PI / 8); // RC: the coping's rim
  const BZ0 = 1.2,
    hw = 1.5,
    PIERS = [5.5, 9.2, 12.9],
    LZ0 = 14.4,
    bot = y0 - 0.55;
  const stone2 = { tiles: { side: "castle", top: "castleTop" }, scale: 2 };
  const spans = [
    [PIERS[0] + 0.75, PIERS[1] - 0.75],
    [PIERS[1] + 0.75, PIERS[2] - 0.75],
    [PIERS[2] + 0.75, LZ0],
  ];
  const LX = 3.4,
    NZc = TZ - RC * CS,
    yb = W.H(TX, LZ0 + 2) - 0.8,
    wedge = LX - SN * RC; // wedge: how far the slant runs back
  const wall = (sd, u0, u1, z0, z1, ca0, ca1, cz0, cz1) => {
    const X = (a) => TX + sd * a,
      x0 = Math.min(X(u0), X(u1)),
      x1 = Math.max(X(u0), X(u1)),
      cx0 = Math.min(X(ca0), X(ca1)),
      cx1 = Math.max(X(ca0), X(ca1));
    B.box(x0, y0, z0, x1, y0 + 0.62, z1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["top"],
    });
    B.box(cx0, y0 + 0.62, cz0, cx1, y0 + 0.72, cz1, {
      tile: "stone",
      scale: 2,
    });
    W.box(x0, y0, z0, x1, y0 + 0.72, z1);
  };
  const osric = new THREE.Vector3(TX - 1.9, y0, LZ0 + 2.0);
  const ox = 0.38,
    oz = 0.16,
    R2 = 3.95,
    R3 = 3.72,
    ucx = TX + ox,
    ucz = TZ + oz;
  const RY0 = YU + 0.1,
    RY1 = YU + 5.7,
    RY2 = YU + 7.7;
  const r1 = 1.6,
    r2 = 0.86,
    c2 = [ucx + 0.4, ucz + 0.13],
    apex = [ucx + 1.15, RY2 + 2.1, ucz + 0.38];
  const crystals: [number, number, number, number][] = [];
  // furniture against the walls: face i's inward-facing spot at depth d from the wall
  const at = (i, d, s = 0.5) => {
    const c = lerp(C(i, Ri - d, 0), C(i + 1, Ri - d, 0), s);
    return [c[0], c[2]];
  };
  const facing = (i) =>
    Math.atan2(-Math.cos((i * Math.PI) / 4), -Math.sin((i * Math.PI) / 4)); // local +z points into the room
  const shelf = at(7, 0.18),
    syaw = facing(7),
    bottles: [number, number, number][] = [];
  const dk = at(0, 0.62),
    dyaw = facing(0),
    df = [Math.sin(dyaw), 0, Math.cos(dyaw)],
    ds = [Math.cos(dyaw), 0, -Math.sin(dyaw)];
  const cn = at(4, 1.3),
    cy = y0 + 0.35;
  const cb = at(2, 1.1, 0.25);
  const slab = (i, s0, s1, yLo, yHi) => {
    const rm = (Ro + Ri) / 2,
      A = lerp(C(i, rm, 0), C(i + 1, rm, 0), s0),
      Bq = lerp(C(i, rm, 0), C(i + 1, rm, 0), s1),
      L = Math.hypot(Bq[0] - A[0], Bq[2] - A[2]);
    W.orientedBoxes.push({
      c: [(A[0] + Bq[0]) / 2, (yLo + yHi) / 2, (A[2] + Bq[2]) / 2],
      h: [L / 2 + 0.12, (yHi - yLo) / 2, (Ro - Ri) / 2],
      yaw: -((i * Math.PI) / 4) + Math.PI / 2,
    });
  };
  const foundation = () => {
    // ---- the foundation rising out of the water, a ledge round the tower on it, rocks at the waterline, buttresses ----
    B.fadeId = 0;
    B.prism(TX, TZ, g - 0.6, y0, RL + 0.35, RL, n, {
      tile: "castle",
      a0,
      top: false,
      uRep: 10,
      vRep: 2.2,
      nv: 3,
    });
    for (let i = 0; i < n; i += 1) {
      const a = C(i, RC, y0),
        b = C(i + 1, RC, y0),
        c = C(i + 1, Ro - 0.05, y0),
        d = C(i, Ro - 0.05, y0);
      B.patch(a, b, c, d, {
        tile: "castleTop",
        nu: 1,
        nv: 1,
        uRep: 2,
        vRep: 0.5,
        want: [0, 1, 0],
      });
    }
    B.prism(TX, TZ, y0 - 0.25, y0, RL + 0.08, RL + 0.08, n, {
      tile: "stone",
      a0,
      top: false,
      uRep: 10,
      vRep: 0.15,
    }); // a coping round its rim
    W.cyl(TX, TZ, RL, g - 0.6, y0);
    for (let k = 0; k < 9; k += 1) {
      const m = (k / 9) * Math.PI * 2 + 0.4,
        x = TX + Math.cos(m) * (RL + 0.6),
        z = TZ + Math.sin(m) * (RL + 0.6);
      if (Math.sin(m) < -0.6) {
        continue;
      }
      B.prism(x, z, W.H(x, z) - 0.3, 0.35 + (k % 3) * 0.2, 0.9, 0.45, 6, {
        tile: "seaRock",
        a0: m,
      });
    }
    for (const i of [1, 3, 5, 7]) {
      const m = (i * Math.PI) / 4,
        c = [
          TX + Math.cos(m) * (Ro + 0.25),
          y0 + 2.4,
          TZ + Math.sin(m) * (Ro + 0.25),
        ];
      B.fadeId = ids[FACE[i]]; // fades with its face, so it never blocks the view in
      rbox(B, c, [0.48, 2.4, 0.58], [0, -m, 0], { tile: "stone" });
      rbox(
        B,
        [c[0] + Math.cos(m) * 0.1, y0 + 5.0, c[2] + Math.sin(m) * 0.1],
        [0.45, 0.48, 0.52],
        [0, -m, -0.5],
        { tile: "castleTop" }
      );
    }
    B.fadeId = 0;
  };
  const bridge = () => {
    // ---- the bridge: from the terrace's edge, over the beach and the shallows, on arches, to a landing at the door ----
    B.box(TX - hw, bot, BZ0, TX + hw, y0, LZ0, { ...stone2 });
    W.box(TX - hw, bot, BZ0, TX + hw, y0, LZ0); // the deck
    B.box(TX - hw, W.H(TX, 3) - 1.2, BZ0, TX + hw, bot, PIERS[0] - 0.75, {
      ...stone2,
      skip: ["top"],
    });
    W.box(TX - hw, W.H(TX, 3) - 1.2, BZ0, TX + hw, bot, PIERS[0] - 0.75); // the abutment in the terrace
    for (const pz of PIERS) {
      const gg = W.H(TX, pz) - 0.6;
      B.box(TX - hw - 0.18, gg, pz - 0.75, TX + hw + 0.18, bot, pz + 0.75, {
        ...stone2,
        skip: ["top"],
      });
      W.box(TX - hw - 0.18, gg, pz - 0.75, TX + hw + 0.18, bot, pz + 0.75);
      for (const sd of [-1, 1]) {
        B.prism(
          TX + sd * (hw + 0.18),
          pz,
          gg,
          Math.max(gg + 0.5, 1.2),
          0.75,
          0.75,
          4,
          { tile: "castle", a0: Math.PI / 4, uRep: 2, vRep: 0.8 }
        );
      }
    } // cutwaters
  };
  const arches = () => {
    // the arches between the piers: the spandrels filled in on both sides, a soffit under each
    for (const [za, zb] of spans) {
      const R = (zb - za) / 2,
        yS = bot - R,
        arc = (x, th) => [x, yS + R * Math.sin(th), za + R - R * Math.cos(th)];
      for (const [x, nx] of [
        [TX - hw, -1],
        [TX + hw, 1],
      ]) {
        const TL = [x, bot, za],
          TR = [x, bot, zb],
          uvq = (q) => [q[2] / 2, q[1] / 2];
        for (let k = 0; k < 8; k += 1) {
          const qa = arc(x, (k / 8) * Math.PI),
            qb = arc(x, ((k + 1) / 8) * Math.PI),
            corner = k < 4 ? TL : TR;
          B.tri(corner, qa, qb, uvq(corner), uvq(qa), uvq(qb), "castle", {
            want: [nx, 0, 0],
          });
        }
      }
      for (let k = 0; k < 8; k += 1) {
        const a = arc(TX - hw, (k / 8) * Math.PI),
          b = arc(TX - hw, ((k + 1) / 8) * Math.PI),
          c = arc(TX + hw, ((k + 1) / 8) * Math.PI),
          d = arc(TX + hw, (k / 8) * Math.PI),
          mid = [TX, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        B.patch(a, b, c, d, {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 1.5,
          vRep: 0.3,
          want: norm([0, yS - mid[1], za + R - mid[2]]),
        });
      }
    }
  };
  const landing = () => {
    // the landing at the door, its foundation down into the water. It stops at the rim of the tower's foundation; the
    // foundation's north face is narrower than the landing, so its back corners are filled in to the slanting faces
    B.box(TX - LX, yb, LZ0, TX + LX, y0, NZc, { ...stone2 });
    W.box(TX - LX, yb, LZ0, TX + LX, y0, NZc);
    for (const sd of [-1, 1]) {
      const xi = TX + sd * SN * RC,
        xo = TX + sd * LX,
        a = [xi, y0, NZc],
        b = [xo, y0, NZc],
        c = [xo, y0, NZc + wedge],
        uv = (q) => [q[0] / 2, -q[2] / 2];
      B.tri(a, b, c, uv(a), uv(b), uv(c), "castleTop", { want: [0, 1, 0] });
      B.patch(
        [xo, yb, NZc],
        [xo, yb, NZc + wedge],
        [xo, y0, NZc + wedge],
        [xo, y0, NZc],
        {
          tile: "castle",
          ...{ uv: "world", uDir: [0, 0, sd], vDir: [0, 1, 0], scale: 2 },
          nu: 1,
          nv: 2,
          want: [sd, 0, 0],
        }
      );
      W.box(Math.min(xi, xo), yb, NZc, Math.max(xi, xo), y0, NZc + wedge);
    }
  };
  const parapets = () => {
    // parapets with copings: along the bridge, across the landing's front, down its sides to the tower. The pieces butt
    // against each other and so do their copings, so nothing overlaps (no flicker) and no corner is left open
    for (const sd of [-1, 1]) {
      wall(
        sd,
        hw - 0.32,
        hw,
        BZ0 + 0.6,
        LZ0 + 0.32,
        hw - 0.37,
        hw + 0.05,
        BZ0 + 0.55,
        LZ0 + 0.37
      ); // along the bridge
      wall(
        sd,
        hw,
        LX,
        LZ0,
        LZ0 + 0.32,
        hw + 0.05,
        LX + 0.05,
        LZ0 - 0.05,
        LZ0 + 0.37
      ); // the landing's front
      wall(
        sd,
        LX - 0.32,
        LX,
        LZ0 + 0.32,
        NZc + wedge,
        LX - 0.37,
        LX + 0.05,
        LZ0 + 0.37,
        NZc + wedge
      ); // its side, to the tower
    }
    // lanterns: at the bridge's head on the terrace, and on the landing's front corners
    for (const sd of [-1, 1]) {
      lamp(
        B,
        W,
        TX + sd * (hw + 0.45),
        BZ0 + 0.3,
        W.H(TX + sd * (hw + 0.45), BZ0 + 0.3)
      );
      lamp(B, W, TX + sd * (LX - 0.16), LZ0 + 0.16, y0 + 0.72);
    }
  };
  const lowerDrum = () => {
    // ---- the lower drum: outside faces (the door's face holds an arched opening), split at the ceiling for fading ----
    for (let i = 0; i < n; i += 1) {
      B.fadeId = ids[FACE[i]];
      if (i === DOOR) {
        const [d0, d1] = doorS(Ro);
        piece(B, i, Ro, 0, d0, y0 - 0.02, Y1 + 0.2, "castle");
        piece(B, i, Ro, d1, 1, y0 - 0.02, Y1 + 0.2, "castle");
        piece(B, i, Ro, d0, d1, y0 + dh, Y1 + 0.2, "castle");
      } else {
        piece(B, i, Ro, 0, 1, y0 - 0.02, Y1 + 0.2, "castle");
      }
      B.fadeId = ids.roof;
      piece(B, i, Ro, 0, 1, Y1 + 0.2, YD, "castle");
    }
  };
  const door = () => {
    // the door: jambs, an arch filled in at its corners, a soffit (the leaf itself is a physics door: main.js)
    {
      const [o0, o1] = doorS(Ro),
        [i0, i1] = doorS(Ri),
        P0 = lerp(C(DOOR, Ro, y0), C(DOOR + 1, Ro, y0), o0),
        P1 = lerp(C(DOOR, Ro, y0), C(DOOR + 1, Ro, y0), o1);
      const I0 = lerp(C(DOOR, Ri, y0), C(DOOR + 1, Ri, y0), i0),
        I1 = lerp(C(DOOR, Ri, y0), C(DOOR + 1, Ri, y0), i1),
        up = (q, h) => [q[0], q[1] + h, q[2]];
      const uu = norm([P1[0] - P0[0], 0, P1[2] - P0[2]]);
      B.fadeId = ids[FACE[DOOR]];
      B.patch(P0, I0, up(I0, dh), up(P0, dh), {
        tile: "stone",
        want: uu,
        nu: 1,
        nv: 2,
        uRep: 0.3,
        vRep: 1.2,
      });
      B.patch(P1, I1, up(I1, dh), up(P1, dh), {
        tile: "stone",
        want: mul(uu, -1),
        nu: 1,
        nv: 2,
        uRep: 0.3,
        vRep: 1.2,
      });
      const arc = (Pa, th) => {
        const q = add(Pa, mul(uu, dw / 2 - (dw / 2) * Math.cos(th)));
        q[1] = ys + (y0 + dh - ys) * Math.sin(th);
        return q;
      };
      for (const [Pa, nrm, Bx] of [
        [P0, outN(DOOR), B],
        [I0, mul(outN(DOOR), -1), BI],
      ]) {
        Bx.fadeId = ids[FACE[DOOR]];
        const TL = up(Pa, dh),
          TR = up(add(Pa, mul(uu, dw)), dh),
          uvq = (q) => [(q[0] * uu[0] + q[2] * uu[2]) / 2, q[1] / 2];
        for (let k = 0; k < 8; k += 1) {
          const qa = arc(Pa, (k / 8) * Math.PI),
            qb = arc(Pa, ((k + 1) / 8) * Math.PI),
            corner = k < 4 ? TL : TR;
          Bx.tri(corner, qa, qb, uvq(corner), uvq(qa), uvq(qb), "castle", {
            want: nrm,
          });
        }
      }
      for (let k = 0; k < 8; k += 1) {
        const qa = arc(P0, (k / 8) * Math.PI),
          qb = arc(P0, ((k + 1) / 8) * Math.PI),
          ia = arc(I0, (k / 8) * Math.PI),
          ib = arc(I0, ((k + 1) / 8) * Math.PI),
          cen = [(P0[0] + P1[0]) / 2, ys, (P0[2] + P1[2]) / 2],
          mid = lerp(qa, qb, 0.5);
        B.patch(qa, qb, ib, ia, {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 0.3,
          vRep: 0.15,
          want: norm([cen[0] - mid[0], cen[1] - mid[1], cen[2] - mid[2]]),
        });
      }
      const ts = 0.05 / (Ro - Ri);
      B.fadeId = 0; // the sill: from the ledge's edge to the floor inside
      B.patch(lerp(P0, I0, ts), lerp(P1, I1, ts), I1, I0, {
        tile: "castleTop",
        nu: 1,
        nv: 1,
        uRep: 0.65,
        vRep: 0.3,
        want: [0, 1, 0],
      });
      room.doors.push({
        center: lerp(lerp(P0, P1, 0.5), lerp(I0, I1, 0.5), 0.5),
        w: dw,
        h: dh,
        u: uu,
        out: outN(DOOR),
        y0,
        fade: ids[FACE[DOOR]],
      });
    }
  };
  const lancets = () => {
    // tall lancets, lit, on the east, south and north faces
    for (const i of [0, 2, 4]) {
      const c = lerp(C(i, Ro, 0), C(i + 1, Ro, 0), 0.5);
      BDec.fadeId = ids[FACE[i]];
      decal(BDec, [c[0], y0 + 2.6, c[2]], outN(i), 0.9, 2.2, "castleWin", GLOW);
      decal(BDec, [c[0], y0 + 6.6, c[2]], outN(i), 0.7, 1.4, "castleWin", GLOW);
      const ci = lerp(C(i, Ri, 0), C(i + 1, Ri, 0), 0.5);
      room.windows.push({ p: [ci[0], y0 + 2.6, ci[2]], n: mul(outN(i), -1) });
    }
  };
  const stringCourse = () => {
    // a string course where the upper drum begins, its top ring
    B.fadeId = ids.roof;
    B.prism(TX, TZ, YD - 0.45, YD, Ro + 0.22, Ro + 0.3, n, {
      tile: "stone",
      a0,
      top: false,
      uRep: 8,
      vRep: 0.3,
    });
    for (let i = 0; i < n; i += 1) {
      B.patch(
        C(i, Ro + 0.3, YD),
        C(i + 1, Ro + 0.3, YD),
        C(i + 1, R2 * 0.95, YD, ucx, ucz),
        C(i, R2 * 0.95, YD, ucx, ucz),
        {
          tile: "castleTop",
          nu: 1,
          nv: 1,
          uRep: 1.5,
          vRep: 0.3,
          want: [0, 1, 0],
        }
      );
    }
  };
  const upperDrum = () => {
    // ---- the upper drum, leaning a little; round windows (their glow is main.js's) ----
    B.prism(ucx, ucz, YD - 0.2, YU, R2, R3, n, {
      tile: "castle",
      a0,
      top: false,
      nv: 3,
      uRep: 8,
      vRep: 2.2,
    });
    BDec.fadeId = ids.roof;
    {
      const c = [ucx - R3 * 0.98, YU - 2.2, ucz];
      decal(BDec, c, [-1, 0, 0], 0.9, 1.8, "doorArch");
    }
  };
  const balcony = () => {
    // the balcony: a plank deck on brackets, posts and a rail; a brass telescope on a tripod
    B.prism(ucx, ucz, YU - 0.28, YU, R3 + 1.2, R3 + 1.2, 12, {
      tile: "planks",
      capTile: "planks",
      bottom: true,
      uRep: 8,
      vRep: 0.2,
    });
    for (let k = 0; k < 8; k += 1) {
      const m = (k * Math.PI) / 4;
      rbox(
        B,
        [
          ucx + Math.cos(m) * (R3 + 0.5),
          YU - 0.75,
          ucz + Math.sin(m) * (R3 + 0.5),
        ],
        [0.08, 0.55, 0.08],
        [0, -m, 0.75],
        { tile: "wood" }
      );
    }
    for (let k = 0; k < 16; k += 1) {
      const m = (k * Math.PI) / 8,
        px = ucx + Math.cos(m) * (R3 + 1.1),
        pz = ucz + Math.sin(m) * (R3 + 1.1);
      B.box(px - 0.05, YU, pz - 0.05, px + 0.05, YU + 0.9, pz + 0.05, {
        tile: "wood",
      });
    }
    B.prism(ucx, ucz, YU + 0.86, YU + 0.96, R3 + 1.15, R3 + 1.15, 16, {
      tile: "wood",
      capTile: "wood",
      bottom: true,
      uRep: 10,
      vRep: 0.1,
    });
    B.prism(ucx, ucz, YU + 0.86, YU + 0.96, R3 + 1.05, R3 + 1.05, 16, {
      tile: "wood",
      top: false,
      uRep: 10,
      vRep: 0.1,
    });
  };
  const telescope = () => {
    {
      const tx = ucx + 3.9,
        tz = ucz - 1.2;
      for (let k = 0; k < 3; k += 1) {
        const m = k * 2.094;
        rbox(
          B,
          [tx + Math.cos(m) * 0.22, YU + 0.55, tz + Math.sin(m) * 0.22],
          [0.03, 0.6, 0.03],
          [0.32 * Math.sin(m), 0, -0.32 * Math.cos(m)],
          { tile: "wood" }
        );
      }
      rbox(
        B,
        [tx + 0.1, YU + 1.6, tz - 0.25],
        [0.1, 0.75, 0.1],
        [-0.75, 0.6, 0],
        { tile: "bronze" }
      );
      rbox(
        B,
        [tx + 0.02, YU + 1.05, tz + 0.12],
        [0.06, 0.12, 0.06],
        [-0.75, 0.6, 0],
        { tile: "iron" }
      );
    }
  };
  const roof = () => {
    // ---- the roof: tall, plum, its tip bent over; a vane with a crescent moon ----
    B.prism(ucx, ucz, RY0, RY1, R3 + 0.8, 1.6, n, {
      tile: "roofPlum",
      a0,
      top: false,
      uRep: 4,
      vRep: 2.8,
    });
    for (let i = 0; i < n; i += 1) {
      const a = [ucx + Math.cos(ang(i)) * r1, RY1, ucz + Math.sin(ang(i)) * r1],
        b = [
          ucx + Math.cos(ang(i + 1)) * r1,
          RY1,
          ucz + Math.sin(ang(i + 1)) * r1,
        ];
      const c = [
          c2[0] + Math.cos(ang(i + 1)) * r2,
          RY2,
          c2[1] + Math.sin(ang(i + 1)) * r2,
        ],
        d = [c2[0] + Math.cos(ang(i)) * r2, RY2, c2[1] + Math.sin(ang(i)) * r2];
      B.patch(a, b, c, d, {
        tile: "roofPlum",
        nu: 1,
        nv: 1,
        uRep: 0.6,
        vRep: 0.8,
        want: outN(i),
      });
      B.tri(d, c, apex, [0, 0], [0.6, 0], [0.3, 0.9], "roofPlum", {
        want: norm([outN(i)[0], 0.6, outN(i)[2]]),
      });
    }
    B.box(
      apex[0] - 0.03,
      apex[1] - 0.1,
      apex[2] - 0.03,
      apex[0] + 0.03,
      apex[1] + 1.3,
      apex[2] + 0.03,
      { tile: "bronze" }
    );
  };
  const crystalsOnLedge = () => {
    // ---- crystals growing on the ledge round the tower (their glow: main.js) ----
    B.fadeId = 0;
    for (const m of [0.15, 0.85, 1.6, 2.35, 3.05, 3.75]) {
      const x = TX + Math.cos(m) * (Ro + 0.55),
        z = TZ + Math.sin(m) * (Ro + 0.55);
      B.prism(x, z, y0, y0 + 0.22, 0.42, 0.25, 6, { tile: "seaRock", a0: m });
      crystals.push([x, y0 + 0.15, z, m]);
    }
    W.lights.push({
      p: [TX, y0 + 0.8, TZ - RL],
      col: new THREE.Color("#9a6aff"),
      k: 1.2,
      r: 9,
    });
  };
  const floorAndWalls = () => {
    // ---- inside ----
    BI.fadeId = 0;
    for (let i = 0; i < n; i += 1) {
      BI.tri(
        [TX, y0, TZ],
        C(i + 1, Ri, y0),
        C(i, Ri, y0),
        [TX / 2, -TZ / 2],
        [C(i + 1, Ri, 0)[0] / 2, -C(i + 1, Ri, 0)[2] / 2],
        [C(i, Ri, 0)[0] / 2, -C(i, Ri, 0)[2] / 2],
        "stone",
        { want: [0, 1, 0] }
      );
    }
    for (let i = 0; i < n; i += 1) {
      BI.fadeId = ids[FACE[i]];
      if (i === DOOR) {
        const [d0, d1] = doorS(Ri);
        piece(BI, i, Ri, 0, d0, y0, Y1, "castle", true);
        piece(BI, i, Ri, d1, 1, y0, Y1, "castle", true);
        piece(BI, i, Ri, d0, d1, y0 + dh, Y1, "castle", true);
      } else {
        piece(BI, i, Ri, 0, 1, y0, Y1, "castle", true);
      }
    }
  };
  const ceiling = () => {
    // the ceiling, beams radiating from a boss
    BI.fadeId = ids.roof;
    for (let i = 0; i < n; i += 1) {
      BI.tri(
        [TX, Y1, TZ],
        C(i, Ri, Y1),
        C(i + 1, Ri, Y1),
        [0.5, 0.5],
        [0, 1],
        [1, 1],
        "planks",
        { want: [0, -1, 0], hint: { k: 0.85 } }
      );
    }
    for (let k = 0; k < 8; k += 1) {
      const m = ang(k);
      rbox(
        BI,
        [TX + Math.cos(m) * Ri * 0.5, Y1 - 0.12, TZ + Math.sin(m) * Ri * 0.5],
        [0.09, 0.11, Ri * 0.5],
        [0, Math.PI / 2 - m, 0],
        { tile: "wood" }
      );
    }
    BI.prism(TX, TZ, Y1 - 0.4, Y1, 0.35, 0.3, 8, {
      tile: "wood",
      bottom: true,
    });
    BI.fadeId = 0;
  };
  const bookcases = () => {
    // bookcases on two faces, candles on them
    for (const i of [1, 5]) {
      const [x, z] = at(i, 0.28),
        yaw = facing(i);
      BI.fadeId = ids[FACE[i]];
      rbox(BI, [x, y0 + 1.3, z], [1.05, 1.3, 0.25], [0, yaw, 0], {
        tile: "wood",
        front: "books",
      });
      rbox(BI, [x, y0 + 2.65, z], [1.12, 0.06, 0.3], [0, yaw, 0], {
        tile: "wood",
      });
      const fwd = [Math.sin(yaw), 0, Math.cos(yaw)];
      fires.push({
        p: [x + fwd[0] * 0.05, y0 + 2.72, z + fwd[2] * 0.05],
        w: 0.12,
        h: 0.2,
        dir: fwd,
      });
      BI.prism(
        x + fwd[0] * 0.05,
        z + fwd[2] * 0.05,
        y0 + 2.71,
        y0 + 2.86,
        0.03,
        0.03,
        5,
        { tile: "sail", top: false, hint: { k: 1.3 } }
      );
      W.orientedBoxes.push({ c: [x, y0 + 1.3, z], h: [1.05, 1.3, 0.25], yaw });
    }
    BI.fadeId = 0;
  };
  const potions = () => {
    // the potion shelf (the bottles themselves glow: main.js)
    BI.fadeId = ids[FACE[7]];
    for (const h of [1.1, 1.75]) {
      rbox(BI, [shelf[0], y0 + h, shelf[1]], [1.0, 0.04, 0.17], [0, syaw, 0], {
        tile: "wood",
      });
    }
    BI.fadeId = 0;
    for (const h of [1.1, 1.75]) {
      for (let k = 0; k < 5; k += 1) {
        const s = (k - 2) * 0.36,
          side = [Math.cos(syaw), 0, -Math.sin(syaw)];
        bottles.push([
          shelf[0] + side[0] * s,
          y0 + h + 0.04,
          shelf[1] + side[2] * s,
        ]);
      }
    }
  };
  const desk = () => {
    // the desk under the east lancet: an open book, candles, a skull, a quill pot
    rbox(BI, [dk[0], y0 + 0.83, dk[1]], [0.95, 0.04, 0.45], [0, dyaw, 0], {
      tile: "planks",
    });
    for (const [u, v] of [
      [-0.85, -0.38],
      [0.85, -0.38],
      [-0.85, 0.38],
      [0.85, 0.38],
    ]) {
      BI.box(
        dk[0] + ds[0] * u + df[0] * v - 0.04,
        y0,
        dk[1] + ds[2] * u + df[2] * v - 0.04,
        dk[0] + ds[0] * u + df[0] * v + 0.04,
        y0 + 0.8,
        dk[1] + ds[2] * u + df[2] * v + 0.04,
        { tile: "wood" }
      );
    }
    W.orientedBoxes.push({
      c: [dk[0], y0 + 0.43, dk[1]],
      h: [0.95, 0.43, 0.45],
      yaw: dyaw,
    });
    for (const sgn of [-1, 1]) {
      rbox(
        BI,
        [dk[0] + ds[0] * 0.17 * sgn, y0 + 0.9, dk[1] + ds[2] * 0.17 * sgn],
        [0.16, 0.012, 0.22],
        [0, dyaw, 0.12 * sgn],
        { tile: "sail" }
      );
    }
    rbox(
      BI,
      [dk[0] - ds[0] * 0.65, y0 + 0.95, dk[1] - ds[2] * 0.65],
      [0.09, 0.08, 0.1],
      [0, dyaw, 0],
      { tile: "skulls" }
    );
    for (const u of [0.55, 0.75]) {
      const x = dk[0] + ds[0] * u + df[0] * 0.15,
        z = dk[1] + ds[2] * u + df[2] * 0.15;
      BI.prism(x, z, y0 + 0.87, y0 + 1.05 + u * 0.1, 0.03, 0.03, 5, {
        tile: "sail",
        top: false,
        hint: { k: 1.3 },
      });
      fires.push({ p: [x, y0 + 1.06 + u * 0.1, z], w: 0.1, h: 0.18, dir: df });
    }
    room.lights.push({
      p: [dk[0] + df[0] * 0.3, y0 + 1.4, dk[1] + df[2] * 0.3],
      col: new THREE.Color("#ffc070"),
      k: 1.0,
      r: 5,
    });
  };
  const cauldron = () => {
    // the cauldron by the north wall, on three legs over a little fire (its green glow: main.js)
    BI.prism(cn[0], cn[1], cy, cy + 0.32, 0.42, 0.55, 10, {
      tile: "iron",
      top: false,
    });
    BI.prism(cn[0], cn[1], cy + 0.32, cy + 0.62, 0.55, 0.48, 10, {
      tile: "iron",
      top: false,
    });
    BI.prism(cn[0], cn[1], cy - 0.02, cy + 0.02, 0.43, 0.43, 10, {
      tile: "iron",
      bottom: true,
    });
    for (let k = 0; k < 3; k += 1) {
      const m = k * 2.094 + 0.3;
      BI.box(
        cn[0] + Math.cos(m) * 0.42 - 0.03,
        y0,
        cn[1] + Math.sin(m) * 0.42 - 0.03,
        cn[0] + Math.cos(m) * 0.42 + 0.03,
        cy + 0.1,
        cn[1] + Math.sin(m) * 0.42 + 0.03,
        { tile: "iron" }
      );
    }
    fires.push({
      p: [cn[0], y0 + 0.05, cn[1]],
      w: 0.55,
      h: 0.4,
      dir: [0, 0, 1],
    });
    W.cyl(cn[0], cn[1], 0.58, y0, cy + 0.62, { cast: false, house: 3 });
    room.lights.push({
      p: [cn[0], cy + 1.2, cn[1]],
      col: new THREE.Color("#70ff90"),
      k: 1.1,
      r: 4.5,
    });
  };
  const ball = () => {
    // the crystal ball on its pedestal
    BI.prism(cb[0], cb[1], y0, y0 + 0.9, 0.22, 0.14, 8, { tile: "stone" });
    BI.prism(cb[0], cb[1], y0 + 0.9, y0 + 1.0, 0.24, 0.24, 8, {
      tile: "bronze",
    });
    W.cyl(cb[0], cb[1], 0.26, y0, y0 + 1.0, { cast: false, house: 3 });
    room.lights.push({
      p: [cb[0], y0 + 1.6, cb[1]],
      col: new THREE.Color("#7ab0ff"),
      k: 0.9,
      r: 3.5,
    });
  };
  const ladder = () => {
    // a ladder up to a hatch in the ceiling
    {
      const [lx, lz] = at(3, 0.2, 0.5),
        yaw = facing(3),
        side = [Math.cos(yaw), 0, -Math.sin(yaw)];
      BI.fadeId = ids[FACE[3]];
      for (const sgn of [-1, 1]) {
        rbox(
          BI,
          [lx + side[0] * 0.26 * sgn, y0 + HC / 2, lz + side[2] * 0.26 * sgn],
          [0.04, HC / 2, 0.04],
          [0, yaw, 0],
          { tile: "wood" }
        );
      }
      for (let k = 1; k < 12; k += 1) {
        rbox(BI, [lx, y0 + k * 0.42, lz], [0.26, 0.025, 0.025], [0, yaw, 0], {
          tile: "wood",
        });
      }
      BI.fadeId = ids.roof;
      rbox(
        BI,
        [lx + Math.sin(yaw) * 0.1, Y1 - 0.03, lz + Math.cos(yaw) * 0.1],
        [0.45, 0.03, 0.45],
        [0, yaw, 0],
        { tile: "planks" }
      );
      BI.fadeId = 0;
      W.orientedBoxes.push({
        c: [lx, y0 + 1.3, lz],
        h: [0.32, 1.3, 0.08],
        yaw,
      });
    }
  };
  const rug = () => {
    // a rug by the desk; a stool
    rbox(
      BI,
      [dk[0] + df[0] * 1.3, y0 + 0.012, dk[1] + df[2] * 1.3],
      [1.0, 0.012, 0.7],
      [0, dyaw, 0],
      { tile: "rug" }
    );
    {
      const [x, z] = [
        dk[0] + df[0] * 0.85 + ds[0] * 0.3,
        dk[1] + df[2] * 0.85 + ds[2] * 0.3,
      ];
      BI.prism(x, z, y0 + 0.45, y0 + 0.5, 0.22, 0.22, 8, {
        tile: "wood",
        bottom: true,
      });
      for (let k = 0; k < 3; k += 1) {
        const m = k * 2.094;
        BI.box(
          x + Math.cos(m) * 0.15 - 0.025,
          y0,
          z + Math.sin(m) * 0.15 - 0.025,
          x + Math.cos(m) * 0.15 + 0.025,
          y0 + 0.45,
          z + Math.sin(m) * 0.15 + 0.025,
          { tile: "wood" }
        );
      }
    }
    room.lights.push({
      p: [TX + 0.4, y0 + 1.0, TZ],
      col: new THREE.Color("#b080ff"),
      k: 0.9,
      r: 5,
    });
  };
  const colliders = () => {
    // the walls' colliders: turned slabs for each face (two beside the door, one over it)
    for (let i = 0; i < n; i += 1) {
      if (i === DOOR) {
        const [d0, d1] = doorS((Ro + Ri) / 2);
        slab(i, 0, d0, y0 - 0.5, YD);
        slab(i, d1, 1, y0 - 0.5, YD);
        slab(i, d0, d1, y0 + dh, YD);
      } else {
        slab(i, 0, 1, y0 - 0.5, YD);
      }
    }
    for (const [x0, z0, x1, z1] of [[TX - 2.9, TZ - 2.9, TX + 2.9, TZ + 2.9]]) {
      W.box(x0, y0, z0, x1, YD, z1, { solid: false }); // its shadow on the bake
    }
  };
  foundation();
  bridge();
  arches();
  landing();
  parapets();
  lowerDrum();
  door();
  lancets();
  stringCourse();
  upperDrum();
  balcony();
  telescope();
  roof();
  crystalsOnLedge();
  floorAndWalls();
  ceiling();
  bookcases();
  potions();
  desk();
  cauldron();
  ball();
  ladder();
  rug();
  colliders();
  W.rooms.push(room);
  return {
    room,
    y0,
    Y1,
    osric,
    doorStar: (() => {
      const c = lerp(C(DOOR, Ro, y0), C(DOOR + 1, Ro, y0), 0.5);
      return new THREE.Vector3(c[0] - 0.05, y0 + dh + 0.6, c[2]);
    })(),
    centre: new THREE.Vector3(TX + 0.3, y0, TZ),
    cauldron: new THREE.Vector3(cn[0], cy + 0.6, cn[1]),
    ball: new THREE.Vector3(cb[0], y0 + 1.22, cb[1]),
    bottles,
    crystals,
    orrery: new THREE.Vector3(TX + 1.1, Y1 - 0.8, TZ + 0.9),
    windows: [0, 2, 4, 6].map((k) => {
      const m = (k * Math.PI) / 4 + Math.PI / 8;
      return {
        p: new THREE.Vector3(
          ucx + Math.cos(m) * (R3 + 0.09),
          YU - 1.9,
          ucz + Math.sin(m) * (R3 + 0.09)
        ),
        n: new THREE.Vector3(Math.cos(m), 0, Math.sin(m)),
      };
    }),
    vane: new THREE.Vector3(apex[0], apex[1] + 1.4, apex[2]),
    bridge: new THREE.Vector3(TX, y0, (PIERS[0] + PIERS[1]) / 2 + 0.6), // the deck over the middle arch (a skull waits there)
  };
}
