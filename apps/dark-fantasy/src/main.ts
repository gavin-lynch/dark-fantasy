// Hollowmere: a small dark-fantasy PS1-style game. A knight in a village stuck in endless dusk under Blackspire
// Keep: run, jump, climb, swim, and gather the fifteen soul shards.

import type { MatMesh } from "@df/render/material/material.ts";
import { Frame } from "@df/render/material/frame.ts";
import { mat } from "@df/render/material/material.ts";
import { uniforms } from "@df/render/material/uniforms.ts";
import { features } from "@df/render/material/context.ts";
import { setFog } from "@df/render/material/context.ts";
import { setLight } from "@df/render/material/context.ts";
import { spriteTex } from "@df/render/texture/textures.ts";
import { nearest } from "@df/core/volumes/volumes.ts";
import { applyEnv } from "@df/runtime/env/env.ts";
import * as THREE from "three";
import { talkStep } from "./dialog-runtime.ts";
import type { PartToggle } from "./hud-screens.ts";
import { HollowmereHud } from "./hud-screens.ts";
import { buildLevel, CY, WATER_Y } from "./level.ts";
import { pickLook } from "./look.ts";
import {
  animate as animatePerson,
  makePerson,
  seat,
  villager,
} from "./people.ts";
import type { PlayerEvent, StepInput } from "./player.ts";
import { Player } from "./player.ts";
import type { ChaseInput } from "./policies/camera.ts";
import { createFollowCam } from "./policies/camera.ts";
import { DUSK_ENV } from "./policies/climate.ts";
import { HOLLOWMERE_FEEL } from "./policies/feel.ts";
import { hollowmereFx } from "./policies/fx.ts";
import type { KnightInput } from "./policies/input.ts";
import { HOLLOWMERE_INPUT, knightInput } from "./policies/input.ts";
import { Sfx } from "./sfx.ts";
import { FOG_COLOR } from "./texture-painters.ts";

import { initPhysics, RAPIER, GROUP, groups } from "@df/sim/rapier.ts";
import { waveY } from "@df/sim/water.ts";
import { Physics } from "@df/sim/physics.ts";

import { Banner } from "@df/runtime/props/banner.ts";
import { EventRouter } from "@df/core/time/events.ts";
import { createInput } from "@df/runtime/input/input.ts";
import { damp, wrapA } from "@df/core/math/scalar.ts";
import type { Waypoint } from "@df/core/motion/paths.ts";
import { Waypath } from "@df/core/motion/paths.ts";
import { Scheduler } from "@df/core/time/scheduler.ts";
import { Feedback } from "@df/runtime/fx/feedback.ts";
import { createFx } from "@df/runtime/fx/particles.ts";
import { createRooms } from "@df/runtime/rooms/rooms.ts";
import type { SwordHitEvent } from "./sword.ts";
import { createSword, HIT_COL } from "./sword.ts";
import { createAmbient } from "./ambient.ts";
import { bannerTexture } from "./banner-art.ts";
import { createBloom } from "./crystal.ts";
import { SCRIPTS } from "./dialogue.ts";
import type { EnemyEvent, Foe } from "./enemies.ts";
import { Enemies } from "./enemies.ts";
import { buildFar } from "./far.ts";
import { createFinale } from "./finale.ts";
import { Fish } from "./fish.ts";
import { gemGeometry } from "./gem.ts";
import { createKeep } from "./keep.ts";
import { KNIGHT } from "./knight.ts";
import { ATTACKS } from "./knight-clips.ts";
import { HOLLOWMERE } from "./level-spec.ts";
import { createSkulls } from "./skulls.ts";
import type { TreeEvent, TreeItem } from "./trees.ts";
import { Trees } from "./trees.ts";
import { HollowmereProps } from "./props.ts";
import type { FoeEntry, GameState, Npc } from "./types.ts";

interface FogTail {
  a: number;
  near: number;
  far: number;
}
type FogArgs = [string, number, number, FogTail | null];
type Person = Npc["p"];
/** Osric: a villager who always carries his staff and its flare, and remembers his last heal */
type Wizard = Npc & Required<Pick<Npc, "staff" | "flare" | "healT">>;
/** the controls the knight steps with: the read input, or NONE while he can't act */
type Controls = Omit<KnightInput, "start" | "shoulder">;
interface Ember {
  g: THREE.Group;
  base: THREE.Vector3;
  t: number;
  /** set once the ember has started flying to the knight */
  pull?: { t: number; p: THREE.Vector3; v: THREE.Vector3 };
}

await initPhysics();

const params = new URLSearchParams(location.search);
// ?gpu=tsl boots the valley through lopoly's TSL backend on native
// WebGPU (roadmap item 11); the door lives in render/material/context.ts, where the
// context mints — absent or gpu=gl is the classic WebGL path
// this title's picture: ?look= picks a named Look; absent/unknown → hollowmere
const look = pickLook(params.get("look"));
const canvas = document.querySelector<HTMLCanvasElement>("#c");
if (!canvas) {
  throw new Error("main: index.html has no #c canvas");
}
const frame = new Frame(canvas, look);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, 4 / 3, 0.15, 1600);

// the GTE lights for everything that moves: the moon, a violet fill from the south, a little warm bounce
applyEnv(DUSK_ENV);
setLight(2, new THREE.Vector3(0, -1, 0), new THREE.Color("#8a5a3a"), 0.16);
// a near depth cue, then a long thin tail so the far lands fade in layers out to the horizon
// — the shape comes from the look; the colour is the valley's weather
const FOG: FogArgs = [FOG_COLOR, look.fog.near, look.fog.far, look.fog.tail];
setFog(...FOG);

// ?lvl=code forces the old path: the builders paint the static layer and
// the compiled files are never fetched (the debug switch for telling a
// file-side artefact from an engine-side one)
const level = await buildLevel(
  scene,
  HOLLOWMERE,
  params.get("lvl") === "code" ? "never" : "auto"
);
const { world } = level;
const far = buildFar(scene, level); // the lands beyond the valley, out to the horizon
const sfx = new Sfx();
const hud = new HollowmereHud();
// the camera's fov is always set as it would be for a 4:3 picture; a taller picture (a phone held upright) keeps the
// same view across and widens the vertical angle to match, so it sees more above and below (applied in render())
const vfov = (fov: number) =>
  frame.aspect >= 4 / 3 - 1e-3
    ? fov
    : (2 *
        Math.atan((Math.tan((fov * Math.PI) / 360) * (4 / 3)) / frame.aspect) *
        180) /
      Math.PI;
document.fonts
  ?.load('8px "Press Start 2P"')
  .then(() => hud.clearCache())
  .catch(() => {
    /* no-op */
  });

// the hit-feel numbers (hit-stop, shake, the HUD flashes) live in one system
const feedback = new Feedback(HOLLOWMERE_FEEL);

// ---------- skulls (the collectables) and the particle bits ----------
// the particles run on kit/fx.ts with Hollowmere's sprays (policies/fx.ts), the skulls in skulls.ts
const gemGeo = gemGeometry();
const { fx, updateBits } = createFx({ scene, geo: gemGeo });
const { burst, splash, dust } = hollowmereFx(fx, WATER_Y);
const skulls = createSkulls({
  feedback,
  scene,
  world,
  level,
  sfx,
  gemGeo,
  burst,
  onAllGems: () => finale.startFinale(),
});
const { gems, GEM_COLS, update: updateSkulls, returnSkulls } = skulls;

