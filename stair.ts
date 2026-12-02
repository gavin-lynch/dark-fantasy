// The Grand Stair: three flights of solid stone steps between sloping balustrades with copings; pedestals at
// the ends of every flight, braziers burning on the landings' corner pillars, banners on poles, stone knights
// at the top looking down, a paved forecourt at the foot behind the bakery, and an arched gate in the alley
// that leads to it. (The stair's own geometry — the flights it climbs — is terrain.ts's STAIR.)
import * as THREE from "three";
import { brazier, decal, lamp, statue } from "./structures.ts";

type Vec3 = number[];
import { CY, FLIGHTS, STAIR, STAIR_TOP } from "./terrain.ts";

// ---------- the Grand Stair ----------
// Three flights of solid stone steps between sloping balustrades with copings; pedestals at the ends of every
// flight, braziers burning on the landings' corner pillars, banners on poles, stone knights at the top looking
// down, a paved forecourt at the foot behind the bakery, and an arched gate in the alley that leads to it.
export function grandStair(B, BD, _BDec, W, fires) {
  const { hw } = STAIR,
    tiles = { top: "castleTop", side: "stone" };
  for (const F of FLIGHTS) {
    stairFlight(B, W, F, tiles);
    // the balustrades: sloping walls with a coping, following the flight
    for (const s of [-1, 1]) {
      balustrade(B, W, F, s);
    }
  }
  // the landings: flagged platforms wider than the flights, a low wall round their open sides, braziers, banners
  for (let i = 0; i < 2; i += 1) {
    const y = FLIGHTS[i].y1,
      za = FLIGHTS[i + 1].z0,
      zb = FLIGHTS[i].z1,
      ww = hw + 2.2;
    B.box(-ww, y - 1.4, za, ww, y, zb, { tiles, scale: 2, skip: ["bottom"] });
    W.box(-ww, y - 1.4, za, ww, y, zb);
    for (const s of [-1, 1]) {
      const x0 = Math.min(s * ww, s * (ww - 0.5)),
        x1 = Math.max(s * ww, s * (ww - 0.5));
      B.box(x0, y, za + 0.05, x1, y + 0.8, zb - 0.05, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
        skip: ["bottom"],
      });
      W.box(x0, y, za + 0.05, x1, y + 0.8, zb - 0.05, { cast: false });
      brazier(B, W, fires, s * (ww - 0.25), y + 0.8, (za + zb) / 2, 0.85);
      const bx = s * (ww + 0.7),
        bz = (za + zb) / 2;
      B.prism(bx, bz, y - 1.0, y + 6.0, 0.08, 0.06, 5, { tile: "wood" });
      B.prism(bx, bz, y + 6.0, y + 6.3, 0.12, 0.02, 4, { tile: "bronze" });
      B.box(bx - 0.04, y + 5.7, bz - 1.0, bx + 0.04, y + 5.78, bz + 1.0, {
        tile: "wood",
      });
      BD.patch(
        [bx, y + 3.2, bz - 0.95],
        [bx, y + 3.2, bz + 0.95],
        [bx, y + 5.7, bz + 0.95],
        [bx, y + 5.7, bz - 0.95],
        { tile: "banner", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [s, 0, 0] }
      );
      W.cyl(bx, bz, 0.12, y - 1.0, y + 6.0);
    }
  }
  // the forecourt at the foot, behind the houses, where the Pilgrim Gate stands over the first step
  // stone knights at the top, either side, looking down the stair
  for (const s of [-1, 1]) {
    statue(B, W, s * (hw + 3.4), CY, STAIR_TOP - 2.2);
  }
  pilgrimGate(B, BD, W, fires);
  return { landing2: [0, FLIGHTS[1].y1, (FLIGHTS[1].z1 + FLIGHTS[2].z0) / 2] };
}
export function pilgrimGate(B, BD, W, fires) {
  // the avenue from the square to the foot of the stair, where the bakery used to stand; the Pilgrim Gate at its end
  // (its flags are the ground itself, see paved()); a low stone kerb down either side
  for (const s of [-1, 1]) {
    B.box(s * 6.0 - 0.14, 0.85, -24.0, s * 6.0 + 0.14, 1.14, -16.0, {
      tile: "stone",
      scale: 2,
      skip: ["bottom"],
    });
    W.box(s * 6.0 - 0.14, 0.85, -24.0, s * 6.0 + 0.14, 1.14, -16.0, {
      cast: false,
    });
  }
  for (const s of [-1, 1]) {
    lamp(B, W, s * 5.3, -21.0, 1.0);
  }
  const gz0 = -26.3,
    gz1 = -25.1,
    cast2 = (a0, y0, b0, a1, y1, b1, sc = 2) => {
      B.box(a0, y0, b0, a1, y1, b1, {
        tiles: { side: "castle", top: "castleTop" },
        scale: sc,
        skip: ["bottom"],
      });
      W.box(a0, y0, b0, a1, y1, b1);
    };
  for (const [x0, x1] of [
    [-6.3, -5.0],
    [5.0, 6.2],
  ]) {
    cast2(x0, 0.9, gz0, x1, 6.9, gz1);
    B.box(x0 - 0.12, 6.9, gz0 - 0.12, x1 + 0.12, 7.15, gz1 + 0.12, {
      tiles: { side: "stone", top: "castleTop" },
      scale: 2,
    });
  }
  cast2(-5.0, 5.7, gz0, 5.0, 6.9, gz1);
  for (let x = -6.3; x < 6.0; x += 1.05) {
    cast2(x, 7.15, gz0 + 0.15, x + 0.55, 7.75, gz1 - 0.15);
  }
  for (const [zf, nz] of [
    [gz1, 1],
    [gz0, -1],
  ]) {
    for (const s of [-1, 1]) {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 7; i += 1) {
        const tt = i / 7,
          k = (Math.PI / 2) * 0.8;
        pts.push([
          s * (5.0 - (5.0 * (1 - Math.cos(tt * k))) / (1 - Math.cos(k))),
          4.3 + (1.4 * Math.sin(tt * k)) / Math.sin(k),
          zf + nz * 0.01,
        ]);
      }
      const corner = [s * 5.0, 5.7, zf + nz * 0.01];
      for (let i = 0; i < 7; i += 1) {
        B.tri(
          corner,
          pts[i],
          pts[i + 1],
          [corner[0] / 2, corner[1] / 2],
          [pts[i][0] / 2, pts[i][1] / 2],
          [pts[i + 1][0] / 2, pts[i + 1][1] / 2],
          "castle",
          { want: [0, 0, nz] }
        );
      }
    }
  }
  for (const s of [-1, 1]) {
    decal(BD, [s * 5.65, 3.4, gz1 + 0.03], [0, 0, 1], 1.1, 3.6, "banner", {
      k: 1.05,
    });
    B.box(s * 4.9 - 0.05, 3.7, gz1 - 0.05, s * 4.9 + 0.05, 3.8, gz1 + 0.35, {
      tile: "iron",
    });
    fires.push({
      p: [s * 4.9, 3.8, gz1 + 0.3],
      w: 0.35,
      h: 0.5,
      dir: [0, 0, 1],
    });
    W.lights.push({
      p: [s * 4.9, 4.1, gz1 + 0.9],
      col: new THREE.Color("#ff9a48"),
      k: 1.2,
      r: 6.5,
    });
  }
}
// the solid steps of one flight, each with its nosing
export function stairFlight(B, W, F, tiles) {
  const { hw, steps, run, rise } = STAIR;
  for (let k = 0; k < steps; k += 1) {
    const za = F.z0 - (k + 1) * run,
      zb = F.z0 - k * run,
      top = F.y0 + (k + 1) * rise;
    B.box(-hw, top - 0.9, za, hw, top, zb, {
      tiles,
      scale: 2,
      skip: ["bottom", "e", "w"],
    });
    B.box(-hw, top - 0.07, zb, hw, top + 0.01, zb + 0.06, {
      tile: "stone",
      scale: 2,
      skip: ["bottom"],
    }); // a nosing (in front, not lying over the tread)
    W.box(-hw, top - 1.0, za, hw, top, zb);
  }
}
// a sloping wall with a coping down one side of a flight, its pedestals at both ends
export function balustrade(B, W, F, s) {
  const { hw, steps, run, rise } = STAIR,
    bw = 0.55;
  const lo = (z) => F.y0 + ((F.y1 - F.y0) * (F.z0 - z)) / (F.z0 - F.z1);
  const xi = s * hw,
    xo = s * (hw + bw),
    P = (x, z, dy) => [x, lo(z) + dy, z];
  const { z0, z1 } = F;
  B.patch(P(xi, z0, -0.9), P(xi, z1, -0.9), P(xi, z1, 1.05), P(xi, z0, 1.05), {
    tile: "castle",
    nu: 4,
    nv: 1,
    uRep: (z0 - z1) / 2,
    vRep: 1.0,
    want: [-s, 0, 0],
  });
  B.patch(P(xo, z0, -1.6), P(xo, z1, -1.6), P(xo, z1, 1.05), P(xo, z0, 1.05), {
    tile: "castle",
    nu: 4,
    nv: 1,
    uRep: (z0 - z1) / 2,
    vRep: 1.3,
    want: [s, 0, 0],
  });
  B.patch(
    P(xi - s * 0.08, z0, 1.05),
    P(xi - s * 0.08, z1, 1.05),
    P(xo + s * 0.08, z1, 1.05),
    P(xo + s * 0.08, z0, 1.05),
    {
      tile: "castleTop",
      nu: 4,
      nv: 1,
      uRep: (z0 - z1) / 2,
      vRep: 0.3,
      want: [0, 1, 0],
    }
  );
  for (const [xa, nx] of [
    [xi - s * 0.08, -s],
    [xo + s * 0.08, s],
  ]) {
    B.patch(P(xa, z0, 0.9), P(xa, z1, 0.9), P(xa, z1, 1.05), P(xa, z0, 1.05), {
      tile: "stone",
      nu: 2,
      nv: 1,
      uRep: 1,
      vRep: 0.1,
      want: [nx, 0, 0],
    });
  }
  for (let k = 0; k < steps; k += 1) {
    const za = z0 - (k + 1) * run,
      zb = z0 - k * run,
      top = F.y0 + (k + 1) * rise;
    W.box(Math.min(xi, xo), top - 1.0, za, Math.max(xi, xo), top + 1.05, zb, {
      cast: false,
    });
  }
  // pedestals at both ends of the flight
  for (const [z, y] of [
    [z0 + 0.4, F.y0],
    [z1 - 0.4, F.y1],
  ]) {
    const x = s * (hw + bw / 2);
    B.box(x - 0.55, y - 0.6, z - 0.55, x + 0.55, y + 1.5, z + 0.55, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["bottom"],
    });
    B.box(x - 0.68, y + 1.5, z - 0.68, x + 0.68, y + 1.68, z + 0.68, {
      tiles: { side: "stone", top: "castleTop" },
      scale: 2,
    });
    W.box(x - 0.55, y - 0.6, z - 0.55, x + 0.55, y + 1.68, z + 0.55);
  }
}
