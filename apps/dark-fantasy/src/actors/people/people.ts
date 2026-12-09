// PS1-style people. Each one is a rigid segmented body like the characters of that era: tapered
// 6-10 sided limbs, a lofted torso, a lathe head with a little nose, collars and thumbs, and one
// small hand-painted 128x128 texture holding the face, hair, clothes and shoes (shading painted in).
import { villager } from "../../content/villagers.ts";
import type { OutfitKind } from "../../content/outfits.ts";
import * as THREE from "three";
import { mat } from "@df/render/material/material.ts";
import { spriteIsBaked, spriteTex } from "@df/render/texture/textures.ts";
import type { GeoName } from "./geo.ts";
import { GEO } from "./geo.ts";
import type { PersonOpts } from "./looks.ts";
import { deriveLook } from "./looks.ts";
import { paint, personPage } from "./paint.ts";
import { clearUmb, UMB_COLORS, umbTex } from "./umbrella.ts";
import { jointRig } from "@df/runtime/rig/joints.ts";

/** A built person: the rig's joints, its walk state, and the poses held over the walk cycle. */
export interface Person {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  /** [upper, lower] per leg and per arm */
  legs: THREE.Group[][];
  arms: THREE.Group[][];
  umb: THREE.Group | null;
  phase: number;
  scale: number;
  /** arm poses that override the swing, keyed `arm0` / `arm1`: [upper, lower] rotations */
  fixed: Record<string, number[]>;
  seed: number;
  stride: number;
  seated?: boolean;
  wave?: boolean;
  /** extra head turn while standing still */
  look?: number;
}

/** one of the content's villagers (content/villagers.ts) as a person, its page named for it */
export function makeVillager(
  scene: THREE.Scene,
  name: string,
  sunK: { value: number }
) {
  const spec = villager(name);
  return makePerson(scene, spec.seed, {
    ...spec.o,
    page: personPage(spec.name),
    sunK,
  });
}