// ---------- villagers ----------
const npcs: Npc[] = [];
const placeAt = <T extends THREE.Object3D>(
  mesh: T,
  x: number,
  y: number,
  z: number
) => {
  mesh.position.set(x, y, z);
  return mesh;
};
const sunAt = (pos: THREE.Vector3) => ({
  value: world.sunlit([pos.x, pos.y + 1.4, pos.z]) ? 1 : 0.2,
});
{
  const spot = level.npcSpots.baker;
  const spec = villager("baker");
  const person = makePerson(scene, spec.seed, {
    ...spec.o,
    page: spec.name,
    sunK: sunAt(spot.pos),
  });
  person.root.position.copy(spot.pos);
  person.root.rotation.y = spot.yaw;
  npcs.push({
    p: person,
    name: "MIRA THE BAKER",
    ...SCRIPTS["MIRA THE BAKER"],
    home: spot.yaw,
    face: true,
  });
}
{
  const spot = level.npcSpots.fisher;
  const spec = villager("fisher");
  const person = makePerson(scene, spec.seed, {
    ...spec.o,
    page: spec.name,
    sunK: { value: 1 },
  });
  seat(person, { legs: -1.4, knees: 1.5, arms: [-1.0, -0.5] });
  person.root.position.set(
    spot.pos.x + 0.05,
    spot.pos.y + 0.12 - 0.94 * person.scale,
    spot.pos.z
  );
  person.root.rotation.y = spot.yaw;
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.022, 2.6, 4),
    mat({ color: "#4a3424", amb: 0.4 })
  );
  rod.position.set(0, 2.0, 1.6);
  rod.rotation.x = 0.95;
  person.root.add(rod);
  person.root.updateMatrixWorld(true);
  const tip = person.root.localToWorld(
    new THREE.Vector3(0, 2.0 + Math.cos(0.95) * 1.3, 1.6 + Math.sin(0.95) * 1.3)
  );
  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    tip,
    new THREE.Vector3(tip.x + 0.3, WATER_Y, tip.z),
  ]);
  scene.add(new THREE.Line(lineGeo, mat({ color: "#a8b0c0", unlit: true })));
  const tamRod = { rod, lg: lineGeo, p: person };
  world.cyl(spot.pos.x - 0.1, spot.pos.z, 0.38, spot.pos.y, spot.pos.y + 1.0, {
    cast: false,
  });
  npcs.push({
    p: person,
    name: "OLD TAM",
    ...SCRIPTS["OLD TAM"],
    home: spot.yaw,
    face: false,
    rod: tamRod,
  });
}
{
  const spot = level.npcSpots.digger;
  const spec = villager("digger");
  const person = makePerson(scene, spec.seed, {
    ...spec.o,
    page: spec.name,
    sunK: sunAt(spot.pos),
  });
  person.root.position.copy(spot.pos);
  person.root.rotation.y = spot.yaw;
  // his spade in his right hand, upright like a staff (the arm holds still; the spade turns against it to stand straight)
  person.fixed.arm0 = [-0.32, -0.6];
  const spade = new THREE.Group();
  spade.rotation.x = 0.92;
  spade.position.set(
    0,
    -0.32 - 0.98 * Math.cos(0.92),
    0.03 - 0.98 * Math.sin(0.92)
  );
  person.arms[0][1].add(spade);
  const haft = mat({ color: "#5a4028", amb: 0.4 }),
    iron = mat({ color: "#6a6a76", amb: 0.45 });
  spade.add(
    placeAt(
      new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.28, 5), haft),
      0,
      0.78,
      0
    )
  );
  spade.add(
    placeAt(
      new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), haft),
      0,
      1.42,
      0
    )
  ); // the T-grip
  spade.add(
    placeAt(
      new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.025), iron),
      0,
      0.06,
      0
    )
  );
  spade.add(
    placeAt(
      new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.035), iron),
      0,
      0.24,
      0
    )
  ); // the socket
  npcs.push({
    p: person,
    name: "BRAM THE DIGGER",
    ...SCRIPTS["BRAM THE DIGGER"],
    home: spot.yaw,
    face: true,
  });
}
{
  const spot = level.npcSpots.warden;
  const spec = villager("warden");
  const person = makePerson(scene, spec.seed, {
    ...spec.o,
    page: spec.name,
    sunK: sunAt(spot.pos),
  });
  person.root.position.copy(spot.pos);
  person.root.rotation.y = spot.yaw;
  const spear = new THREE.Group();
  spear.position.set(0.34, 0, 0.12);
  person.root.add(spear);
  spear.add(
    placeAt(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 2.3, 4),
        mat({ color: "#3a2a1e", amb: 0.4 })
      ),
      0,
      1.15,
      0
    )
  );
  spear.add(
    placeAt(
      new THREE.Mesh(
        new THREE.ConeGeometry(0.05, 0.3, 4),
        mat({ color: "#9a9aa6", amb: 0.5 })
      ),
      0,
      2.42,
      0
    )
  );
  npcs.push({
    p: person,
    name: "THE LAST WARDEN",
    ...SCRIPTS["THE LAST WARDEN"],
    home: spot.yaw,
    face: true,
  });
}

