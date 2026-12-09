// Hollowmere's tile atlas: the painters of every tile family (painters/*.ts) gathered into one
// table, the tile list and its rect splits, the tiles cut out or kept unquantised, and the rune
// sprite. The machinery that lays these out and cuts them lives in render/texture/textures.ts.
import type { AtlasSpec } from "@df/render/texture/textures.ts";
import { defineSprite } from "@df/render/texture/textures.ts";
import { CLOTH } from "./cloth.ts";
import { GROUND } from "./ground.ts";
import type { Ctx } from "./kit.ts";
import { MASONRY } from "./masonry.ts";
import { OPENINGS } from "./openings.ts";
import { PLANTS } from "./plants.ts";
import { PROPS } from "./props.ts";
import { TIMBER } from "./timber.ts";
import { ringAngle } from "@df/core/math/ring.ts";

const PAINT = {
  ...GROUND,
  ...MASONRY,
  ...OPENINGS,
  ...TIMBER,
  ...PLANTS,
  ...CLOTH,
  ...PROPS,
};
(PAINT as Partial<typeof PAINT>).window_ = undefined;
const CUT = new Set([
  "doorArch",
  "leaves",
  "bush",
  "frond",
  "awning",
  "pine",
  "shadow",
  "fire",
  "deadTree",
  "reeds",
  "fence",
  "portcullis",
  "banner",
  "tatter",
  "doorLeaf",
  "gateLeaf",
  "smoke",
  "net",
  "castleWin",
  "slit",
  "glass",
]);
const NO_QUANT = new Set(["shadow", "ball", "ball2", "fire", "ember"]);

export function atlasSpec(): AtlasSpec {
  const tiles: AtlasSpec["tiles"] = {};
  // a placeholder rect, read once and cleared so it is split into smaller tiles instead of painted
  const takePlaceholder = (name: string) => {
    const rect = tiles[name];
    if (!rect) {
      throw new Error(`atlasSpec: no placeholder tile ${name}`);
    }
    tiles[name] = undefined;
    return rect;
  };
  const order = [
    "grass",
    "dirt",
    "cobble",
    "sand",
    "rock",
    "rockGrass",
    "flowers",
    "stone",
    "plaster",
    "window",
    "_doorSigns",
    "roof",
    "planks",
    "crate",
    "bark",
    "barrel",
    "leaves",
    "bush",
    "frond",
    "palmTrunk",
    "water",
    "awning",
    "sail",
    "hull",
    "iron",
    "lamp",
    "wood",
    "pine",
    "grassDark",
    "seaRock",
    "clay",
    "_small",
    "brick",
    "rug",
    "sack",
    "quilt",
    "books",
    "fire",
    "plasterIn",
    "wainscot",
    "windowIn",
    "castle",
    "_lancets",
    "glass",
    "banner",
    "grave",
    "deadTree",
    "reeds",
    "fence",
    "mud",
    "portcullis",
    "gate",
    "_signs2",
    "tatter",
    "castleTop",
    "skulls",
    "roofRed",
    "roofPlum",
    "roofTeal",
    "_leaves2",
    "smoke",
    "bronze",
    "hay",
    "net",
    "pumpkin",
    "urn",
    "blade",
    "snow",
    "canopy",
    "fields",
    "_doorArch",
  ];
  order.forEach((tileName, i) => {
    tiles[tileName] = [(i % 8) * 64, Math.floor(i / 8) * 64, 64, 64];
  });
  const doorSigns = takePlaceholder("_doorSigns");
  const doorArch = takePlaceholder("_doorArch");
  tiles.doorArch = [doorArch[0], doorArch[1], 32, 64]; // the door alone, see-through round its arch (for stone walls)
  tiles.door = [doorSigns[0], doorSigns[1], 32, 64];
  tiles.signFish = [doorSigns[0] + 32, doorSigns[1], 32, 32];
  tiles.signBread = [doorSigns[0] + 32, doorSigns[1] + 32, 32, 32];
  const small = takePlaceholder("_small");
  tiles.shadow = [small[0], small[1], 32, 32];
  tiles.ball = [small[0] + 32, small[1], 32, 32];
  tiles.ball2 = [small[0], small[1] + 32, 32, 32];
  const lancets = takePlaceholder("_lancets");
  tiles.castleWin = [lancets[0], lancets[1], 32, 64];
  tiles.slit = [lancets[0] + 32, lancets[1], 32, 64];
  const signs2 = takePlaceholder("_signs2");
  const leaves2 = takePlaceholder("_leaves2");
  tiles.doorLeaf = [leaves2[0], leaves2[1], 32, 64];
  tiles.gateLeaf = [leaves2[0] + 32, leaves2[1], 32, 64];
  tiles.signTankard = [signs2[0], signs2[1], 32, 32];
  tiles.signSkull = [signs2[0] + 32, signs2[1], 32, 32];
  tiles.candle = [signs2[0], signs2[1] + 32, 32, 32];
  tiles.ember = [signs2[0] + 32, signs2[1] + 32, 32, 32];

  return { tiles, paint: PAINT, cut: CUT, noQuant: NO_QUANT };
}

// the rune circle: violet-magenta lines inked over a dark indigo outline, so
// it reads on the pale paving. A registered sprite (main.ts binds it to the
// plaza decal; tools/bake-textures.ts files it as a PNG).
export function paintRune(ctx: Ctx) {
  const draw = (col: string, lineWidth: number, grow: number) => {
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = lineWidth;
    for (const radius of [60, 52, 30]) {
      ctx.beginPath();
      ctx.arc(64, 64, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let k = 0; k <= 8; k += 1) {
      const angle = (k * Math.PI * 2 * 3) / 8 - Math.PI / 2;
      const x = 64 + Math.cos(angle) * 52,
        y = 64 + Math.sin(angle) * 52;
      if (k === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    for (let k = 0; k < 16; k += 1) {
      const angle = ringAngle(k, 16),
        x = 64 + Math.cos(angle) * 56,
        y = 64 + Math.sin(angle) * 56;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillRect(-1 - grow, -3 - grow, 2 + 2 * grow, 6 + 2 * grow);
      if (k % 2) {
        ctx.fillRect(-3 - grow, -1 - grow, 6 + 2 * grow, 2 + 2 * grow);
      } else {
        ctx.fillRect(-3 - grow, 1 - grow, 4 + 2 * grow, 2 + 2 * grow);
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(64, 64, 8 + grow, 0, Math.PI * 2);
    ctx.fill();
  };
  draw("#1c0848", 5.5, 1.5);
  draw("#d860ff", 2.5, 0);
}
defineSprite("rune", 128, 128, paintRune);
