// The dusk sky: a band that wraps round the dome, with stars, torn clouds, the pale moon and jagged
// mountains in the haze, and the fog colours of night and dawn.
import * as THREE from "three";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import { texFromCanvas } from "@df/render/texture/canvas.ts";
import { ps1Texture, rng } from "@df/render/material/psx.ts";
import type { Ctx } from "./kit.ts";

// ---------- sky: a band that wraps round the dome; v = 0 is 30 degrees below the horizon, 1 the zenith ----------
// Night over Hollowmere: deep indigo overhead, a bruised violet glow along the horizon, stars, torn clouds
// lit at their edges, a big pale moon where the light comes from, and jagged mountains in the haze.
export const SKY_EL0 = -30,
  SKY_EL1 = 90;
export const FOG_COLOR = "#7a5a9a",
  DAWN_FOG = "#f0c8b0";
const SKY_W = 256,
  SKY_H = 128;
const skyElevRow = (elev: number) =>
  Math.round(SKY_H * (1 - (elev - SKY_EL0) / (SKY_EL1 - SKY_EL0)));

interface SkyColours {
  top: THREE.Color;
  mid: THREE.Color;
  low: THREE.Color;
  glow: THREE.Color;
  fog: THREE.Color;
}

// the sky's colour at row y: indigo overhead down through violet to a glow at the horizon, then fog below it
function skyRowColour(y: number, horizon: number, cols: SkyColours) {
  const { top, mid, low, glow, fog } = cols;
  if (y >= horizon) {
    return fog.clone();
  }
  const t = y / horizon;
  if (t < 0.55) {
    return top.clone().lerp(mid, t / 0.55);
  }
  if (t < 0.9) {
    return mid.clone().lerp(low, (t - 0.55) / 0.35);
  }
  return low.clone().lerp(glow, (t - 0.9) / 0.1);
}

function paintSkyGradient(ctx: Ctx, horizon: number, dawn: boolean) {
  const cols: SkyColours = {
    top: new THREE.Color(dawn ? "#3a78d8" : "#1a2468"),
    mid: new THREE.Color(dawn ? "#86b0f0" : "#4a3a96"),
    low: new THREE.Color(dawn ? "#ffc0a0" : "#c45a8a"),
    glow: new THREE.Color(dawn ? "#fff0b0" : "#ff9a6a"),
    fog: new THREE.Color(dawn ? DAWN_FOG : FOG_COLOR),
  };
  for (let y = 0; y < SKY_H; y += 1) {
    ctx.fillStyle = `#${skyRowColour(y, horizon, cols).getHexString()}`;
    ctx.fillRect(0, y, SKY_W, 1);
  }
}

// stars, thicker toward the zenith
function paintSkyStars(ctx: Ctx, rand: Rng, horizon: number, dawn: boolean) {
  for (let i = 0; i < (dawn ? 0 : 260); i += 1) {
    const y = Math.floor(rand() ** 1.6 * (horizon - 10)),
      x = Math.floor(rand() * SKY_W);
    ctx.fillStyle = pick(rand, ["#ffffff", "#c8d4ff", "#8a96c8", "#6a76a8"]);
    ctx.fillRect(x, y, 1, 1);
  }
}

// the moon's face colour at an offset (x, y) from its centre
function moonFaceColour(x: number, y: number, dist: number, dawn: boolean) {
  const crater =
    !dawn &&
    (Math.sin(x * 1.7 + y * 2.3) > 0.6 || Math.hypot(x + 2, y * 1.6 - 1) < 2.2);
  if (crater) {
    return "#d8dcf0";
  }
  if (dist < 6) {
    return "#ffffff";
  }
  return dawn ? "#fff4b0" : "#eef0ff";
}

function moonHaloColour(dist: number, dawn: boolean) {
  if (dawn) {
    return dist < 11 ? "rgba(255,240,170,0.6)" : "rgba(255,220,150,0.3)";
  }
  return dist < 11 ? "rgba(220,225,255,0.45)" : "rgba(180,190,255,0.22)";
}

// the moon, where the light comes from
function paintSkyMoon(ctx: Ctx, moonDir: THREE.Vector3, dawn: boolean) {
  const azimuth = Math.atan2(moonDir.z, moonDir.x),
    moonEl = (Math.asin(moonDir.y / moonDir.length()) * 180) / Math.PI;
  const moonX = ((((azimuth / (Math.PI * 2)) % 1) + 1) % 1) * SKY_W,
    moonY = skyElevRow(moonEl);
  for (let y = -16; y <= 16; y += 1) {
    for (let x = -16; x <= 16; x += 1) {
      const dist = Math.hypot(x, y * 1.6),
        skyX = ((Math.round(moonX + x) % SKY_W) + SKY_W) % SKY_W,
        skyY = moonY + y;
      if (dist < 8) {
        ctx.fillStyle = moonFaceColour(x, y, dist, dawn);
        ctx.fillRect(skyX, skyY, 1, 1);
      } else if (dist < 16 && ((x + y) % 2 === 0 || dist < 11)) {
        ctx.fillStyle = moonHaloColour(dist, dawn);
        ctx.fillRect(skyX, skyY, 1, 1);
      }
    }
  }
}