// ---------- physics: the props, the hanging signs, the rope bridge and the boat ----------
// ---------- Osric the Stargazer, practising his magic out on the landing before his tower's door (tower.js) ----------
const { tower } = level;
const wizard = (() => {
  const stand = tower.osric;
  const spec = villager("wizard");
  const person = makePerson(scene, spec.seed, {
    ...spec.o,
    page: spec.name,
    sunK: { value: 0.25 },
  });
  person.root.position.copy(stand);
  person.root.rotation.y = Math.PI; // facing up the bridge
  // his staff, gnarled, a crystal in its crown
  const staff = new THREE.Group();
  staff.rotation.x = 0.4;
  staff.position.set(0, -0.3, 0.05);
  person.arms[0][1].add(staff);
  staff.add(
    placeAt(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.035, 1.9, 5),
        mat({ color: "#6a4a2a", amb: 0.5 })
      ),
      0,
      0.25,
      0
    )
  );
  for (const [x, y, tilt] of [
    [0.05, 1.12, -0.6],
    [-0.05, 1.15, 0.6],
  ]) {
    const twig = placeAt(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.18, 0.02),
        mat({ color: "#5a3a20", amb: 0.5 })
      ),
      x,
      y,
      0
    );
    twig.rotation.z = tilt;
    staff.add(twig);
  } // the crown's twisted prongs
  const gem = placeAt(
    new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0).scale(1, 1.6, 1),
      mat({ color: "#b0e8ff", mode: "unlit", intensity: 1.3 })
    ),
    0,
    1.3,
    0
  );
  staff.add(gem);
  const flare = placeAt(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.2, 0),
      mat({
        color: "#8ad0ff",
        mode: "unlit",
        blend: "add",
        intensity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    0,
    1.3,
    0
  );
  flare.renderOrder = 3;
  staff.add(flare);
  world.cyl(stand.x, stand.z, 0.4, stand.y, stand.y + 1.9, { cast: false });
  const osric: Wizard = {
    p: person,
    name: "OSRIC THE STARGAZER",
    ...SCRIPTS["OSRIC THE STARGAZER"],
    home: Math.PI,
    face: true,
    wizard: true,
    staff,
    flare,
    healT: -99,
  };
  osric.onTalk = () => {
    if (state.t - osric.healT > 30) {
      osric.healT = state.t;
      player.hp = player.maxHp;
      feedback.flash("heal", 1);
      sfx.spell();
      fx(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), "#b8a0ff", 18, {
        speed: 2,
        up: 3,
        size: 0.1,
        life: 0.9,
        grav: -2,
      });
    }
  };
  npcs.push(osric);
  return osric;
})();
// his magic: the rune circle, three orbiting orbs, books afloat, the orrery, the cauldron's glow, potions, the crystal
// ball, candles under the ceiling, the crystals and round windows outside, the moon on the vane
const magic = (() => {
  const add = <T extends THREE.Object3D>(mesh: T, order = 3) => {
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  const glow = (col: string, intensity = 0.5) =>
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  // the rune circle: the paint lives with the other painters (sprite
  // "rune" — baked by the texture tool, painted as a fallback)
  const runeTex = spriteTex("rune");
  const stand = tower.osric,
    inside = tower.centre;
  const rune = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2),
      mat({
        map: runeTex,
        mode: "unlit",
        side: THREE.DoubleSide,
        alphaTest: 0.5,
        decal: 2,
      })
    )
  );
  rune.position.set(stand.x, stand.y + 0.06, stand.z);
  const orbs = ["#7af0ff", "#ff70d8", "#ffd060"].map((col) => {
    const orb = new THREE.Group();
    orb.add(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.07, 0),
        mat({ color: col, mode: "unlit", intensity: 1.4 })
      )
    );
    orb.add(
      new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), glow(col, 0.45))
    );
    add(orb);
    return orb;
  });
  const bookCols = ["#8a2a2a", "#2a4a8a", "#2a6a3a"],
    books = bookCols.map((col) => {
      const book = new THREE.Group(),
        cover = mat({ color: col, amb: 0.6 }),
        page = mat({ color: "#f0e8d0", amb: 0.7 });
      for (const side of [-1, 1]) {
        const half = new THREE.Group();
        half.rotation.z = side * 0.35;
        book.add(half);
        half.add(
          placeAt(
            new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.015, 0.24), cover),
            side * 0.085,
            0,
            0
          )
        );
        half.add(
          placeAt(
            new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.22), page),
            side * 0.08,
            0.016,
            0
          )
        );
      }
      add(book, 0);
      return book;
    });
  // the orrery: a sun, three brass rings with their worlds, hung from the ceiling
  const orr = new THREE.Group();
  orr.position.copy(tower.orrery);
  orr.scale.setScalar(0.62);
  add(orr, 0);
  orr.add(
    placeAt(
      new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.02,
          0.02,
          (tower.Y1 - tower.orrery.y) / 0.62,
          4
        ),
        mat({ color: "#c8a040", amb: 0.6 })
      ),
      0,
      (tower.Y1 - tower.orrery.y) / 0.62 / 2,
      0
    )
  );
  orr.add(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.13, 0),
      mat({ color: "#ffd070", mode: "unlit", intensity: 1.3 })
    )
  );
  orr.add(
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), glow("#ffb040", 0.35))
  );
  const rings = (
    [
      [0.45, "#7ab0ff", 0.6],
      [0.7, "#ff8a5a", -0.4],
      [0.95, "#9aff9a", 0.25],
    ] as [number, string, number][]
  ).map(([radius, col, speed], i) => {
    const ring = new THREE.Group();
    ring.rotation.x = 0.35 * (i - 1);
    ring.rotation.z = 0.2 * i;
    orr.add(ring);
    ring.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.012, 3, 20).rotateX(Math.PI / 2),
        mat({ color: "#d0a848", amb: 0.6 })
      )
    );
    const planet = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.06 + i * 0.015, 0),
      mat({ color: col, amb: 0.8, intensity: 1.2 })
    );
    planet.position.x = radius;
    ring.add(planet);
    return { g: ring, sp: speed };
  });
  const cauldron = add(
    new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 10).rotateX(-Math.PI / 2),
      glow("#60ff80", 0.7)
    )
  );
  cauldron.position.copy(tower.cauldron);
  const ball = new THREE.Group();
  ball.position.copy(tower.ball);
  add(ball);
  ball.add(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.17, 1),
      mat({ color: "#c8e8ff", mode: "unlit", intensity: 1.0 })
    )
  );
  const ballGlow = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 0),
    glow("#6aa8ff", 0.4)
  );
  ball.add(ballGlow);
  const potCols = ["#ff4a8a", "#4affa0", "#7a8aff", "#ffb040", "#c060ff"];
  const bottles = tower.bottles.map((slot, i) => {
    const col = potCols[i % potCols.length],
      bottle = new THREE.Group();
    bottle.position.set(...slot);
    bottle.add(
      placeAt(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6),
          mat({ color: col, mode: "unlit", intensity: 1.1 })
        ),
        0,
        0.08,
        0
      )
    );
    bottle.add(
      placeAt(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.022, 0.07, 4),
          mat({ color: "#d8d0c0", amb: 0.6 })
        ),
        0,
        0.19,
        0
      )
    );
    bottle.add(
      placeAt(
        new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), glow(col, 0.25)),
        0,
        0.08,
        0
      )
    );
    add(bottle);
    return bottle;
  });
  const candles = [0, 1, 2, 3, 4].map((_k) => {
    const candle = new THREE.Group();
    candle.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5),
        mat({ color: "#f0e8d8", amb: 0.8 })
      )
    );
    candle.add(
      placeAt(
        new THREE.Mesh(
          new THREE.OctahedronGeometry(0.04, 0).scale(1, 1.8, 1),
          mat({ color: "#ffd080", mode: "unlit", intensity: 1.4 })
        ),
        0,
        0.14,
        0
      )
    );
    candle.add(
      placeAt(
        new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.11, 0),
          glow("#ffa040", 0.35)
        ),
        0,
        0.14,
        0
      )
    );
    add(candle);
    return candle;
  });
  const crystals = tower.crystals.flatMap(([x, y, z, yaw], i) =>
    [0, 1, 2].map((shard) => {
      const col = i % 2 ? "#ff7ae0" : "#7af0ff",
        crystal = new THREE.Group();
      crystal.position.set(
        x + Math.cos(yaw + shard * 2.1) * 0.22,
        y,
        z + Math.sin(yaw + shard * 2.1) * 0.22
      );
      crystal.rotation.set((shard - 1) * 0.35, yaw, (shard - 1) * 0.25);
      const size = 0.6 + shard * 0.25;
      crystal.add(
        placeAt(
          new THREE.Mesh(
            new THREE.OctahedronGeometry(0.15 * size, 0).scale(1, 3, 1),
            mat({ color: col, mode: "unlit", intensity: 1.1 })
          ),
          0,
          0.3 * size,
          0
        )
      );
      const halo = placeAt(
        new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.35 * size, 0),
          glow(col, 0.22)
        ),
        0,
        0.3 * size,
        0
      );
      crystal.add(halo);
      add(crystal);
      return { g: crystal, h: halo, ph: i + shard };
    })
  );
  for (const [i, windowSpot] of tower.windows.entries()) {
    const windowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 10),
      mat({
        color: ["#c080ff", "#70e0ff", "#ff80c0", "#ffd070"][i],
        mode: "unlit",
        intensity: 1.15,
        side: THREE.DoubleSide,
      })
    );
    windowMesh.position.copy(windowSpot.p);
    windowMesh.lookAt(windowSpot.p.clone().add(windowSpot.n));
    add(windowMesh, 0);
  }
  const moon = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.07, 3, 10, Math.PI * 1.2),
    mat({
      color: "#ffe080",
      mode: "unlit",
      intensity: 1.2,
      side: THREE.DoubleSide,
    })
  );
  moon.position.copy(tower.vane);
  add(moon, 0);
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    mat({ color: "#fff2b0", mode: "unlit", intensity: 1.4 })
  );
  star.position.copy(tower.doorStar);
  add(star, 0);
  const starGlow = add(
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), glow("#ffe090", 0.3))
  );
  starGlow.position.copy(tower.doorStar);
  let spellT = 3,
    flash = 0;
  // the three orbs and the books circle the wizard
  const circleOrbs = (time: number, speed: number) => {
    orbs.forEach((orb, i) => {
      const angle = time * speed + i * 2.094;
      orb.position.set(
        stand.x + Math.cos(angle) * 0.95,
        stand.y + 1.45 + Math.sin(time * 2 + i) * 0.25,
        stand.z + Math.sin(angle) * 0.95
      );
      if (Math.random() < 0.15) {
        fx(orb.position.clone(), ["#7af0ff", "#ff70d8", "#ffd060"][i], 1, {
          speed: 0.2,
          up: 0.3,
          size: 0.05,
          life: 0.5,
          grav: -0.5,
        });
      }
    });
    books.forEach((book, i) => {
      const angle = time * 0.35 + i * 2.094;
      book.position.set(
        stand.x + Math.cos(angle) * 1.7,
        stand.y + 1.8 + Math.sin(time * 1.1 + i * 2) * 0.25,
        stand.z + Math.sin(angle) * 1.7
      );
      book.rotation.y = -angle;
      book.children.forEach((half, k) => {
        half.rotation.z = (k ? 1 : -1) * (0.3 + 0.2 * Math.sin(time * 3 + i));
      });
    });
  };
  const castSpell = (dt: number, talking: boolean) => {
    // the spell: every few seconds (unless he's talking to you): the staff flares, sparks spiral up, a chime
    flash = Math.max(0, flash - dt * 1.6);
    if (!talking) {
      spellT -= dt;
      if (spellT < 0) {
        spellT = 5 + Math.random() * 3;
        flash = 1;
        const top = stand.clone().add(new THREE.Vector3(0, 2.2, 0));
        fx(top, "#b8a0ff", 16, {
          speed: 1.8,
          up: 3.2,
          size: 0.09,
          life: 1.0,
          grav: -1.5,
        });
        fx(top, "#7af0ff", 10, {
          speed: 1.2,
          up: 4,
          size: 0.07,
          life: 1.2,
          grav: -2,
        });
        if (player.pos.distanceTo(stand) < 16) {
          sfx.spell();
        }
      }
    }
  };
  return {
    update(dt: number, time: number, talking: boolean) {
      const near = player.pos.distanceTo(stand) < 40;
      if (!near) {
        return;
      }
      rune.rotation.y += dt * 0.25;
      rune.material.uniforms.uColor.value
        .set(1, 1, 1)
        .multiplyScalar(0.88 + 0.12 * Math.sin(time * 2.1) + flash * 0.6);
      const speed = talking ? 0.6 : 1.3 + flash * 3;
      circleOrbs(time, speed);
      orr.rotation.y += dt * 0.2;
      for (const ring of rings) {
        ring.g.rotation.y += dt * ring.sp;
      }
      cauldron.material.uniforms.uColor.value
        .set(0.38, 1, 0.5)
        .multiplyScalar(
          0.55 + 0.2 * Math.sin(time * 5.3) * Math.sin(time * 2.1)
        );
      if (Math.random() < 0.25) {
        fx(
          tower.cauldron
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 0.6,
                0.02,
                (Math.random() - 0.5) * 0.6
              )
            ),
          "#80ff90",
          1,
          { speed: 0.1, up: 0.8, size: 0.06, life: 0.6, grav: -1 }
        );
      }
      ballGlow.scale.setScalar(1 + 0.15 * Math.sin(time * 2.7));
      bottles.forEach((bottle, i) => {
        bottle.children[2].scale.setScalar(1 + 0.25 * Math.sin(time * 2 + i));
      });
      candles.forEach((candle, k) => {
        const a = time * 0.18 + k * 1.2566;
        candle.position.set(
          inside.x + Math.cos(a) * 2.5,
          tower.Y1 - 1.0 + Math.sin(time * 1.3 + k) * 0.12,
          inside.z + Math.sin(a) * 2.5
        );
      });
      for (const crystal of crystals) {
        crystal.h.scale.setScalar(1 + 0.2 * Math.sin(time * 1.7 + crystal.ph));
      }
      starGlow.scale.setScalar(1 + 0.2 * Math.sin(time * 2.3));
      star.rotation.y += dt;
      {
        const vis = uniforms.uFade.value[tower.room.ids.n] < 0.4; // gone with the door's wall when the camera looks in past it
        star.visible = vis;
        starGlow.visible = vis;
      }
      moon.rotation.y = Math.sin(time * 0.3) * 0.4;
      castSpell(dt, talking);
      wizard.flare.scale.setScalar(1 + flash * 2.2 + 0.1 * Math.sin(time * 6));
      // a slow stream of glowing motes rising off the crooked tip of the roof, seen from across the terrace
      if (Math.random() < 0.18) {
        fx(
          tower.vane
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 0.6,
                0.2,
                (Math.random() - 0.5) * 0.6
              )
            ),
          Math.random() < 0.5 ? "#c8a0ff" : "#90e8ff",
          1,
          { speed: 0.25, up: 0.9, size: 0.14, life: 2.6, grav: -0.25 }
        );
      }
    },
  };
})();

