// The knight's picture: pose and skin him from his state, the scarf, the
// shade the sun probe gives, the blob shadow on whatever is underneath.
import { damp, wrapA } from "@df/core/math/scalar.ts";
import { waveY } from "@df/sim/water.ts";
import { clamp } from "@df/core/math/scalar.ts";
import { skinHero } from "@df/runtime/hero/rig.ts";
import { updateScarf } from "@df/runtime/hero/cloth.ts";
import { placeShadow, shadowShrink } from "@df/runtime/fx/shadow.ts";
import { ATTACKS } from "./knight-clips.ts";
import type { Player } from "./player.ts";

// the picture: pose and skin the knight, the scarf, the shade, the blob shadow
export function animateKnight(knight: Player, dt: number, t: number) {
  const groundSpeed = Math.hypot(knight.vel.x, knight.vel.z);
  knight.root.position.copy(knight.pos);
  knight.root.rotation.y = knight.facing;
  let lookYaw: number | null = null,
    lookPitch = 0;
  if (knight.lookAt) {
    const dx = knight.lookAt.x - knight.pos.x,
      dz = knight.lookAt.z - knight.pos.z,
      dist = Math.hypot(dx, dz);
    lookYaw = wrapA(Math.atan2(dx, dz) - knight.facing);
    lookPitch = -clamp(
      Math.atan2(knight.lookAt.y - (knight.pos.y + 1.6), dist) * 0.6,
      -0.4,
      0.5
    );
    if (Math.abs(lookYaw) > 1.9) {
      lookYaw = null;
    }
  }
  const surf = waveY(knight.pos.x, knight.pos.z, t, knight.w.waterY);
  const { anim } = knight.hero;
  anim.update(dt, {
    speed: groundSpeed,
    grounded: knight.grounded,
    vy: knight.vel.y,
    land: knight.landT,
    dash: knight.dashT,
    push: knight.pushing,
    skid: knight.skid,
    bank: knight.bank,
    accel: knight.accel,
    swim: knight.swim,
    dive: knight.dive,
    divePitch: clamp(-knight.vel.y * 0.12, -0.6, 0.6),
    strokePhase: knight.stroke,
    mantle: knight.mantle ? Math.min(1, knight.mantle.t) : -1,
    lookYaw,
    lookPitch,
    talking: knight.talking,
    surprise: knight.surprise,
    t,
    drawn: knight.drawnT > 0 && !knight.swim,
    hurt: knight.hurtT,
    down: knight.downedT,
    attack: knight.attack
      ? {
          step: knight.attack.step,
          f: Math.min(1, knight.attack.t / ATTACKS[knight.attack.step].dur),
          w:
            (knight.attack.chain ? 1 : Math.min(1, knight.attack.t / 0.05)) *
            (knight.attack.queued
              ? 1
              : Math.min(
                  1,
                  (ATTACKS[knight.attack.step].dur - knight.attack.t) / 0.12 +
                    0.15
                )),
        }
      : null,
  });
  skinHero(knight.hero);
  knight.root.visible = !(
    knight.invulnT > 0 &&
    knight.hurtT <= 0 &&
    knight.downedT <= 0 &&
    Math.floor(knight.invulnT * 14) % 2 === 0
  ); // blink while the grace lasts

  const lit =
    knight.w.sunlit([knight.pos.x, knight.pos.y + 1.5, knight.pos.z]) &&
    !knight.dive
      ? 1
      : 0.15;
  knight.sunUniform.value += (lit - knight.sunUniform.value) * damp(8, dt);

  // what's underneath (anything: the ground, a crate, the boat)
  const hit = knight.ray(
    { x: knight.pos.x, y: knight.pos.y + 0.6, z: knight.pos.z },
    { x: 0, y: -1, z: 0 },
    14
  );
  const groundY = hit ? knight.pos.y + 0.6 - hit.timeOfImpact : -99;
  knight.groundY = groundY;
  const hgt = Math.max(0, knight.pos.y - groundY),
    shadowScale = shadowShrink(hgt, 0.13, 0.4);
  placeShadow(knight.shadow, knight.pos.x, groundY, knight.pos.z);
  knight.shadow.scale.set(shadowScale, 1, shadowScale);
  knight.shadow.visible = hit !== null && hgt < 8 && groundY > surf - 0.05;
  updateScarf(knight.hero, dt, t, Math.max(groundY, -5), knight.swim);
}