// a cloud pixel: pale on top, dark underneath
function cloudColour(j: number, rad: number, dawn: boolean) {
  if (dawn) {
    if (j < -rad * 0.6) {
      return "#ffffff";
    }
    return j < -1 ? "#ffe0d0" : "#f0b0a8";
  }
  if (j < -rad * 0.6) {
    return "#e8a0c0";
  }
  return j < -1 ? "#7a5aa0" : "#5a4686";
}

// a puff of cloud: rows of pixels in a flattened ellipse
function cloudPuff(ctx: Ctx, x: number, y: number, rad: number, dawn: boolean) {
  for (let j = -Math.ceil(rad); j <= 0; j += 1) {
    for (let k = -Math.ceil(rad * 1.8); k <= Math.ceil(rad * 1.8); k += 1) {
      if ((k / 1.8) ** 2 + j * j <= rad * rad) {
        ctx.fillStyle = cloudColour(j, rad, dawn);
        ctx.fillRect(
          ((Math.round(x + k) % SKY_W) + SKY_W) % SKY_W,
          Math.round(y + j),
          1,
          1
        );
      }
    }
  }
}

// torn clouds: dark bodies, moonlit rims
function paintCloud(
  ctx: Ctx,
  rand: Rng,
  cx: number,
  cy: number,
  spread: number,
  dawn: boolean
) {
  for (let i = 0; i < spread * 1.6; i += 1) {
    const x = cx + (rand() - 0.5) * spread,
      rad = 1.5 + rand() * 2.6 * (1 - Math.abs(x - cx) / spread),
      y = cy - rand() * rad * 0.6;
    cloudPuff(ctx, x, y, rad, dawn);
  }
}

// jagged mountains in the haze, two ranges
function paintSkyMountains(
  ctx: Ctx,
  rand: Rng,
  horizon: number,
  dawn: boolean
) {
  const ranges: [number, string, number][] = dawn
    ? [
        [0, "#a890c0", 12],
        [1, "#7a6aa0", 7],
      ]
    : [
        [0, "#6a4a8a", 12],
        [1, "#4a3670", 7],
      ];
  for (const [layer, col, hmax] of ranges) {
    let hgt = 3;
    for (let x = 0; x < SKY_W; x += 1) {
      hgt += (rand() - 0.5) * 2.2 + (x % 23 === 0 ? (rand() - 0.3) * 6 : 0);
      hgt = Math.max(1, Math.min(hmax, hgt));
      const ridgeHeight = Math.round(
        hgt * (0.7 + 0.3 * Math.sin(x * 0.11 + layer * 2))
      );
      ctx.fillStyle = col;
      ctx.fillRect(x, horizon - ridgeHeight, 1, ridgeHeight + 1);
      if (layer === 0 && rand() < 0.3) {
        ctx.fillStyle = "#9a70b0";
        ctx.fillRect(x, horizon - ridgeHeight, 1, 1);
      }
    }
  }
}

export function makeSky(moonDir: THREE.Vector3, dawn = false) {
  const width = SKY_W,
    height = SKY_H;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) {
    throw new Error("makeSky: no 2d context");
  }
  const rand = rng(77);
  const horizon = skyElevRow(0);
  paintSkyGradient(ctx, horizon, dawn);
  paintSkyStars(ctx, rand, horizon, dawn);
  paintSkyMoon(ctx, moonDir, dawn);
  for (let i = 0; i < 6; i += 1) {
    paintCloud(
      ctx,
      rand,
      rand() * width,
      horizon - 6 - rand() * 20,
      10 + rand() * 16,
      dawn
    );
  }
  for (let i = 0; i < 3; i += 1) {
    paintCloud(
      ctx,
      rand,
      rand() * width,
      horizon - 32 - rand() * 20,
      8 + rand() * 10,
      dawn
    );
  }
  paintSkyMountains(ctx, rand, horizon, dawn);
  ps1Texture(ctx, width, height, { colors: 32, mottle: 0, dither: 12 });
  const tex = texFromCanvas(canvas, true);
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
