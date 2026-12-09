// The cloth banners: one in the square on the way up to the avenue, and a
// pair in the keep's courtyard either side of the way in (so the view to the
// hall stays open), flapping in a gusty breeze off the mere. The knight
// brushes them aside, and the sword's swing catches them.
import * as THREE from "three";
import { Banner } from "@df/runtime/props/banner.ts";
import type { Physics } from "@df/sim/physics.ts";
import type { World } from "@df/sim/world.ts";
import { bannerTexture } from "../../presentation/banner-art.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import { KEEP_Y } from "../../content/heights.ts";

type BannerUpdate = Parameters<Banner["update"]>;

export interface BannerDeps {
  scene: THREE.Scene;
  phys: Physics;
  world: World;
  sfx: Sfx;
}

export function createBanners({ scene, phys, world, sfx }: BannerDeps) {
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
          pos: new THREE.Vector3(side * 4.9, KEEP_Y, -72.0),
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
  return {
    list: banners,
    update(
      dt: number,
      t: number,
      body: BannerUpdate[2],
      blade: BannerUpdate[3]
    ) {
      const wind = windAt(t);
      for (const banner of banners) {
        banner.update(dt, t, body, blade, wind);
      }
    },
  };
}