const phys = new Physics(world, scene, sfx);
const props = new HollowmereProps(phys, level.atlas);
for (const prop of level.props) {
  if (prop.kind === "crate") {
    props.crate(prop.x, prop.y, prop.z, prop.s ?? 1, { mass: prop.mass });
  } else if (prop.kind === "barrel") {
    props.barrel(prop.x, prop.y, prop.z);
  } else if (prop.kind === "pot") {
    props.pot(prop.x, prop.y, prop.z);
  } else if (prop.kind === "ball") {
    props.ball(prop.x, prop.y, prop.z, prop.r, {
      tile: prop.tile,
      mass: prop.mass,
      restitution: prop.restitution,
    });
  } else if (prop.kind === "loaf") {
    props.loaf(prop.x, prop.y, prop.z);
  } else if (prop.kind === "stool") {
    props.stool(prop.x, prop.y, prop.z);
  } else if (prop.kind === "chair") {
    props.chair(prop.x, prop.y, prop.z, prop.rot ?? undefined);
  } else if (prop.kind === "cup") {
    props.cup(prop.x, prop.y, prop.z);
  } else if (prop.kind === "sack") {
    props.sack(prop.x, prop.y, prop.z);
  } else if (prop.kind === "pumpkin") {
    props.pumpkin(prop.x, prop.y, prop.z, prop.s ?? 1);
  } else if (prop.kind === "urn") {
    props.urn(prop.x, prop.y, prop.z);
  }
}
for (const room of level.rooms) {
  for (const door of room.doors) {
    if (!door.noPhys) {
      props.door(door);
    }
  }
}
for (const sign of level.signs) {
  props.sign(sign.pivot, sign.tile);
}
const boat = props.boat(level.boatGeo, level.boat.pos, level.boat.moor);
phys.onSplash = (pos) => splash(pos, 6);
phys.onBreak = (pos, kind) => {
  if (kind === "sack") {
    fx(new THREE.Vector3(pos.x, pos.y + 0.2, pos.z), "#f4f0e4", 16, {
      speed: 1.6,
      up: 1.4,
      size: 0.22,
      life: 0.9,
      add: false,
      grav: 1,
    }); // a puff of flour
  } else if (kind === "pumpkin") {
    fx(new THREE.Vector3(pos.x, pos.y, pos.z), "#f08a2a", 10, {
      speed: 2.4,
      up: 2.5,
      size: 0.12,
      life: 0.6,
      add: false,
      grav: 10,
    });
  } else {
    dust(pos);
  }
  if (Math.random() < 0.2) {
    spawnEmber(pos);
  }
};
// the gem in the boat rides with it
{
  const boatPos = boat.body.translation(),
    gem = gems.reduce((closest, other) =>
      other.base.distanceTo(
        new THREE.Vector3(boatPos.x, boatPos.y, boatPos.z)
      ) <
      closest.base.distanceTo(
        new THREE.Vector3(boatPos.x, boatPos.y, boatPos.z)
      )
        ? other
        : closest
    );
  gem.follow = {
    body: boat.body,
    local: gem.base
      .clone()
      .sub(new THREE.Vector3(boatPos.x, boatPos.y, boatPos.z)),
  };
}
const player = new Player(
  scene,
  world,
  phys,
  level.atlas,
  level.spawn,
  level.spawnYaw,
  sfx,
  KNIGHT
);
const cam = createFollowCam(camera, world);

// ---------- villagers stroll a little ----------
// Between a few spots each, pausing a while (some turning to face their stall or the stair); they stop and turn
// to you when you come near. They're moving capsules, so you bump into them rather than walk through.
const WALKS: Record<string, Waypoint[]> = {
  "MIRA THE BAKER": [
    { x: -7.0, z: -7.2, face: 0, wait: 6 },
    { x: -9.8, z: -8.4 },
    { x: -10.0, z: -3.6, face: 0.5, wait: 3 },
    { x: -9.8, z: -8.4 },
    { x: -4.0, z: -9.2, face: 2.6, wait: 2.5 },
  ],
  "BRAM THE DIGGER": [
    { x: -29.0, z: -10.6, face: 1.97, wait: 5 },
    { x: -29.4, z: -8.0 },
    { x: -32.6, z: -8.0, face: -1.4, wait: 4 },
    { x: -29.4, z: -8.0 },
    { x: -28.2, z: -5.2, face: 0.6, wait: 3 },
  ],
  "THE LAST WARDEN": [
    { x: 3.0, z: -55.6, face: 0, wait: 5 },
    { x: -3.0, z: -55.6, face: 0, wait: 5 },
  ],
};
for (const npc of npcs) {
  const pts = WALKS[npc.name];
  if (!pts) {
    continue;
  }
  const pos = npc.p.root.position;
  npc.walk = new Waypath(pts);
  npc.body = phys.world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      pos.x,
      pos.y + 0.9,
      pos.z
    )
  );
  phys.world.createCollider(
    RAPIER.ColliderDesc.capsule(0.55, 0.32).setCollisionGroups(
      groups(GROUP.STATIC, 0xff_ff)
    ),
    npc.body
  );
}
function walkNpc(npc: Npc, dt: number, dist: number) {
  // every walker got its body alongside its path (WALKS, above)
  const { walk: path, body } = npc,
    pos = npc.p.root.position;
  if (!(path && body)) {
    return 0;
  }
  if (dist < 4.2 || state.dialog?.npc === npc || state.mode !== "play") {
    return 0; // stop for you
  }
  // the circuit itself is the engine's Waypath; what's left here is the
  // villager's pose: turn into the walk, and keep the physics body in step
  const { sp: speed, heading } = path.step(
    pos,
    dt,
    npc.name === "THE LAST WARDEN" ? 1.0 : 0.85,
    (x, z, y) => world.ground(x, z, y).y
  );
  if (speed > 0 && heading !== null) {
    npc.p.root.rotation.y +=
      wrapA(heading - npc.p.root.rotation.y) * damp(6, dt);
    body.setNextKinematicTranslation({
      x: pos.x,
      y: pos.y + 0.9,
      z: pos.z,
    });
  }
  return speed;
}

// ---------- life in the mere: schools of little fish, big carp, and a shark further out (fish.js) ----------
const fish = new Fish(scene, {
  world,
  player,
  sfx,
  splash: (pos, big) => splash(pos, big ? 16 : 7),
  ripple,
});

// ---------- banners of cloth: in the square on the way up to the avenue, and a pair in the keep's courtyard ----------
// (in the keep's courtyard, a pair either side of the way in, so the view to the hall stays open)
const banners = [
  new Banner(scene, phys, {
    texture: bannerTexture(),
    pos: new THREE.Vector3(0, world.H(0, -12), -12),
    yaw: 0,
    sfx,
  }),
  ...[-1, 1].map(
    (side) =>
      new Banner(scene, phys, {
        texture: bannerTexture(),
        pos: new THREE.Vector3(side * 4.9, CY, -72.0),
        yaw: 0,
        sfx,
      })
  ),
];
// a gusty breeze off the mere (the cloth and nothing else feels it, so far)
const windAt = (t: number) => {
  const gust =
    2.2 +
    1.7 * Math.sin(t * 0.61) * Math.sin(t * 0.23 + 1.3) +
    0.8 * Math.sin(t * 1.9 + Math.sin(t * 0.7) * 2);
  return new THREE.Vector3(0.55 * gust, 0, -0.84 * gust);
};

// ---------- the dead: grave thralls, gloom bats and barrow brutes across the land (none in the village) ----------
const enemies = new Enemies(scene, {
  world,
  phys,
  player,
  sfx,
  atlas: level.atlas,
});
// the valley's trees, each one fellable (trees.js); the sword finds them as it finds the dead
const trees = new Trees(scene, level, props, sfx);
player.enemies = (() => [
  ...enemies.targets(),
  ...trees.targets(),
]) as typeof player.enemies;
// the sword's targets all come from those two lists: a tree, or one of the dead
player.foeHit = (foe, dir, power, dmg, hitStep) =>
  foe.tree
    ? trees.hit(foe as TreeItem, dir, power, dmg)
    : enemies.hurt(foe as Foe, dir, power, dmg, hitStep);
