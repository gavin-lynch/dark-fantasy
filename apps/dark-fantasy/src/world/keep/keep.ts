// The keep's furniture: the cracked bell (a slow creak while it hangs silent, a
// full swing when it rings), the keep's great doors (they swing open in the
// finale, their collider removed), the beam of light that climbs from the spire
// at dawn, and Lord Corvane's ghost waiting on his throne in the great hall.
import { decay } from "@df/core/anim/feel.ts";
import * as THREE from "three";
import type { Collider } from "@dimforge/rapier3d-compat";
import { Builder } from "@df/render/mesh/builder.ts";
import type { Physics } from "@df/sim/physics.ts";
import { RAPIER } from "@df/sim/rapier.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import { makePerson, seat } from "../../actors/people/people.ts";
import { villager } from "../../content/villagers.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { HALL } from "./hall.ts";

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
    const builder = new Builder();
    builder.box(-0.1, -0.12, -0.1, 0.1, 0.0, 0.1, { tile: "iron" });
    for (const [y0, y1, r0, r1] of [
      [-0.32, -0.1, 0.16, 0.14],
      [-0.58, -0.32, 0.36, 0.24],
      [-1.25, -0.58, 0.5, 0.36],
      [-1.6, -1.25, 0.82, 0.5],
      [-1.72, -1.6, 0.88, 0.82],
    ]) {
      builder.prism(0, 0, y0, y1, r0, r1, 12, {
        tile: "bronze",
        top: false,
        uRep: 3,
        vRep: 0.4,
      });
    }
    builder.prism(0, 0, -1.7, -1.69, 0.82, 0.82, 12, {
      tile: "iron",
      top: false,
      bottom: true,
    });
    builder.prism(0, 0, -1.65, -1.3, 0.1, 0.07, 6, {
      tile: "iron",
      bottom: true,
    });
    bell.add(
      new THREE.Mesh(
        builder.geometry(),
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
    const builder = new Builder();
    builder.box(0, 0, -0.12, HALL.door, 6.0, 0.12, {
      tiles: { s: "gateLeaf", n: "gateLeaf", side: "wood" },
      uv: "cell",
      cell: 9,
      skip: ["bottom", "top"],
    });
    const leafGeo = builder.geometry(),
      leafMat = mat({
        map: level.atlas,
        tiled: true,
        amb: 0.55,
        side: THREE.DoubleSide,
      });
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * HALL.door, KEEP_Y, HALL.z1 - 0.45);
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      if (side > 0) {
        leaf.scale.x = -1;
      }
      pivot.add(leaf);
      scene.add(pivot);
      leaves.push({ pivot, s: side });
    }
  }

  let doorCol: Collider | null = phys.staticCol(
    RAPIER.ColliderDesc.cuboid(HALL.door, 3.1, 0.35).setTranslation(
      0,
      KEEP_Y + 3.1,
      HALL.z1 - 0.5
    )
  );

  // the great doors swing (the finale drives them); past a point the collider goes too
  function openDoors(progress: number) {
    if (doorCol) {
      phys.world.removeCollider(doorCol, true);
      doorCol = null;
    }
    for (const leaf of leaves) {
      leaf.pivot.rotation.y = -leaf.s * 1.75 * progress;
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
    const spot = level.npcSpots.ghost;
    const spec = villager("ghost");
    const person = makePerson(scene, spec.seed, {
      ...spec.o,
      page: spec.name,
      sunK: { value: 1 },
    });
    seat(person, { legs: -1.45, knees: 1.45, arms: [-0.5, -0.9] });
    person.root.position.set(
      spot.pos.x,
      KEEP_Y + 1.25 - 0.94 * person.scale,
      spot.pos.z
    );
    person.root.rotation.y = spot.yaw;
    person.root.traverse((obj) => {
      const mesh = obj as MatMesh;
      if (mesh.isMesh) {
        const map = mesh.material.uniforms?.map?.value;
        mesh.material = mat({
          map,
          mode: "unlit",
          blend: "add",
          color: "#8ac8ff",
          intensity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        mesh.renderOrder = 4;
      }
    });
    person.root.visible = false;
    ghost = {
      p: person,
      name: "LORD CORVANE",
      home: spot.yaw,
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
    update(dt: number, t: number) {
      bell.rotation.x = Math.sin(t * 0.7) * 0.025 + bellAmp * Math.sin(t * 2.6);
      bellAmp = decay(bellAmp, 0.035, dt);
    },
  };
}
