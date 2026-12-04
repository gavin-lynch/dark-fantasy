// The graveyard on the west hill: iron railings, leaning headstones and low tombs, and the stone crypt
// at the back (it returns the crypt door's spot, where the grave thrall rises). Plus a gibbet by the
// keep road: a post, an arm and a hanging iron cage.
import * as THREE from "three";
import { decal, gable, rbox } from "./structures.ts";

// ---------- the graveyard on the west hill ----------
export function graveyard(B, BD, BDec, W, _fires, r) {
  const X0 = -39,
    X1 = -30.5,
    Z0 = -14,
    Z1 = -1;
  // iron railings all round, with a gate on the east side
  const fence = (ax, az, bx, bz) => {
    const ga = W.H(ax, az),
      gb = W.H(bx, bz),
      L = Math.hypot(bx - ax, bz - az);
    BD.patch(
      [ax, ga - 0.1, az],
      [bx, gb - 0.1, bz],
      [bx, gb + 1.35, bz],
      [ax, ga + 1.35, az],
      {
        tile: "fence",
        nu: Math.max(1, Math.round(L / 2)),
        nv: 1,
        uRep: L / 2,
        vRep: 1,
      }
    );
    W.box(
      Math.min(ax, bx) - 0.06,
      Math.min(ga, gb) - 0.4,
      Math.min(az, bz) - 0.06,
      Math.max(ax, bx) + 0.06,
      Math.max(ga, gb) + 1.3,
      Math.max(az, bz) + 0.06,
      { cast: false }
    );
  };
  fence(X0, Z0, X1, Z0);
  fence(X0, Z1, X1, Z1);
  fence(X0, Z0, X0, Z1);
  fence(X1, Z0, X1, -9.1);
  fence(X1, -6.9, X1, Z1);
  for (const z of [-9.1, -6.9]) {
    const g = W.H(X1, z);
    B.prism(X1, z, g - 0.3, g + 1.75, 0.24, 0.22, 4, {
      tile: "stone",
      a0: Math.PI / 4,
    });
    B.prism(X1, z, g + 1.75, g + 2.05, 0.3, 0.02, 4, {
      tile: "stone",
      a0: Math.PI / 4,
    });
    W.cyl(X1, z, 0.28, g - 0.3, g + 2.05);
  }
  {
    const g = W.H(X1, -6.9);
    B.prism(X1 + 0.32, -6.9, g + 1.3, g + 1.62, 0.12, 0.14, 4, {
      tile: "lamp",
      a0: Math.PI / 4,
      top: false,
      hint: { mode: 2, k: 1.3 },
    });
    W.lights.push({
      p: [X1 + 0.6, g + 1.5, -6.9],
      col: new THREE.Color("#ffb060"),
      k: 1.1,
      r: 6,
    });
  }
  // headstones, crosses and a few low tombs, leaning, facing the gate
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 6; j += 1) {
      const x = -37.8 + i * 2.0 + (r() - 0.5) * 0.5,
        z = -12.6 + j * 2.1 + (r() - 0.5) * 0.5,
        g = W.H(x, z);
      if (r() < 0.15 || (x > -34 && z > -9.5 && z < -6.5)) {
        continue; // keep the path in clear
      }
      const k = r(),
        yaw = Math.PI / 2 + (r() - 0.5) * 0.35,
        tx = (r() - 0.5) * 0.24,
        tz = (r() - 0.5) * 0.16;
      if (k < 0.55) {
        rbox(B, [x, g + 0.36, z], [0.3, 0.46, 0.075], [tx, yaw, tz], {
          front: "grave",
        });
      } else if (k < 0.82) {
        const L = rbox(B, [x, g + 0.5, z], [0.065, 0.62, 0.065], [tx, yaw, tz]);
        rbox(B, L(0, 0.32, 0), [0.28, 0.07, 0.07], [tx, yaw, tz]);
      } else {
        rbox(
          B,
          [x, g + 0.15, z],
          [0.5, 0.25, 0.95],
          [0, yaw - Math.PI / 2 + (r() - 0.5) * 0.1, 0],
          { tile: "stone" }
        );
      }
      W.box(x - 0.3, g - 0.3, z - 0.3, x + 0.3, g + 0.85, z + 0.3, {
        cast: false,
      });
    }
  }
  // the crypt at the back: a stone house with a gable, two columns, a door and an ossuary niche
  const cx0 = -38.6,
    cx1 = -35.0,
    cz0 = -10.4,
    cz1 = -5.6,
    g = Math.max(W.H(cx0, cz0), W.H(cx1, cz0), W.H(cx0, cz1), W.H(cx1, cz1));
  B.box(cx0, g - 1.2, cz0, cx1, g + 3.1, cz1, {
    tile: "castle",
    scale: 2,
    skip: ["bottom"],
  });
  gable(
    B,
    W,
    cx0,
    cz0,
    cx1,
    cz1,
    g + 3.1,
    1.5,
    "x",
    0.35,
    "castle",
    "roofPlum"
  );
  W.box(cx0, g - 1.2, cz0, cx1, g + 3.1, cz1);
  for (const z of [cz0 + 0.6, cz1 - 0.6]) {
    B.prism(cx1 + 0.3, z, g, g + 3.1, 0.2, 0.18, 8, { tile: "stone" });
    W.cyl(cx1 + 0.3, z, 0.22, g, g + 3.1);
  }
  B.box(cx1, g - 0.3, cz0 + 0.2, cx1 + 1.1, g + 0.2, cz1 - 0.2, {
    tile: "stone",
    skip: ["bottom"],
  });
  W.box(cx1, g - 0.3, cz0 + 0.2, cx1 + 1.1, g + 0.2, cz1 - 0.2);
  decal(BDec, [cx1, g + 1.45, (cz0 + cz1) / 2], [1, 0, 0], 1.5, 2.5, "gate");
  decal(BDec, [(cx0 + cx1) / 2, g + 1.6, cz1], [0, 0, 1], 1.4, 1.4, "skulls");
  decal(BDec, [(cx0 + cx1) / 2, g + 1.6, cz0], [0, 0, -1], 1.4, 1.4, "skulls");
  for (const z of [cz0 + 0.55, cz1 - 0.55]) {
    B.prism(cx1 + 0.8, z, g + 0.2, g + 0.42, 0.045, 0.045, 5, {
      tile: "sail",
      hint: { k: 1.3 },
    });
    B.prism(cx1 + 0.8, z, g + 0.42, g + 0.5, 0.02, 0.0, 4, {
      tile: "candle",
      hint: { mode: 2, k: 1.6 },
    });
  }
  W.lights.push({
    p: [cx1 + 1.0, g + 0.9, (cz0 + cz1) / 2],
    col: new THREE.Color("#ffc070"),
    k: 1.0,
    r: 4.5,
  });
  return { crypt: [cx1 + 1.6, g, (cz0 + cz1) / 2] };
}