const FOES: FoeEntry[] = [
  // the graveyard: three lie under the turf, and claw their way up when you come near
  ["thrall", -35.5, -11.6, { buried: true, feet: 5 }],
  ["thrall", -32.2, -8.5, { buried: true, helm: true, feet: 5 }],
  ["thrall", -35.0, -3.5, { buried: true, shield: true, feet: 5 }],
  // the bluff road, and a brute barring the way onto the great bridge
  ["thrall", -59.5, -40, { shield: true }],
  ["thrall", -61.5, -60, { helm: true }],
  ["bat", -56, -50, { alt: 4 }],
  ["brute", -56.5, -88, { yaw: 0 }],
  // down in the gorge
  ["thrall", -40, -48],
  ["thrall", -38.5, -74, { helm: true, shield: true }],
  ["bat", -40, -62, { alt: 5 }],
  // round the Grand Stair
  ["bat", 2, -36, { alt: 4 }],
  ["bat", -3, -47, { alt: 4 }],
  // the courtyard, and a brute before the great hall's doors
  ["thrall", -12, -76, { feet: CY + 0.3 }],
  ["thrall", 12.5, -78, { feet: CY + 0.3, shield: true }],
  ["thrall", -14, -94, { feet: CY + 0.3, helm: true }],
  ["brute", 0, -79, { feet: CY + 0.3, yaw: 0 }],
  ["bat", 8, -90, { alt: 6, feet: CY + 0.3 }],
  // the wooded ridge east of the hill
  ["thrall", 36, -42, { helm: true }],
];
for (const [kind, x, z, spawnOpts = {}] of FOES) {
  enemies.spawn(
    kind,
    x,
    world.ground(x, z, spawnOpts.feet ?? 99).y +
      (kind === "bat" ? (spawnOpts.alt ?? 3) : 0),
    z,
    spawnOpts
  );
}
// falling: you rise again where you began, in the square, with full life, and every skull you'd gathered goes back to
// where it lay (until the bells have rung: then there's nothing left to lose). The dead you put down stay down; the
// rest give up the chase and go home
function revive() {
  const { spawn } = level;
  player.respawn(
    new THREE.Vector3(spawn.x, world.ground(spawn.x, spawn.z, 99).y, spawn.z),
    level.spawnYaw
  );
  player.hp = player.maxHp;
  player.invulnT = 2.5;
  cam.snap(player);
  enemies.calm();
  state.dying = null;
  const lost = finale.t() < 0 ? returnSkulls(state) : 0;
  toast(lost ? `${lost} SKULL${lost > 1 ? "S" : ""} LOST` : "YOU RISE AGAIN"); // short: it sits top right, clear of the soul meter
  if (lost) {
    state.toastT = 4; // long enough to read
  }
}
// life embers: dropped by the dead and now and then by smashed pots and urns; each gives back three. Come near
// and one comes to you, the way a gem flies to a little dragon (you can take them at full health too)
const EMBER_GEO = (() => {
  const geo = new THREE.OctahedronGeometry(0.26, 0)
    .scale(1, 1.35, 1)
    .toNonIndexed();
  geo.computeVertexNormals();
  return geo;
})();
const embers: Ember[] = [];
function spawnEmber(pos: THREE.Vector3Like) {
  const ember = new THREE.Group();
  ember.add(
    new THREE.Mesh(
      EMBER_GEO,
      mat({ color: "#ff3048", amb: 0.9, intensity: 1.35 })
    )
  );
  const halo = new THREE.Mesh(
    EMBER_GEO,
    mat({
      color: "#ff6070",
      mode: "unlit",
      blend: "add",
      intensity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  halo.scale.setScalar(1.9);
  halo.renderOrder = 3;
  ember.add(halo);
  scene.add(ember);
  embers.push({
    g: ember,
    base: new THREE.Vector3(pos.x, pos.y + 0.75, pos.z),
    t: 0,
  });
}

// ---------- state ----------
const state: GameState = {
  mode: params.has("play") ? "play" : "title",
  t: 0,
  gems: 0,
  total: gems.length,
  flash: 0,
  allDone: 0,
  prompt: null,
  promptKey: "E",
  dialog: null,
  toast: null,
  toastT: 0,
  music: true,
  toggles: [],
  page: 0,
  playT: 0,
  // hit-feel numbers live in the Feedback system below
  hp: 8,
  maxHp: 8,
  downFade: 0,
  dying: null,
  boss: null,
};
let fps30 = params.get("fps") !== "60";
const toggleList = (): PartToggle[] => {
  const contextFeatures = features();
  const frameFeatures = frame.features();
  return [
    ["1", "VERTEX SNAP", contextFeatures.snap],
    ["2", "AFFINE TEXTURES", contextFeatures.affine],
    ["3", "15-BIT + DITHER", frameFeatures.quantize],
    ["4", "320 X 240", frameFeatures.lowRes],
    ["5", "30 FPS", fps30],
    ["6", "CRT", frameFeatures.crt],
  ];
};
function toast(msg: string | null) {
  state.toast = msg;
  state.toastT = 2.2;
}

// ---------- the night's small motions, and the keep's furniture ----------
// the crows, smoke and wisps now live in ambient.ts; the bell, great doors,
// beam and ghost in keep.ts
const ambient = createAmbient({
  scene,
  level,
  world,
  camera,
  gemGeo,
  dawnK: () => finale.dawnK(),
});
const keep = createKeep({ scene, level, phys, npcs });

// ---------- the dawn crystal (crystal.ts): it grows the first time you come back to the square after dawn ----------
const bloom = createBloom({
  scene,
  level,
  state,
  player,
  sfx,
  gemGeo,
  gemCols: GEM_COLS,
  fx,
  finaleT: () => finale.t(),
});

// ---------- the sword: its trail, what a hit looks and sounds like, villagers' opinions of it ----------
// what the villagers cry when a swing comes too close (the dawn table takes
// over once the bells have rung)
const SWORD_OUCH = {
  "MIRA THE BAKER": "Mind that blade, sir knight! I've only the one apron.",
  "OLD TAM": "Steady on! You'll scare the fish. Not that there are any.",
  "BRAM THE DIGGER": "Oi! I dig the graves. I don't fill them!",
  "THE LAST WARDEN": "Ha! A good arm. Save it for the dark.",
  "LORD CORVANE": "Your blade passes through me. Habit, I suppose.",
};
const SWORD_OUCH_DAWN = {
  "MIRA THE BAKER": "Mind that blade, sir knight! Today of all days!",
  "OLD TAM": "Steady on! The fish are back. Don't scare them off.",
  "BRAM THE DIGGER": "Oi! No more graves, remember? We're done with all that.",
  "THE LAST WARDEN": "Ha! Still a good arm. Rest it now, the dark is gone.",
};

// the sword now lives in sword.ts (HIT_COL is shared with the enemies' death bursts)
const {
  updateTrail,
  swordHit,
  swingAtVillagers,
  bladeBase: SWB,
  bladeTip: SWT,
} = createSword({
  attacks: ATTACKS,
  feedback,
  scene,
  state,
  sfx,
  player,
  npcs,
  fx,
  finaleT: () => finale.t(),
  ouch: SWORD_OUCH,
  ouchDawn: SWORD_OUCH_DAWN,
  sword: KNIGHT.sword,
});

// the finale itself now lives in finale.ts; it is built just below, after NONE

const at = params.get("at");
if (at !== null) {
  const [x, z] = at.split(",").map(Number);
  player.respawn(new THREE.Vector3(x, world.ground(x, z, 99).y, z));
}
if (params.has("yaw")) {
  player.facing = (Number(params.get("yaw")) * Math.PI) / 180;
}
cam.snap(player);

// ---------- input ----------
// the input system now lives in input.ts: keyboard, mouse, gamepad and touch,
// plus the title/pause flow and the PS1 feature toggles
const input = createInput({
  state,
  sfx,
  cam,
  player,
  frame,
  hud,
  canvas,
  toast,
  fps30: {
    get: () => fps30,
    set: (v) => {
      fps30 = v;
    },
  },
  map: HOLLOWMERE_INPUT,
});
const { startGame, togglePause, flipPage, toggle } = input;
const readInput = () => knightInput(input.readIntents());

let moveYaw = 0,
  moveSig = "";
// ripples: rings that spread on the water and fade (B + F, the colour going to black)
const rings: { m: MatMesh; t: number; size: number }[] = [];
let rippleT = 0;
const RING_GEO = (() => {
  const verts: number[] = [],
    segments = 12;
  for (let k = 0; k < segments; k += 1) {
    const angle0 = (k / segments) * Math.PI * 2,
      angle1 = ((k + 1) / segments) * Math.PI * 2,
      ringPoint = (t: number, r: number) => [
        Math.cos(t) * r,
        0,
        Math.sin(t) * r,
      ];
    verts.push(
      ...ringPoint(angle0, 0.82),
      ...ringPoint(angle1, 1),
      ...ringPoint(angle0, 1),
      ...ringPoint(angle0, 0.82),
      ...ringPoint(angle1, 0.82),
      ...ringPoint(angle1, 1)
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(verts.length).fill(0), 3)
  );
  geo.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      new Array((verts.length / 3) * 2).fill(0),
      2
    )
  );
  return geo;
})();
function ripple(pos: THREE.Vector3Like, size = 1.2, delay = 0) {
  const mesh = new THREE.Mesh(
    RING_GEO,
    mat({
      color: "#a8d8f0",
      blend: "add",
      mode: "unlit",
      side: THREE.DoubleSide,
    })
  );
  mesh.position.set(pos.x, 0, pos.z);
  mesh.scale.setScalar(0.25);
  mesh.renderOrder = 3;
  mesh.visible = delay <= 0;
  scene.add(mesh);
  rings.push({ m: mesh, t: -delay, size });
}
// ---------- rooms: the camera's way in, walls and roofs that fade, a name card ----------
// the rooms system now lives in rooms.ts
const { updateRooms } = createRooms({
  state,
  level,
  player,
  camera,
  focus: cam.policy,
});

// what the knight glances at: the nearest gem or villager close by
function lookTarget() {
  let best: THREE.Vector3 | null = null,
    bestDist = 6.5;
  for (const gem of gems) {
    if (!gem.got) {
      const dist = gem.base.distanceTo(player.pos);
      if (dist < bestDist) {
        bestDist = dist;
        best = gem.base;
      }
    }
  }
  for (const npc of npcs) {
    if (npc.hidden) {
      continue;
    }
    const pos = npc.p.root.position,
      dist = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
    if (dist < Math.min(bestDist, 4)) {
      bestDist = dist;
      best = new THREE.Vector3(pos.x, pos.y + 1.5, pos.z);
    }
  }
  return best;
}

// ---------- the game step (60 Hz) ----------
const NONE: Controls = {
  x: 0,
  y: 0,
  camX: 0,
  camY: 0,
  jump: false,
  jumpHeld: false,
  use: false,
  dash: false,
  diveHeld: false,
  mouseX: 0,
  mouseY: 0,
  attack: false,
};

// the finale (see finale.ts): every shard found
const finale = createFinale({
  scene,
  camera,
  cam,
  player,
  sfx,
  level,
  enemies,
  state,
  gemCount: gems.length,
  gemGeo,
  gemCols: GEM_COLS,
  fog: FOG,
  under: () => under,
  burst,
  beam: keep.beam,
  crows: ambient.crows,
  openDoors: keep.openDoors,
  ringBell: keep.ringBell,
  onFinaleEnd: () => {
    keep.ghost.hidden = false;
    keep.ghost.p.root.visible = true;
  },
  camNone: NONE,
});
function step(dt: number) {
  state.t += dt;
  const inp = readInput();
  modeInput(inp);
  const playing = state.mode === "play";
  if (playing) {
    state.playT += dt;
  }
  feedback.tick(dt);

  // talk
  state.prompt = null;
  const near = nearestNpc();
  const talked = talkStep(dt, inp, playing, near, {
    state,
    player,
    sfx,
    finaleT: () => finale.t(),
  });
  if (playing && !near && inp.use && navigator.getGamepads?.()[0]) {
    inp.attack = true;
  }

  const ctl =
    playing && !state.dialog && !talked
      ? inp
      : {
          ...NONE,
          mouseX: playing ? inp.mouseX : 0,
          mouseY: playing ? inp.mouseY : 0,
        };
  if (state.mode === "paused") {
    pausedPose(dt);
  } else {
    playStep(dt, ctl);
  }
  cameraStep(dt, ctl);

  // the per-frame work list, in the order it was declared below
  frameSystems.run({ dt, t: state.t, playing });
}
// start, pause, and the condition screen's page flip
function modeInput(inp: KnightInput) {
  if (inp.start) {
    if (state.mode === "title") {
      startGame();
    } else {
      togglePause();
    }
  }
  if (state.mode === "title" && (inp.jump || inp.use)) {
    startGame();
  }
  if (state.mode === "paused" && inp.shoulder) {
    flipPage();
  }
}
// the villager the knight is nearest to (within talking distance)
function nearestNpc(): Npc | null {
  return nearest(
    player.pos,
    npcs,
    2.6,
    (npc) => npc.p.root.position,
    (npc) => !npc.hidden && Math.abs(npc.p.root.position.y - player.pos.y) < 2
  );
}
// paused: the knight keeps breathing on the condition screen (standing, whatever he was doing)
function pausedPose(dt: number) {
  // paused: the knight keeps breathing on the condition screen (standing, whatever he was doing)
  const savedVel = player.vel.clone(),
    wasGrounded = player.grounded,
    wasSwim = player.swim;
  player.vel.set(0, 0, 0);
  player.grounded = true;
  player.swim = false;
  player.animate(dt, state.t);
  player.vel.copy(savedVel);
  player.grounded = wasGrounded;
  player.swim = wasSwim;
}
function playStep(dt: number, ctl: Controls) {
  player.talking = !!state.dialog;
  player.lookAt = lookTarget();
  steadyMoveYaw(ctl);
  // hit-stop: a hit freezes the world for a few frames, so it lands
  // (events are only read on a step the knight actually moved, or the same hit would fire again as it ends)
  const frozen = feedback.freezeTick(dt);
  if (frozen) {
    player.animate(0, state.t);
  } else {
    simStep(dt, ctl);
  }
  if (!frozen) {
    playerEvents.drain(player.events);
  }
  // rings on the water round a swimmer
  if (player.swim && !player.dive) {
    rippleT -= dt * (Math.hypot(player.vel.x, player.vel.z) > 0.5 ? 2.6 : 1.1);
    if (rippleT < 0) {
      rippleT = 1;
      ripple(player.pos, 1.1);
    }
  }
  if (!frozen) {
    player.animate(dt, state.t);
  }
  updateTrail();
  swingAtVillagers();
}
function steadyMoveYaw(ctl: Controls) {
  // keep the walking direction steady while the stick is held, even as the camera swings round (it only
  // catches up when you let go, change direction, or turn the camera yourself)
  const sig = `${Math.sign(Math.round(ctl.x * 3))},${Math.sign(Math.round(ctl.y * 3))}`;
  if (
    Math.hypot(ctl.x, ctl.y) < 0.1 ||
    sig !== moveSig ||
    Math.abs(ctl.camX) + Math.abs(ctl.mouseX) > 0.01
  ) {
    moveYaw = cam.state.yaw;
  }
  moveSig = sig;
}
// the world a step: the knight, physics, enemies, banners, trees, magic, fish
function simStep(dt: number, ctl: StepInput) {
  player.update(dt, ctl, moveYaw, state.t);
  phys.step(dt, state.t);
  enemies.update(dt, state.t, state.mode === "play" && !state.dialog);
  {
    const { sword } = player.hero;
    let blade: [THREE.Vector3, THREE.Vector3] | null = null;
    if (player.hero.anim.trail && sword.visible) {
      sword.updateMatrixWorld(true);
      blade = [
        sword.localToWorld(SWB.clone()),
        sword.localToWorld(SWT.clone()),
      ];
    }
    const body = { pos: player.pos, vel: player.vel, r: 0.42, h: 1.75 },
      wind = windAt(state.t);
    for (const banner of banners) {
      banner.update(dt, state.t, body, blade, wind);
    }
  }
  enemyEvents.drain(enemies.events);
  trees.update(dt);
  magic.update(
    dt,
    state.t,
    state.dialog?.npc === wizard || player.pos.distanceTo(tower.osric) < 3.6
  );
  fish.update(dt, state.t);
  treeEvents.drain(trees.events);
}
// The routers call a handler only when its record's named field is set: the
// guard opening each handler never returns, it narrows the record's type.
const isSwordHit = (e: PlayerEvent): e is PlayerEvent & SwordHitEvent =>
  e.hit !== undefined &&
  e.kind !== undefined &&
  e.broke !== undefined &&
  e.power !== undefined;
const enemyEvents = new EventRouter<EnemyEvent>()
  .on("die", ({ die, kind }) => {
    if (!(die && kind)) {
      return;
    }
    fx(die, HIT_COL[kind], kind === "brute" ? 26 : 16, {
      speed: 3.4,
      up: 3.2,
      size: 0.14,
      life: 0.7,
      add: false,
      grav: 10,
    });
    fx(die, "#c8f8ff", 10, {
      speed: 2,
      up: 2.5,
      size: 0.12,
      life: 0.8,
      grav: -1,
    });
    dust(die.clone().setY(die.y - 0.6));
  })
  .on("slam", ({ slam }) => {
    if (!slam) {
      return;
    }
    dust(slam);
    dust(slam.clone().add(new THREE.Vector3(1, 0, 0)));
    dust(slam.clone().add(new THREE.Vector3(-1, 0, 0)));
    fx(slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#d8c8a8", 18, {
      speed: 4.5,
      up: 1.5,
      size: 0.18,
      life: 0.5,
      add: false,
      grav: 6,
    });
    ripple(slam, 2.8);
    feedback.shakeBy(0.32);
    sfx.slam();
  })
  .on("rise", ({ rise }) => {
    if (!rise) {
      return;
    }
    fx(rise.clone().add(new THREE.Vector3(0, 0.2, 0)), "#6a4a30", 16, {
      speed: 2,
      up: 3,
      size: 0.16,
      life: 0.7,
      add: false,
      grav: 9,
    });
    dust(rise);
    feedback.shakeBy(0.06);
  })
  .on("drop", ({ drop }) => {
    if (!drop) {
      return;
    }
    spawnEmber(drop);
  });
