// Osric the Stargazer and his magic, out on the landing before his tower's
// door: the wizard himself (staff, crystal, the flare that answers his spells,
// and the mending he gives once every half minute), and the setpiece round
// him: the rune circle, three orbiting orbs, books afloat, the orrery, the
// cauldron's glow, potions, the crystal ball, candles under the ceiling, the
// crystals and round windows outside, and the moon on the vane.
import { decay } from "@df/core/anim/feel.ts";
import * as THREE from "three";
import { uniforms } from "@df/render/material/uniforms.ts";
import { mat } from "@df/render/material/material.ts";
import { spriteTex } from "@df/render/texture/textures.ts";
import type { createFx } from "@df/runtime/fx/particles.ts";
import type { Feedback } from "@df/core/fx/feedback.ts";
import type { World } from "@df/sim/world.ts";
import { makePerson } from "../../actors/people/people.ts";
import { personPage } from "../../actors/people/paint.ts";
import type { Player } from "../../actors/player/player.ts";
import { SCRIPTS } from "../../content/dialogue.ts";
import { villager } from "../../content/villagers.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import type { GameState, Npc } from "../../shell/types.ts";
import type { Level } from "../level.ts";
import { placeAt } from "../shared/mesh.ts";
import { Timer } from "@df/core/time/timer.ts";

/** Osric: a villager who always carries his staff and its flare, and remembers his last heal */
export type Wizard = Npc & Required<Pick<Npc, "staff" | "flare" | "healT">>;
type Fx = ReturnType<typeof createFx>["fx"];

export interface WizardDeps {
  scene: THREE.Scene;
  world: World;
  tower: Level["tower"];
  npcs: Npc[];
  state: GameState;
  feedback: Feedback;
  sfx: Sfx;
  fx: Fx;
  knight: () => Player;
}

export function createWizard({
  scene,
  world,
  tower,
  npcs,
  state,
  feedback,
  sfx,
  fx,
  knight,
}: WizardDeps): Wizard {
  const stand = tower.osric;
  const spec = villager("wizard");
  const person = makePerson(scene, spec.seed, {
    ...spec.o,
    page: personPage(spec.name),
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
    const player = knight();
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
}

export interface MagicDeps {
  scene: THREE.Scene;
  tower: Level["tower"];
  fx: Fx;
  sfx: Sfx;
  wizard: Wizard;
}

export function createMagic({ scene, tower, fx, sfx, wizard }: MagicDeps) {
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
  const spell = new Timer(() => 5 + Math.random() * 3, 3, { strict: true });
  let flash = 0;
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
  const castSpell = (dt: number, talking: boolean, knight: THREE.Vector3) => {
    // the spell: every few seconds (unless he's talking to you): the staff flares, sparks spiral up, a chime
    flash = decay(flash, 1.6, dt);
    if (!talking && spell.tick(dt)) {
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
      if (knight.distanceTo(stand) < 16) {
        sfx.spell();
      }
    }
  };
  return {
    update(dt: number, time: number, talking: boolean, knight: THREE.Vector3) {
      const near = knight.distanceTo(stand) < 40;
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
      castSpell(dt, talking, knight);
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
}
