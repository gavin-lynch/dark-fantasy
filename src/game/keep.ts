// The keep's furniture: the cracked bell (a slow creak while it hangs silent, a
// full swing when it rings), the keep's great doors (they swing open in the
// finale, their collider removed), the beam of light that climbs from the spire
// at dawn, and Lord Corvane's ghost waiting on his throne in the great hall.
import * as THREE from "three";
import { mat } from "../engine/ps1.ts";
import { Builder } from "./level.ts";
import { CY, HALL } from "./level.ts";
import { RAPIER } from "../engine/physics.ts";
import { makePerson, seat } from "./people.ts";
import type { Physics } from "../engine/physics.ts";

export interface GhostNpc {
  p: ReturnType<typeof makePerson>;
  name: string;
  home: number;
  face: boolean;
  hidden?: boolean;
  lines: string[];
}

/** Everything in main.ts the keep needs, passed in explicitly. */
export interface KeepDeps {
  scene: THREE.Scene;
  level: {
    bell: THREE.Vector3;
    atlas: THREE.Texture;
    npcSpots: { ghost: { pos: THREE.Vector3; yaw: number } };
  };
  phys: Physics;
  npcs: GhostNpc[];
}

export function createKeep(deps: KeepDeps) {
  const { scene, level, phys, npcs } = deps;

  const bell = new THREE.Group();
  bell.position.copy(level.bell);
  scene.add(bell);
  let bellAmp = 0;
  {
    const B = new Builder();
    B.box(-0.1, -0.12, -0.1, 0.1, 0.0, 0.1, { tile: "iron" });
    for (const [y0, y1, r0, r1] of [
      [-0.32, -0.1, 0.16, 0.14],
      [-0.58, -0.32, 0.36, 0.24],
      [-1.25, -0.58, 0.5, 0.36],
      [-1.6, -1.25, 0.82, 0.5],
      [-1.72, -1.6, 0.88, 0.82],
    ]) {
      B.prism(0, 0, y0, y1, r0, r1, 12, {
        tile: "bronze",
        top: false,
        uRep: 3,
        vRep: 0.4,
      });
    }
    B.prism(0, 0, -1.7, -1.69, 0.82, 0.82, 12, {
      tile: "iron",
      top: false,
      bottom: true,
    });
    B.prism(0, 0, -1.65, -1.3, 0.1, 0.07, 6, { tile: "iron", bottom: true });
    bell.add(
      new THREE.Mesh(
        B.geometry(),
        mat({
          map: level.atlas,
          tiled: true,
          amb: 0.55,
          side: THREE.DoubleSide,
        })
      )
    );
  }

  const leaves: { pivot: THREE.Group; s: number }[] = [];
  {
    const B = new Builder();
    B.box(0, 0, -0.12, HALL.door, 6.0, 0.12, {
      tiles: { s: "gateLeaf", n: "gateLeaf", side: "wood" },
      uv: "cell",
      cell: 9,
      skip: ["bottom", "top"],
    });
    const g = B.geometry(),
      m = mat({
        map: level.atlas,
        tiled: true,
        amb: 0.55,
        side: THREE.DoubleSide,
      });
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * HALL.door, CY, HALL.z1 - 0.45);
      const leaf = new THREE.Mesh(g, m);
      if (s > 0) {
        leaf.scale.x = -1;
      }
      pivot.add(leaf);
      scene.add(pivot);
      leaves.push({ pivot, s });
    }
  }

  let doorCol = phys.staticCol(
    RAPIER.ColliderDesc.cuboid(HALL.door, 3.1, 0.35).setTranslation(
      0,
      CY + 3.1,
      HALL.z1 - 0.5
    )
  );

  // the great doors swing (the finale drives them); past a point the collider goes too
  function openDoors(k: number) {
    if (doorCol) {
      phys.world.removeCollider(doorCol, true);
      doorCol = null;
    }
    for (const l of leaves) {
      l.pivot.rotation.y = -l.s * 1.75 * k;
    }
  }

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 1.3, 160, 8, 1, true),
    mat({
      color: "#ffe8a8",
      mode: "unlit",
      blend: "add",
      fog: false,
      side: THREE.DoubleSide,
      depthWrite: false,
      intensity: 0.7,
    })
  );
  beam.visible = false;
  beam.renderOrder = 5;
  scene.add(beam);

  let ghost: GhostNpc;
  {
    const g = level.npcSpots.ghost;
    const p = makePerson(scene, 13, {
      outfit: "robe",
      hood: false,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.5,
      look: {
        glasses: false,
        stubble: false,
        hair: "#e8ecf4",
        skin: "#dce6f4",
        necklace: false,
        watch: false,
      },
      sunK: { value: 1 },
    });
    seat(p, { legs: -1.45, knees: 1.45, arms: [-0.5, -0.9] });
    p.root.position.set(g.pos.x, CY + 1.25 - 0.94 * p.scale, g.pos.z);
    p.root.rotation.y = g.yaw;
    p.root.traverse((o) => {
      if (o.isMesh) {
        const map = o.material.uniforms?.map?.value;
        o.material = mat({
          map,
          mode: "unlit",
          blend: "add",
          color: "#8ac8ff",
          intensity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        o.renderOrder = 4;
      }
    });
    p.root.visible = false;
    ghost = {
      p,
      name: "LORD CORVANE",
      home: g.yaw,
      face: false,
      hidden: true,
      lines: [
        "You rang them. After all this time... you rang the bells.",
        "I am Corvane, last lord of Blackspire. When the dark came I barred my doors and rang the bells until they cracked, and the dusk swallowed us all.",
        "Each skull you gathered was one of my people, lost in the long night. Now their spirits rest, and the sun remembers Hollowmere.",
        "The keep is open, Sir Aldric, and the valley is yours to guard. Thank you.",
      ],
    };
    npcs.push(ghost);
  }

  return {
    bell,
    beam,
    ghost,
    /** the finale rings the bell */
    ringBell() {
      bellAmp = 0.6;
    },
    removeDoorCollider() {
      if (doorCol) {
        phys.world.removeCollider(doorCol, true);
        doorCol = null;
      }
    },
    /** the great doors swinging, 0 to 1 */
    openDoors,
    /** the bell: a slow creak while it hangs silent, a full swing when it rings */
    update(dt, t) {
      bell.rotation.x = Math.sin(t * 0.7) * 0.025 + bellAmp * Math.sin(t * 2.6);
      bellAmp = Math.max(0, bellAmp - dt * 0.035);
    },
  };
}