const treeEvents = new EventRouter<TreeEvent>()
  .on("chips", ({ chips }) => {
    if (!chips) {
      return;
    }
    fx(chips, "#c89a60", 8, {
      speed: 2.6,
      up: 2.2,
      size: 0.09,
      life: 0.5,
      add: false,
      grav: 10,
    });
  })
  .on("leaves", ({ leaves, n, wide }) => {
    if (!(leaves && n !== undefined)) {
      return;
    }
    fx(leaves, "#5aa860", n, {
      speed: wide ? 3.2 : 1.6,
      up: wide ? 2.5 : 1,
      size: 0.14,
      life: wide ? 1.4 : 0.9,
      add: false,
      grav: 2,
    });
  })
  .on("fell", ({ fell, along, heavy }) => {
    if (!(fell && along)) {
      return;
    }
    dust(fell);
    dust(along);
    dust(along.clone().lerp(fell, 0.5));
    fx(along, "#8a7a5a", 14, {
      speed: 3,
      up: 1.4,
      size: 0.16,
      life: 0.6,
      add: false,
      grav: 6,
    });
    feedback.shakeBy(heavy ? 0.28 : 0.18);
    sfx.thud(1, "barrel");
  });
const playerEvents = new EventRouter<PlayerEvent>()
  .on("hit", (e) => {
    if (!isSwordHit(e)) {
      return;
    }
    swordHit(e);
  })
  .on("hurt", ({ hurt, heavy }) => {
    if (!hurt) {
      return;
    }
    if (!state.tipHurt) {
      state.tipHurt = true;
      toast("ROLL TO DODGE!");
    }
    feedback.flash("hurt", heavy ? 0.7 : 0.5);
    feedback.shakeBy(heavy ? 0.3 : 0.15);
    feedback.hitstop = 0.06;
    sfx.hurt(heavy);
    fx(hurt.clone().add(new THREE.Vector3(0, 1.2, 0)), "#ff5060", 10, {
      speed: 2.6,
      up: 2,
      size: 0.1,
      life: 0.4,
      grav: 8,
    });
  })
  .on("clang", ({ clang }) => {
    if (!clang) {
      return;
    }
    fx(clang, "#fff4c0", 7, {
      speed: 2.5,
      up: 1.5,
      size: 0.08,
      life: 0.3,
      grav: 8,
    });
    sfx.clang();
    feedback.shakeBy(0.06);
  })
  .on("slam", ({ slam }) => {
    if (!slam) {
      return;
    }
    dust(slam);
    fx(slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#e8d8c0", 10, {
      speed: 3.2,
      up: 1.2,
      size: 0.16,
      life: 0.45,
      add: false,
      grav: 5,
    });
    feedback.shakeBy(0.16);
    sfx.thud(0.8, "hit");
  })
  .on("splash", ({ splash: pos, big }) => {
    if (!pos) {
      return;
    }
    splash(pos, big ? 18 : 10);
    ripple(pos, 1.6);
    if (big) {
      ripple(pos, 2.4, 0.15);
    }
  })
  .on("dust", ({ dust: pos }) => {
    if (!pos) {
      return;
    }
    dust(pos);
  })
  .on("bubble", ({ bubble }) => {
    if (!bubble) {
      return;
    }
    fx(bubble, "#d8f4ff", 1, {
      speed: 0.2,
      up: 1.2,
      size: 0.07,
      life: 1.4,
      add: false,
      grav: -1.5,
    });
  });
