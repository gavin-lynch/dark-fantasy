// The knight's body below the helm, in the rest pose: the breastplate and
// mail skirt, the scarf, a pouch, the sheathed longsword (its hilt its own
// mesh), and each side's pauldron, arm, gauntlet, leg, tassets and sabaton.
import * as THREE from "three";
import type { HeroMesh } from "@df/runtime/hero/rig.ts";
import { BIPED_INDEX } from "@df/runtime/hero/rig.ts";
import { PAGE_A } from "./knight-atlas.ts";
import type { RingOptions } from "./knight-kit.ts";
import { box, fin, loft, loftRing, ring, ringXY } from "./knight-kit.ts";

export function buildBody(body: HeroMesh, hilt: HeroMesh) {
  const torsoBone = BIPED_INDEX.torso,
    hipsBone = BIPED_INDEX.hips;
  // torso: a breastplate with squared shoulders and a chest that comes to a ridge, a flared fauld, belt, a mail skirt
  const torsoV = (y: number) => (1.53 - y) / 0.71;
  loft(
    body,
    [
      loftRing(
        ring(8, 1.53, 0.08, 0.075, 0.075, { sq: 2.4 }),
        torsoBone,
        torsoV(1.53)
      ),
      loftRing(
        ring(8, 1.48, 0.15, 0.11, 0.105, { sq: 3 }),
        torsoBone,
        torsoV(1.48)
      ),
      loftRing(
        ring(8, 1.42, 0.21, 0.135, 0.125, { sq: 4.2 }),
        torsoBone,
        torsoV(1.42)
      ),
      loftRing(
        ring(8, 1.32, 0.205, 0.16, 0.13, { sq: 3.6, front: 0.016 }),
        torsoBone,
        torsoV(1.32)
      ),
      loftRing(
        ring(8, 1.22, 0.186, 0.156, 0.124, { sq: 3.2, front: 0.012 }),
        torsoBone,
        torsoV(1.22)
      ),
      loftRing(
        ring(8, 1.12, 0.165, 0.136, 0.114, { sq: 3 }),
        torsoBone,
        torsoV(1.12)
      ),
      loftRing(
        ring(8, 1.06, 0.152, 0.122, 0.11, { sq: 2.8 }),
        torsoBone,
        torsoV(1.06)
      ),
      loftRing(
        ring(8, 1.025, 0.185, 0.15, 0.134, { sq: 3.4 }),
        torsoBone,
        torsoV(1.025)
      ),
      loftRing(
        ring(8, 0.995, 0.165, 0.126, 0.12, { sq: 2.8 }),
        hipsBone,
        torsoV(0.995)
      ),
      loftRing(
        ring(8, 0.95, 0.172, 0.13, 0.126, { sq: 3 }),
        hipsBone,
        torsoV(0.95)
      ),
      loftRing(
        ring(8, 0.88, 0.17, 0.125, 0.13, { sq: 2.8 }),
        hipsBone,
        torsoV(0.88)
      ),
      loftRing(
        ring(8, 0.82, 0.1, 0.08, 0.09, { sq: 2.4 }),
        hipsBone,
        torsoV(0.82)
      ),
    ],
    PAGE_A.torso,
    { capA: true, capB: true }
  );
  // the cream scarf wound round the neck (smooth, soft against the plate)
  loft(
    body,
    [
      loftRing(ring(10, 1.585, 0.09, 0.094, 0.09), torsoBone, 0),
      loftRing(ring(10, 1.545, 0.118, 0.124, 0.114), torsoBone, 0.4),
      loftRing(ring(10, 1.505, 0.135, 0.142, 0.13), torsoBone, 0.75),
      loftRing(ring(10, 1.48, 0.13, 0.138, 0.126), torsoBone, 1),
    ],
    PAGE_A.scarf,
    { smooth: 1 }
  );
  // a pouch at the back of the right hip
  loft(
    body,
    [
      loftRing(
        ring(4, 1.0, 0.04, 0.055, 0.05, {
          sq: 5,
          cx: -0.12,
          cz: -0.12,
          mirror: true,
        }),
        hipsBone,
        0
      ),
      loftRing(
        ring(4, 0.9, 0.044, 0.058, 0.054, {
          sq: 5,
          cx: -0.12,
          cz: -0.12,
          mirror: true,
        }),
        hipsBone,
        1
      ),
    ],
    PAGE_A.pouch,
    { capA: true, capB: true }
  );
  // the longsword in its scabbard, hanging from the left hip and swinging (the hanger bone)
  {
    const hangBone = BIPED_INDEX.pack,
      hip = [0.235, 0.96, 0.03],
      rot = [0.5, 0, 0.05],
      quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    const alongHang = (dist: number) =>
      new THREE.Vector3(0, dist, 0)
        .applyQuaternion(quat)
        .add(new THREE.Vector3(...hip))
        .toArray();
    box(
      body,
      alongHang(-0.35),
      [0.026, 0.35, 0.014],
      rot,
      PAGE_A.scabbard,
      hangBone
    );
    box(body, alongHang(-0.7), [0.03, 0.03, 0.017], rot, PAGE_A.gold, hangBone);
    box(
      body,
      alongHang(-0.02),
      [0.03, 0.025, 0.017],
      rot,
      PAGE_A.gold,
      hangBone
    );
    // the hilt is its own mesh: it hides while the sword is drawn (the hero anim, @df/runtime/hero/anim.ts, shows the sword in his hand instead)
    box(
      hilt,
      alongHang(0.035),
      [0.085, 0.013, 0.018],
      rot,
      PAGE_A.gold,
      hangBone
    );
    box(
      hilt,
      alongHang(0.11),
      [0.015, 0.065, 0.015],
      rot,
      PAGE_A.grip,
      hangBone
    );
    box(
      hilt,
      alongHang(0.19),
      [0.024, 0.022, 0.024],
      rot,
      PAGE_A.gold,
      hangBone
    );
  }

  for (const side of [1, -1]) {
    const sideTag = side > 0 ? "L" : "R",
      thighBone = BIPED_INDEX[`th${sideTag}`],
      kneeBone = BIPED_INDEX[`kn${sideTag}`],
      ankleBone = BIPED_INDEX[`ank${sideTag}`],
      shoulderBone = BIPED_INDEX[`sh${sideTag}`],
      elbowBone = BIPED_INDEX[`el${sideTag}`],
      wristBone = BIPED_INDEX[`wr${sideTag}`];
    // pauldron: an upper shell and a lame below it, squared off
    const pauldX = side * 0.258,
      pauldRing = (
        y: number,
        w: number,
        dx: number,
        v: number,
        bone = shoulderBone
      ) =>
        loftRing(
          ring(6, y, w, w, w, { cx: pauldX + side * dx, sq: 3.6 }),
          bone,
          v
        );
    loft(
      body,
      [
        pauldRing(1.535, 0.06, 0, 0, torsoBone),
        pauldRing(1.495, 0.135, 0.01, 0.22, torsoBone),
        pauldRing(1.435, 0.16, 0.02, 0.45, torsoBone),
        pauldRing(1.405, 0.165, 0.025, 0.54, torsoBone),
      ],
      PAGE_A.pauld,
      { capA: true }
    );
    loft(
      body,
      [
        pauldRing(1.415, 0.152, 0.03, 0.56),
        pauldRing(1.36, 0.16, 0.045, 0.85),
        pauldRing(1.34, 0.163, 0.05, 1),
      ],
      PAGE_A.pauld
    );
    // arm: rerebrace, an elbow cop, the vambrace, a flared cuff
    const armX = side * 0.235,
      armV = (dy: number) => (0.04 - dy) / 0.6;
    const armRing = (
      dy: number,
      w: number,
      front: number,
      back: number,
      bone: number,
      opts: RingOptions = {}
    ) =>
      loftRing(
        ring(6, 1.42 + dy, w, front, back, { cx: armX, ...opts }),
        bone,
        armV(dy)
      );
    loft(
      body,
      [
        armRing(0.04, 0.055, 0.058, 0.058, shoulderBone),
        armRing(-0.04, 0.068, 0.07, 0.068, shoulderBone),
        armRing(-0.18, 0.062, 0.064, 0.062, shoulderBone),
        armRing(-0.27, 0.058, 0.06, 0.058, shoulderBone),
        armRing(-0.295, 0.064, 0.062, 0.082, shoulderBone),
        armRing(-0.315, 0.062, 0.06, 0.076, elbowBone),
        armRing(-0.34, 0.062, 0.064, 0.062, elbowBone),
        armRing(-0.5, 0.054, 0.056, 0.054, elbowBone),
        armRing(-0.53, 0.066, 0.068, 0.066, elbowBone),
        armRing(-0.56, 0.05, 0.052, 0.052, elbowBone),
      ],
      PAGE_A.arm,
      { capA: true }
    );
    // gauntlet: a plated mitten, thin across the palm, with a thumb
    const handY = 0.86,
      handV = (dy: number) => (0.01 - dy) / 0.16;
    const handRing = (dy: number, w: number, front: number, back: number) =>
      loftRing(
        ring(6, handY + dy, w, front, back, { cx: armX, sq: 3 }),
        wristBone,
        handV(dy)
      );
    loft(
      body,
      [
        handRing(0.01, 0.045, 0.058, 0.05),
        handRing(-0.04, 0.044, 0.08, 0.052),
        handRing(-0.09, 0.04, 0.076, 0.048),
        handRing(-0.125, 0.033, 0.06, 0.04),
        handRing(-0.15, 0.022, 0.038, 0.026),
      ],
      PAGE_A.gaunt,
      { capA: true, capB: true }
    );
    fin(
      body,
      [armX - side * 0.015, handY - 0.045, 0.06],
      [-side * 0.25, -0.5, 1],
      0.075,
      0.022,
      0.018,
      [0, -0.01, 0],
      wristBone,
      PAGE_A.gaunt
    );
    // leg: cuisse, a knee cop, greave
    const legX = side * 0.1,
      legV = (y: number) => (0.96 - y) / 0.79;
    const legRing = (
      y: number,
      w: number,
      front: number,
      back: number,
      bone: number,
      opts: RingOptions = {}
    ) =>
      loftRing(
        ring(6, y, w, front, back, { cx: legX, ...opts }),
        bone,
        legV(y)
      );
    loft(
      body,
      [
        legRing(0.96, 0.095, 0.097, 0.1, thighBone),
        legRing(0.86, 0.106, 0.11, 0.112, thighBone),
        legRing(0.7, 0.098, 0.102, 0.1, thighBone),
        legRing(0.57, 0.084, 0.09, 0.084, thighBone),
        legRing(0.535, 0.08, 0.086, 0.08, thighBone),
        legRing(0.505, 0.084, 0.09, 0.08, kneeBone, { front: 0.026 }),
        legRing(0.47, 0.078, 0.09, 0.078, kneeBone),
        legRing(0.36, 0.078, 0.08, 0.094, kneeBone),
        legRing(0.22, 0.066, 0.07, 0.072, kneeBone),
        legRing(0.17, 0.064, 0.068, 0.068, kneeBone),
      ],
      PAGE_A.leg,
      { capA: true }
    );
    // tassets: two plates over the front of the thigh
    box(
      body,
      [legX + side * 0.012, 0.92, 0.128],
      [0.085, 0.065, 0.011],
      [-0.14, 0, side * 0.1],
      PAGE_A.tasset,
      thighBone
    );
    box(
      body,
      [legX + side * 0.02, 0.815, 0.135],
      [0.08, 0.06, 0.011],
      [-0.2, 0, side * 0.13],
      PAGE_A.tasset,
      thighBone
    );
    // sabaton: a cuff, then a pointed foot of overlapping lames
    const sabatonV = (y: number) => (0.2 - y) / 0.1;
    loft(
      body,
      [
        loftRing(
          ring(8, 0.2, 0.076, 0.084, 0.084, { cx: legX, sq: 3 }),
          ankleBone,
          sabatonV(0.2)
        ),
        loftRing(
          ring(8, 0.17, 0.074, 0.082, 0.08, { cx: legX, sq: 3 }),
          ankleBone,
          sabatonV(0.17)
        ),
        loftRing(
          ring(8, 0.1, 0.076, 0.09, 0.084, { cx: legX, sq: 3 }),
          ankleBone,
          sabatonV(0.1)
        ),
      ],
      PAGE_A.shaft,
      { capA: true }
    );
    const footV = (z: number) => (z + 0.09) / 0.33;
    loft(
      body,
      [
        loftRing(
          ringXY(8, -0.09, 0.066, 0.11, 0.0, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(-0.09)
        ),
        loftRing(
          ringXY(8, -0.045, 0.076, 0.14, -0.004, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(-0.045)
        ),
        loftRing(
          ringXY(8, 0.04, 0.082, 0.125, -0.005, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(0.04)
        ),
        loftRing(
          ringXY(8, 0.12, 0.08, 0.095, -0.005, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(0.12)
        ),
        loftRing(
          ringXY(8, 0.19, 0.066, 0.07, 0.0, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(0.19)
        ),
        loftRing(
          ringXY(8, 0.24, 0.036, 0.05, 0.012, { cx: legX }),
          ankleBone,
          footV(0.24)
        ),
      ],
      PAGE_A.foot,
      { capA: true, capB: true, shift: 0 }
    );
  }
}
