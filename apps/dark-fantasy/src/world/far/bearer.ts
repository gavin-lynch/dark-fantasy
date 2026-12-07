// The Lantern Bearer: a colossal hooded statue on its headland, holding a fire basket aloft.
import * as THREE from "three";
import { BEARER } from "../../content/far-places.ts";
import { rbox } from "../shared/structures.ts";
import type { FarCtx } from "./ctx.ts";
import { VALLEY_X, VALLEY_Z } from "./heights.ts";
import { farHouse } from "./pieces.ts";

export function lanternBearer(ctx: FarCtx) {
  const { H, fireBuilder, landBuilder, lights, rand } = ctx;
  // --- the Lantern Bearer on its headland: a colossal hooded figure of stone facing the valley, one arm raised to hold
  //     a great iron fire basket high over the lake, a beacon for the boats (fire, as a light was kept in a darker
  //     age); the other arm across its breast; the dark under its hood. A keeper's hut behind it ---
  let lantern: number[] = [0, 0, 0];
  {
    const bearer = {
      x: BEARER.x,
      z: BEARER.z,
      g: H(BEARER.x, BEARER.z) - 0.5,
    };
    const faceLen = Math.hypot(VALLEY_X - bearer.x, VALLEY_Z - bearer.z),
      facing = [
        (VALLEY_X - bearer.x) / faceLen,
        (VALLEY_Z - bearer.z) / faceLen,
      ],
      side = [facing[1], -facing[0]];
    const local = (ahead: number, across: number, y: number) => [
      bearer.x + facing[0] * ahead + side[0] * across,
      y,
      bearer.z + facing[1] * ahead + side[1] * across,
    ];
    const lerp3 = (a: number[], b: number[], t: number) => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    const { g: groundY } = bearer;
    landBuilder.prism(
      bearer.x,
      bearer.z,
      groundY - 3,
      groundY + 3,
      7.2,
      6.0,
      9,
      {
        tile: "seaRock",
        uRep: 4,
        vRep: 1,
      }
    ); // the crag it stands on
    landBuilder.prism(
      bearer.x,
      bearer.z,
      groundY + 3,
      groundY + 4.6,
      5.6,
      5.3,
      8,
      {
        tile: "castleTop",
        uRep: 4,
        vRep: 0.4,
      }
    ); // its plinth
    landBuilder.prism(
      bearer.x,
      bearer.z,
      groundY + 4.6,
      groundY + 12,
      5.2,
      4.1,
      10,
      {
        tile: "castle",
        top: false,
        uRep: 5,
        vRep: 2,
      }
    ); // the robe, flaring at the foot
    landBuilder.prism(
      bearer.x,
      bearer.z,
      groundY + 12,
      groundY + 21,
      4.1,
      3.1,
      10,
      {
        tile: "castle",
        top: false,
        uRep: 5,
        vRep: 2,
      }
    );
    landBuilder.prism(
      bearer.x,
      bearer.z,
      groundY + 21,
      groundY + 22.4,
      3.1,
      1.9,
      10,
      {
        tile: "castle",
        uRep: 4,
        vRep: 0.5,
      }
    ); // the shoulders
    const hoodC = local(0.45, 0, 0),
      hoodPeak = local(0.8, 0, 0);
    landBuilder.prism(
      hoodC[0],
      hoodC[2],
      groundY + 21.8,
      groundY + 25.4,
      2.05,
      1.65,
      8,
      {
        tile: "castle",
        top: false,
        uRep: 2,
        vRep: 1,
      }
    ); // the hood
    landBuilder.prism(
      hoodPeak[0],
      hoodPeak[2],
      groundY + 25.4,
      groundY + 27.8,
      1.65,
      0.12,
      8,
      {
        tile: "castle",
        uRep: 2,
        vRep: 1,
      }
    ); // its peak, leaning forward
    {
      const faceC = local(0.45 + 1.9, 0, groundY + 23.5),
        halfW = 0.95,
        facePt = (across: number, y: number) => [
          faceC[0] + side[0] * across,
          faceC[1] + y,
          faceC[2] + side[1] * across,
        ];
      landBuilder.patch(
        facePt(-halfW, -1.1),
        facePt(halfW, -1.1),
        facePt(halfW * 0.8, 1.2),
        facePt(-halfW * 0.8, 1.2),
        {
          tile: "iron",
          nu: 1,
          nv: 1,
          uRep: 0.5,
          vRep: 0.5,
          want: [facing[0], 0, facing[1]],
          hint: { k: 0.3 },
        }
      );
    }
    // the raised arm (a long block from the shoulder to the fist), its sleeve falling back from it
    const shoulder = local(0, 2.6, groundY + 21.0),
      hand = local(0.3, 4.4, groundY + 29.4),
      arm = [
        hand[0] - shoulder[0],
        hand[1] - shoulder[1],
        hand[2] - shoulder[2],
      ];
    const armLen = Math.hypot(...arm),
      rot = [
        0,
        Math.atan2(-arm[2], arm[0]),
        -Math.atan2(Math.hypot(arm[0], arm[2]), arm[1]),
      ];
    rbox(
      landBuilder,
      lerp3(shoulder, hand, 0.5),
      [0.62, armLen / 2, 0.62],
      rot,
      {
        tile: "castle",
      }
    );
    rbox(
      landBuilder,
      lerp3(shoulder, hand, 0.24),
      [1.05, armLen * 0.24, 1.05],
      rot,
      {
        tile: "castle",
      }
    );
    // the other arm across its breast
    rbox(
      landBuilder,
      local(3.4, -0.3, groundY + 17.2),
      [1.9, 0.6, 0.6],
      [0, Math.atan2(-side[1], side[0]), 0.25],
      { tile: "castle" }
    );
    // the fist and the iron fire basket in it, burning
    landBuilder.prism(
      hand[0],
      hand[2],
      hand[1] - 0.5,
      hand[1] + 0.3,
      0.55,
      0.7,
      6,
      {
        tile: "castle",
      }
    );
    landBuilder.prism(
      hand[0],
      hand[2],
      hand[1] + 0.3,
      hand[1] + 1.9,
      0.9,
      2.0,
      8,
      {
        tile: "iron",
        top: false,
        uRep: 3,
        vRep: 1,
      }
    );
    landBuilder.prism(
      hand[0],
      hand[2],
      hand[1] + 1.2,
      hand[1] + 1.3,
      1.6,
      1.6,
      8,
      {
        tile: "iron",
        top: true,
        uRep: 3,
        vRep: 0.1,
      }
    ); // the coals' grate
    fireBuilder.cards(hand[0], hand[1] + 1.25, hand[2], 3.8, 5.2, "fire", {
      n: 3,
      hint: {},
    });
    lantern = [hand[0], hand[1] + 3.0, hand[2]];
    lights.push({
      p: lantern,
      col: new THREE.Color("#ff9a40"),
      k: 1.8,
      r: 28,
    });
    farHouse(
      landBuilder,
      bearer.x - 14,
      bearer.z + 8,
      6,
      5,
      3.6,
      H(bearer.x - 14, bearer.z + 8),
      "roofRed",
      rand,
      [0, 0, -1]
    );
  }
  return { lantern };
}