function cameraStep(dt: number, ctl: ChaseInput) {
  if (state.mode === "title") {
    // attract mode: a slow orbit over the plaza
    const angle = Math.sin(state.t * 0.07) * 0.55;
    camera.position.set(
      Math.sin(angle) * 26,
      7.5 + Math.sin(state.t * 0.3) * 1.0,
      14 + Math.cos(angle) * 8
    );
    camera.lookAt(0, 12, -34);
  } else if (state.mode === "play") {
    updateRooms(dt);
    cam.update(dt, player, ctl);
    feedback.jitter(camera.position, dt);
  } else if (state.mode === "finale") {
    finale.runFinale(dt);
  }
}
function updateRings(dt: number) {
  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const ring = rings[i];
    ring.t += dt;
    if (ring.t < 0) {
      continue;
    }
    ring.m.visible = true;
    const progress = ring.t / 1.3;
    ring.m.scale.setScalar(0.25 + progress * ring.size);
    ring.m.position.y =
      waveY(ring.m.position.x, ring.m.position.z, state.t) + 0.02;
    ring.m.material.setColor("#a8d8f0", Math.max(0, 1 - progress) * 0.8);
    if (progress >= 1) {
      scene.remove(ring.m);
      ring.m.material.dispose();
      rings.splice(i, 1);
    }
  }
}
function updateVillager(npc: Npc, dt: number) {
  const { p: person } = npc,
    dx = player.pos.x - person.root.position.x,
    dz = player.pos.z - person.root.position.z,
    dist = Math.hypot(dx, dz);
  const speed = npc.walk && !npc.hidden ? walkNpc(npc, dt, dist) : 0;
  person.wave =
    npc.face &&
    speed === 0 &&
    dist > 3 &&
    dist < 9 &&
    !state.dialog &&
    state.mode === "play";
  if (
    npc.face &&
    speed === 0 &&
    (dist < 6 || !npc.walk || npc.walk.face !== null)
  ) {
    let want: number;
    if (dist < 6) {
      want = Math.atan2(dx, dz);
    } else if (npc.walk) {
      want = npc.walk.face ?? npc.home;
    } else {
      want = npc.home;
    }
    person.root.rotation.y +=
      wrapA(want - person.root.rotation.y) * damp(4, dt);
  }
  animatePerson(person, speed, dt, state.t);
  if (npc.wizard) {
    wizardPose(npc, person, dist);
  }
  if (npc.rod) {
    rodPose(npc, person);
  }
  villagerCheer(npc, person, dist);
  if (!npc.face && dist < 4) {
    person.head.rotation.y = Math.max(
      -1.2,
      Math.min(1.2, Math.atan2(dx, dz) - person.root.rotation.y)
    );
  }
}
function wizardPose(npc: Npc, person: Person, dist: number) {
  // Osric: casting, staff high, the other hand weaving; at rest when you come near
  const busy = dist < 3.6 || state.dialog?.npc === npc,
    casting = busy ? 0 : 1;
  person.fixed.arm0 = [
    -0.35 - 1.75 * casting + 0.15 * casting * Math.sin(state.t * 1.3),
    -0.5 + 0.2 * casting,
  ];
  person.fixed.arm1 = [
    -0.4 - 1.0 * casting + 0.35 * casting * Math.sin(state.t * 2.1 + 1),
    -0.6 - 0.5 * casting * (0.5 + 0.5 * Math.sin(state.t * 1.7)),
  ];
  if (npc.staff) {
    npc.staff.rotation.x =
      -(person.fixed.arm0[0] + person.fixed.arm0[1]) - 0.45 * casting; // the staff stays upright in his hand (raised a little forward as he casts)
  }
}
function rodPose(npc: Npc, person: Person) {
  // Old Tam: the rod nods, and now and then he tugs it
  const rig = npc.rod;
  if (!rig) {
    return;
  }
  const phase = (state.t * 0.13 + 0.3) % 1,
    tug = phase < 0.08 ? Math.sin((phase / 0.08) * Math.PI) : 0;
  rig.rod.rotation.x = 0.95 - 0.28 * tug + Math.sin(state.t * 0.9) * 0.04;
  person.fixed.arm0 = [-1.0 - 0.45 * tug, -0.5 - 0.2 * tug];
  person.fixed.arm1 = person.fixed.arm0;
  rig.p.root.updateMatrixWorld(true);
  const tip = rig.p.root.localToWorld(
      new THREE.Vector3(
        0,
        2.0 + Math.cos(rig.rod.rotation.x) * 1.3,
        1.6 + Math.sin(rig.rod.rotation.x) * 1.3
      )
    ),
    linePos = rig.lg.attributes.position;
  linePos.setXYZ(0, tip.x, tip.y, tip.z);
  linePos.setXYZ(
    1,
    tip.x + 0.3,
    WATER_Y + Math.sin(state.t * 1.3) * 0.03,
    tip.z
  );
  linePos.needsUpdate = true;
}
// once the bells have rung, each villager calls out to you the first time you come near
function villagerCheer(npc: Npc, person: Person, dist: number) {
  if (
    finale.t() > 1e8 &&
    npc.cheer &&
    !npc.cheered &&
    dist < 8 &&
    Math.abs(player.pos.y - person.root.position.y) < 3 &&
    !state.dialog &&
    !state.bark &&
    state.mode === "play"
  ) {
    npc.cheered = true;
    state.bark = { name: npc.name, text: npc.cheer, t: 3.5 };
    sfx.blip();
  }
}
function worldStep(dt: number) {
  // the world moving
  level.sails.rotation.z -= dt * 0.35;
  ambient.updateNight(dt, state.t);
  keep.update(dt, state.t);
  finale.stepDawn(dt);
  if (keep.beam.visible && finale.t() > 50) {
    keep.beam.material.setColor("#ffe8a8", 0.3 + 0.06 * Math.sin(state.t * 2));
  }
  level.fireMat.setColor(
    "#ffffff",
    0.78 +
      0.14 * Math.sin(state.t * 17.3) * Math.sin(state.t * 6.1) +
      0.08 * Math.sin(state.t * 31)
  );
  if (state.area) {
    state.area.t -= dt;
    if (state.area.t <= 0) {
      state.area = null;
    }
  }
  uniforms.uTime.value = state.t;
  sfx.sea(Math.max(0, Math.min(1, (player.pos.z - 2) / 16)), state.t);
  sfx.tick(
    dt,
    state.t,
    Math.hypot(player.pos.x - level.keepTop.x, player.pos.z - level.keepTop.z)
  );
  state.flash = Math.max(0, state.flash - dt * 2.2);
  state.toastT -= dt;
  state.allDone = Math.max(0, state.allDone - dt);
  if (state.bark) {
    state.bark.t -= dt;
    if (state.bark.t <= 0) {
      state.bark = null;
    }
  }
}
function updateEmbers(dt: number) {
  // life embers bob and turn. Come within 4.5 m and one pops up, curls round in an arc toward you, gathers speed and
  // shrinks into you with a burst of sparks and a chime (taken at full health too)
  const chest = new THREE.Vector3(
    player.pos.x,
    player.pos.y + 1.0,
    player.pos.z
  );
  for (let i = embers.length - 1; i >= 0; i -= 1) {
    updateEmber(embers[i], i, dt, chest);
  }
}
function updateEmber(
  ember: Ember,
  i: number,
  dt: number,
  chest: THREE.Vector3
) {
  ember.t += dt;
  if (!ember.pull) {
    ember.g.position.set(
      ember.base.x,
      ember.base.y + Math.sin(state.t * 3 + i) * 0.12,
      ember.base.z
    );
    ember.g.rotation.y += dt * 2.4;
    ember.g.visible = ember.t < 26 || Math.floor(ember.t * 8) % 2 === 0;
    if (
      ember.t > 0.5 &&
      player.downedT <= 0 &&
      state.mode === "play" &&
      ember.g.position.distanceTo(chest) < 4.5
    ) {
      const toChest = chest.clone().sub(ember.g.position).setY(0).normalize(),
        side = new THREE.Vector3(-toChest.z, 0, toChest.x).multiplyScalar(
          Math.random() < 0.5 ? -3.2 : 3.2
        );
      ember.pull = {
        t: 0,
        p: ember.g.position.clone(),
        v: side
          .add(new THREE.Vector3(0, 4.8, 0))
          .addScaledVector(toChest, -1.2),
      };
      sfx.emberPull();
    } else if (ember.t > 30) {
      scene.remove(ember.g);
      embers.splice(i, 1);
    }
    return;
  }
  const { pull } = ember;
  pull.t += dt;
  const toChest = chest.clone().sub(pull.p),
    dist = toChest.length();
  pull.v.addScaledVector(
    toChest.multiplyScalar(1 / Math.max(dist, 0.01)),
    (26 + pull.t * 110) * dt
  ); // pulled harder and harder
  pull.v.multiplyScalar(Math.exp(-1.6 * dt));
  pull.p.addScaledVector(pull.v, dt);
  ember.g.position.copy(pull.p);
  ember.g.rotation.y += dt * 16;
  ember.g.visible = true;
  ember.g.scale.setScalar(Math.max(0.3, Math.min(1, dist / 1.6)));
  if (Math.random() < 0.7) {
    fx(pull.p.clone(), Math.random() < 0.5 ? "#ff7a90" : "#ffd070", 1, {
      speed: 0.4,
      up: 0.4,
      size: 0.07,
      life: 0.35,
      grav: -1,
    });
  }
  if (dist < 0.5 || pull.t > 2.2) {
    player.hp = Math.min(player.maxHp, player.hp + 3);
    feedback.flash("heal", 1);
    feedback.flash("hurt", 0);
    sfx.heal();
    fx(chest.clone(), "#ff6a80", 14, {
      speed: 2.6,
      up: 1.6,
      size: 0.1,
      life: 0.5,
      grav: 0,
    });
    fx(chest.clone(), "#ffe090", 10, {
      speed: 1.6,
      up: 2.8,
      size: 0.08,
      life: 0.7,
      grav: -2,
    });
    scene.remove(ember.g);
    embers.splice(i, 1);
  }
}
function dyingStep(dt: number) {
  // falling: the knight sinks to one knee, the picture goes dark red, and he rises again in the square (revive())
  if (state.dying === null && player.downedT > 0) {
    state.dying = 0;
    sfx.fall();
  }
  if (state.dying === null) {
    state.downFade = Math.max(0, state.downFade - dt * 1.4);
  } else {
    state.dying += dt;
    state.downFade = Math.min(1, Math.max(0, (state.dying - 1.1) / 0.9));
    if (state.dying > 2.5) {
      revive();
    }
  }
  feedback.tickMeters(dt);
  state.hp = player.hp;
  state.maxHp = player.maxHp;
}
function updateBoss() {
  // a brute you're fighting puts its name up
  let boss: (typeof enemies.list)[number] | null = null;
  for (const foe of enemies.list) {
    if (
      foe.kind === "brute" &&
      foe.alive &&
      !["idle", "return", "buried"].includes(foe.state) &&
      foe.pos.distanceTo(player.pos) < 18
    ) {
      boss = foe;
    }
  }
  state.boss =
    boss && state.mode === "play"
      ? { name: "BARROW BRUTE", hp: Math.max(0, boss.hp), max: boss.K.hp }
      : null;
}