// a gibbet by the keep road: a post, an arm and a hanging iron cage
export function gibbet(B, BD, W, x, z) {
  const g = W.H(x, z);
  B.box(x - 0.14, g - 0.4, z - 0.14, x + 0.14, g + 5.0, z + 0.14, {
    tile: "wood",
    skip: ["bottom"],
  });
  B.box(x - 0.14, g + 4.62, z - 0.1, x + 1.9, g + 4.86, z + 0.1, {
    tile: "wood",
  });
  rbox(B, [x + 0.5, g + 4.25, z], [0.07, 0.62, 0.07], [0, 0, 0.78], {
    tile: "wood",
  });
  B.box(x + 1.55, g + 3.75, z - 0.02, x + 1.59, g + 4.62, z + 0.02, {
    tile: "iron",
  });
  BD.prism(x + 1.57, z, g + 2.15, g + 3.6, 0.42, 0.42, 6, {
    tile: "portcullis",
    top: false,
    uRep: 2,
    vRep: 1,
  });
  B.prism(x + 1.57, z, g + 3.6, g + 3.8, 0.45, 0.06, 6, { tile: "iron" });
  B.prism(x + 1.57, z, g + 2.05, g + 2.15, 0.45, 0.45, 6, {
    tile: "iron",
    bottom: true,
  });
  W.cyl(x, z, 0.2, g - 0.4, g + 5.0);
  W.cyl(x + 1.57, z, 0.45, g + 2.05, g + 3.8);
}