export function makePerson(
  parent: THREE.Scene,
  seed: number,
  opts: PersonOpts
): Person {
  const { r: rand, kind, F: outfit, female, look } = deriveLook(seed, opts);
  // named people (the page option) take their texture from the sprite
  // register when the files served one — the bake proves those bytes are
  // the canvas's. The paint always runs, so r advances exactly as it
  // always did and the rest of the body never notices the swap.
  const painted = paint(look, rand);
  const tex =
    opts.page && spriteIsBaked(opts.page) ? spriteTex(opts.page) : painted;
  const bodyMat = mat({ map: tex, amb: opts.amb ?? 0.22, sunK: opts.sunK });
  const doubleMat = mat({
    map: tex,
    side: THREE.DoubleSide,
    amb: opts.amb ?? 0.22,
    sunK: opts.sunK,
  });

  const rig = () => {
    const { root, body, joint, part } = jointRig(); // the body: bob and sway
    const scale = (female ? 0.92 : 0.98) * (0.95 + rand() * 0.08);
    root.scale.setScalar(scale);
    const hips = joint("hips", "body", 0, 0.94, 0);
    part("hips", GEO[look.hips], doubleMat);
    const torso = joint("torso", "hips", 0, 0.07, 0);
    part("torso", GEO[outfit.torso], bodyMat);
    const head = joint("head", "torso", 0, 0.48, 0);
    head.scale.setScalar(opts.headScale ?? 1.1); // a slightly big head reads better at this size
    part("head", GEO.head, bodyMat);
    return { root, scale, body, hips, torso, head, joint, part };
  };
  const { root, scale, body, hips, torso, head, joint, part } = rig();
  const collarGeo = () => {
    const collarByKind: Record<OutfitKind, GeoName | null> = {
      fisher: "collarStand",
      baker: look.hood ? null : "collarStand",
      guard: "collarStand",
      robe: look.hood ? null : "hoodDown",
      digger: look.hood ? null : "hoodDown",
      wizard: null,
    };
    const collar = collarByKind[kind];
    if (collar) {
      torso.add(new THREE.Mesh(GEO[collar], doubleMat));
    }
  };
  collarGeo();
  const hairGeo = () => {
    const style = look.hairStyle;
    if (look.hood) {
      head.add(new THREE.Mesh(GEO.hood, doubleMat));
    } else if (opts.helmet) {
      if (look.kettle) {
        head.add(new THREE.Mesh(GEO.kettle, bodyMat));
        head.add(new THREE.Mesh(GEO.kettleBrim, bodyMat));
      } else {
        head.add(new THREE.Mesh(GEO.helmet, bodyMat));
      }
    } else if (style === "bob" || style === "long") {
      head.add(new THREE.Mesh(GEO[style], doubleMat));
    } else if (style === "tail") {
      head.add(new THREE.Mesh(GEO.bob, doubleMat));
      const tail = new THREE.Mesh(GEO.tail, bodyMat);
      tail.position.set(0, 0.2, -0.12);
      tail.rotation.x = 0.35;
      head.add(tail);
    } else if (style === "bun") {
      head.add(new THREE.Mesh(GEO.bob, doubleMat));
      const bun = new THREE.Mesh(GEO.bun, bodyMat);
      bun.position.set(0, 0.25, -0.08);
      head.add(bun);
    } else if (style === "cap") {
      head.add(new THREE.Mesh(GEO.cap, bodyMat));
      head.add(new THREE.Mesh(GEO.brim, bodyMat));
    } else if (style === "knit") {
      head.add(new THREE.Mesh(GEO.cap, bodyMat)); // a knitted cap: no peak
    } else if (style === "wizard") {
      head.add(new THREE.Mesh(GEO.wizHat, doubleMat));
      head.add(new THREE.Mesh(GEO.wizBrim, bodyMat));
    }
    if (look.longBeard) {
      head.add(new THREE.Mesh(GEO.longBeard, bodyMat));
    }
  };
  hairGeo();
  const limbs = () => {
    const limb = (
      name: string,
      limbParent: "hips" | "torso",
      x: number,
      y: number,
      geoA: GeoName,
      geoB: GeoName,
      lenA: number
    ) => {
      const upper = joint(name, limbParent, x, y, 0);
      part(name, GEO[geoA], bodyMat);
      const lower = joint(`${name}Low`, name, 0, -lenA, 0);
      part(`${name}Low`, GEO[geoB], bodyMat);
      return [upper, lower];
    };
    const legs = [-1, 1].map((side) =>
      limb(`leg${side}`, "hips", 0.09 * side, -0.02, "thigh", "shin", 0.42)
    );
    const shoulderX = outfit.torso === "slim" ? 0.175 : 0.188;
    const arms = [-1, 1].map((side) => {
      const [a, b] = limb(
        `arm${side}`,
        "torso",
        shoulderX * side,
        0.4,
        "upper",
        side < 0 ? "foreL" : "foreR",
        0.28
      );
      a.rotation.z = -0.07 * side;
      return [a, b];
    });
    return { legs, arms };
  };
  const { legs, arms } = limbs();
  const bags = () => {
    // bags
    const bagR = rand();
    if (opts.bag !== false && !opts.seated) {
      if (opts.backpack || (!opts.noBag && bagR < 0.18)) {
        const bag = new THREE.Mesh(GEO.backpack, bodyMat);
        bag.position.set(0, 0.25, -0.18);
        torso.add(bag);
      } else if (opts.noBag) {
        /* none */
      } else if (bagR < 0.38) {
        const bag = new THREE.Mesh(GEO.shoulderBag, bodyMat);
        bag.position.set(-0.22, -0.08, 0.0);
        hips.add(bag);
      } else if (bagR < 0.48) {
        const bag = new THREE.Mesh(GEO.shopBag, bodyMat);
        bag.position.set(0, -0.33, 0.02);
        arms[0][1].add(bag);
      }
    }
  };
  bags();
  const umbrella = () => {
    // umbrella in the right hand (held in front of the chest)
    let umbKind = opts.umb;
    if (!umbKind) {
      if (rand() < 0.55) {
        umbKind = "clear";
      } else if (rand() < 0.72) {
        umbKind = "color";
      } else {
        umbKind = "none";
      }
    }
    const stride = look.hips === "gown" ? 0.55 : 0.7;
    const person: Person = {
      root,
      body,
      hips,
      torso,
      head,
      legs,
      arms,
      umb: null,
      phase: rand() * 6.28,
      scale,
      fixed: {},
      seed,
      stride,
    };
    return { umbKind, p: person };
  };
  const { umbKind, p: person } = umbrella();
  const umbUse = () => {
    if (umbKind !== "none" && !look.hood) {
      const umb = new THREE.Group();
      umb.position.set(0.15, 0.06, 0.3);
      torso.add(umb);
      const canopyMat =
        umbKind === "clear"
          ? clearUmb()
          : mat({
              map: umbTex(Math.trunc(rand() * UMB_COLORS.length)),
              side: THREE.DoubleSide,
            });
      const stick = new THREE.Mesh(GEO.stick, STICK);
      stick.position.y = 0.4;
      umb.add(stick);
      const canopy = new THREE.Mesh(GEO.canopy, canopyMat);
      canopy.position.y = 0.95;
      umb.add(canopy);
      person.umb = umb;
      person.fixed.arm1 = [-0.2, -1.35];
    }
  };
  umbUse();
  parent.add(root);
  return person;
}

const STICK = mat({ color: "#2a2a2e" });

// pose helpers
export function seat(
  person: Person,
  { legs = -1.45, knees = 1.45, arms = [-0.7, -0.8] } = {}
) {
  person.seated = true;
  for (const [a, b] of person.legs) {
    a.rotation.x = legs;
    b.rotation.x = knees;
  }
  person.fixed.arm0 = arms;
  person.fixed.arm1 = arms;
}