// the condition screen's backdrop: dark leather with faint swirls (behind the knight, who is on layer 1)
const backdrop = (() => {
  const backCanvas = document.createElement("canvas");
  backCanvas.width = 256;
  backCanvas.height = 192;
  const ctx = backCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("main: no 2D canvas context for the pause backdrop");
  }
  for (let y = 0; y < 192; y += 1) {
    for (let x = 0; x < 256; x += 1) {
      const grain =
          Math.sin(x * 0.9 + y * 0.31) * Math.sin(x * 0.23 - y * 0.8) +
          Math.random() * 0.6,
        vignette = 1 - 0.35 * Math.hypot((x - 170) / 200, (y - 96) / 140);
      ctx.fillStyle = `rgb(${Math.trunc((70 + grain * 12) * vignette)},${Math.trunc((38 + grain * 8) * vignette)},${Math.trunc(
        (44 + grain * 9) * vignette
      )})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.strokeStyle = "rgba(150,100,110,0.28)";
  ctx.lineWidth = 1;
  for (const [cx, cy, r0] of [
    [40, 30, 60],
    [200, 160, 70],
    [230, 20, 40],
    [90, 170, 45],
  ]) {
    for (let k = 0; k < 4; k += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, r0 - k * 9, k * 0.8, k * 0.8 + 4.2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(backCanvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.NoColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    mat({ map: tex, mode: "unlit", fog: false, depthWrite: false })
  );
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  scene.add(mesh);
  return mesh;
})();
{
  const { hero } = player;
  hero.root.traverse((obj) => obj.layers.enable(1));
  for (const tail of hero.tails) {
    tail.mesh.layers.enable(1);
  }
  hero.cloak.mesh.layers.enable(1);
  player.shadow.layers.enable(1);
}
function pauseView() {
  const { pos } = player,
    angle = player.facing + 0.45 + Math.sin(state.t * 0.35) * 0.4;
  const dx = Math.sin(angle),
    dz = Math.cos(angle),
    right = new THREE.Vector3(dz, 0, -dx);
  camera.position.set(pos.x + dx * 4.2, pos.y + 1.25, pos.z + dz * 4.2);
  camera.fov = 40;
  camera.updateProjectionMatrix();
  camera.lookAt(pos.x - right.x * 1.25, pos.y + 0.98, pos.z - right.z * 1.25);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  backdrop.position.copy(camera.position).addScaledVector(fwd, 12);
  backdrop.quaternion.copy(camera.quaternion);
  const viewH =
    2 * 12 * Math.tan(THREE.MathUtils.degToRad(vfov(40) / 2)) * 1.05;
  backdrop.scale.set(viewH * camera.aspect, viewH, 1);
}

let under = false;
let boot = document.querySelector<HTMLElement>("#boot"); // NOW LOADING (index.html), until the first frame is drawn
// ---------- the frame's work list ----------
// every per-frame job the world runs, in order, as systems (engine/scheduler.ts).
// The gates read the context: `playing` is the common one; jobs that must run
// under the title card or the finale leave `when` out.
const frameSystems = new Scheduler();
frameSystems
  .add({ name: "far", update: (dt, c) => far.update(dt, c.t) })
  .add({
    name: "skulls",
    update: (dt, c) => updateSkulls(dt, c.playing, state, player),
  })
  .add({ name: "bits", update: (dt) => updateBits(dt) })
  .add({ name: "rings", update: (dt) => updateRings(dt) })
  .add({ name: "bloom", update: (dt, c) => bloom.update(dt, c.t) })
  .add({
    name: "villagers",
    update: (dt) => {
      for (const n of npcs) {
        updateVillager(n, dt);
      }
    },
  })
  .add({ name: "world", update: (dt) => worldStep(dt) })
  .add({ name: "embers", update: (dt) => updateEmbers(dt) })
  .add({ name: "dying", update: (dt) => dyingStep(dt) })
  .add({ name: "boss", update: () => updateBoss() });

function render() {
  camera.aspect = frame.aspect;
  const paused = state.mode === "paused",
    heldCam = paused && {
      pos: camera.position.clone(),
      q: camera.quaternion.clone(),
      fov: camera.fov,
    };
  if (paused) {
    pauseView();
    camera.layers.set(1);
  }
  level.sky.position.copy(camera.position);
  // under water: blue-green tint, a wavy picture, close murky fog, muffled sound
  const isUnder =
    !paused &&
    camera.position.y < waveY(camera.position.x, camera.position.z, state.t);
  if (isUnder !== under) {
    under = isUnder;
    if (isUnder) {
      setFog("#1e5a74", 1.5, 18);
    } else {
      setFog(...FOG);
    }
    sfx.underwater(isUnder);
  }
  frame.underwater = isUnder ? 1 : 0;
  frame.time = state.t;
  state.toggles = toggleList();
  hud.draw(state, feedback);
  hud.tex.needsUpdate = true;
  frame.hud = hud.tex;
  const { fov } = camera;
  camera.fov = vfov(fov);
  camera.updateProjectionMatrix();
  frame.render(scene, camera);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  if (boot) {
    boot.style.opacity = "0";
    const b = boot;
    setTimeout(() => b.remove(), 400);
    boot = null;
  } // the first frame is up: NOW LOADING fades
  if (heldCam) {
    camera.layers.set(0);
    camera.position.copy(heldCam.pos);
    camera.quaternion.copy(heldCam.q);
    camera.fov = heldCam.fov;
    camera.updateProjectionMatrix();
  }
}

// ---------- the loop: logic at 60 Hz, picture at 30 fps (like most PS1 3D games) ----------
const DT = 1 / 60;
let last = performance.now(),
  acc = DT,
  racc = 1; // acc starts at one step, so the first frame drawn has had an update (the title camera in place)
const fixedT = params.has("t") ? Number(params.get("t")) : null;
function loop(now: number) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  if (fixedT !== null) {
    state.t = fixedT;
    render();
    return;
  }
  acc += dt;
  racc += dt;
  let steps = 0;
  while (acc >= DT && steps < 6) {
    step(DT);
    acc -= DT;
    steps += 1;
  }
  if (steps === 6) {
    acc = 0;
  }
  const every = fps30 ? 1 / 30 - 0.004 : 0;
  if (racc >= every) {
    racc = fps30 ? Math.min(racc - 1 / 30, 1 / 30) : 0;
    if (racc < 0) {
      racc = 0;
    }
    render();
  }
}
requestAnimationFrame(loop);

// for poking at it from the console
(window as unknown as { game: Record<string, unknown> }).game = {
  state,
  player,
  cam,
  camera,
  frame,
  level,
  U: uniforms,
  world,
  gems,
  npcs,
  sfx,
  toggle,
  phys,
  boat,
  THREE,
  enemies,
  far,
  banners,
  spawnEmber,
  trees,
  fish,
  step(n = 1) {
    for (let i = 0; i < n; i += 1) {
      step(DT);
    }
    render();
  },
  render,
  start: startGame,
  view(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    state.mode = "shot";
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    render();
  },
  go(x: number, z: number, yaw: number | null) {
    state.dying = null;
    player.respawn(
      new THREE.Vector3(x, world.ground(x, z, 99).y, z),
      yaw === null ? null : (yaw * Math.PI) / 180
    );
    cam.snap(player);
    state.mode = "play";
    render();
  },
};
