// A person's look, rolled from a seed and an outfit and finished with a named person's overrides:
// the same seed always rolls the same look, so a page can be baked from it.
import type { Rng } from "@df/core/math/random.ts";
import { rng } from "@df/render/material/psx.ts";
import { shadeHex } from "@df/render/texture/paint.ts";
import type { Outfit } from "../../content/outfits.ts";
import { HAIR, OUTFITS, SKIN, STREET_OUTFITS } from "../../content/outfits.ts";

export interface PersonOpts {
  outfit?: string;
  umb?: "clear" | "color" | "none";
  phone?: boolean;
  smoke?: boolean;
  seed?: number;
  hairStyle?: string;
  female?: boolean;
  top?: string | string[];
  mask?: boolean;
  hood?: boolean;
  helmet?: boolean;
  bag?: boolean;
  backpack?: boolean;
  noBag?: boolean;
  seated?: boolean;
  page?: string;
  amb?: number;
  sunK?: { value: number };
  headScale?: number;
  look?: Partial<PersonLook>;
}

/** A person's look as rolled from the seed and the outfit, plus the extras only a named person's overrides set. */
interface RolledLook {
  kind: string;
  top: string;
  skin: string;
  hair: string;
  shoe: string;
  bottom: string;
  inner?: string;
  tie: string;
  hips: string;
  legs?: string;
  tights: string;
  short?: boolean;
  trim: string;
  print: string | null;
  band?: boolean;
  sneaker: boolean;
  mask: boolean;
  glasses: boolean;
  hood?: boolean;
  helmet?: boolean;
  hat: string;
  bag: string;
  iris: string;
  lashes: boolean;
  lipstick: boolean;
  stubble: boolean;
  pocketSq: string | null;
  necklace: boolean;
  watch: boolean;
  swoosh: string;
  beard?: boolean;
  moustache?: boolean;
  beardCol?: string;
  longBeard?: boolean;
  hoodCol?: string;
  collarCol?: string;
  kettle?: boolean;
  mail?: boolean;
  gloves?: boolean;
  bagLogo?: string;
  hatLogo?: string;
}

/** The finished look: the rolled one with its derived parts (tie stripe, hair style, fringe, hat kind). */
export interface PersonLook extends RolledLook {
  tie2: string;
  hairStyle: string;
  fringe: boolean;
  knit: boolean;
  wizardHat: boolean;
}

/** Picks one entry of a palette at random (a lone colour is returned as is). */
type Picker = (a: string | string[]) => string;

// build one person. o: { outfit, umb: 'clear'|'color'|'none', phone, smoke, seed, hairStyle, ... }
// the random part of a person's look: skin, hair, clothes colours, accessories (the r() calls run in this order)
function rollLook(
  opts: PersonOpts,
  rand: Rng,
  pick: Picker,
  kind: string,
  outfit: Outfit,
  top: string,
  female: boolean
): RolledLook {
  return {
    kind,
    top,
    skin: pick(SKIN),
    hair: pick(outfit.young ? HAIR.slice(0, 5) : HAIR),
    shoe: pick(outfit.shoe),
    bottom: outfit.bottom === "same" ? top : pick(outfit.bottom),
    inner: outfit.inner,
    tie: pick(["#8a1a2a", "#1a2a6a", "#2a2a2a", "#6a4a1a"]),
    hips: outfit.hips,
    legs: outfit.legs,
    tights: pick(["#1a1418", "#3a2e2a", "#c8a890"]),
    short: outfit.short,
    trim: pick(outfit.trim || ["#fff"]),
    print:
      rand() < 0.6 ? pick(["#ff3ab0", "#3affe8", "#ffd23a", "#ffffff"]) : null,
    band: outfit.band,
    sneaker: kind === "hoodie" || kind === "tee" || kind === "puffer",
    mask: opts.mask ?? rand() < 0.28,
    glasses: rand() < 0.2,
    hood: outfit.hood && (opts.hood ?? rand() < 0.35),
    helmet: opts.helmet,
    hat: opts.helmet
      ? pick(["#e8e8e8", "#d02a2a", "#1a1a1a"])
      : pick(["#1a1a1a", "#2a3a6a", "#c8c0b0", "#8a2a2a"]),
    bag: pick(["#1a1a1a", "#5a3a22", "#c8c0b0", "#2a2a3a"]),
    iris: pick(["#3a2418", "#2a1c14", "#4a3424", "#2a3a4a"]),
    lashes: female,
    lipstick: female && rand() < 0.4,
    stubble: !(female || outfit.young) && rand() < 0.3,
    pocketSq: rand() < 0.4 ? pick(["#f0f0f0", "#c02a3a", "#2a6ac0"]) : null,
    necklace: rand() < 0.4,
    watch: rand() < 0.35,
    swoosh: pick(["#c02a2a", "#2a5ad0", "#1a1a1a", "#e8a020"]),
  };
}

// the look's derived parts: the tie's stripe, collar colour, hair style, whether a knit cap or wizard hat is worn
function finishLook(
  look: RolledLook & Partial<PersonLook>,
  opts: PersonOpts,
  rand: Rng,
  pick: Picker,
  kind: string,
  outfit: Outfit,
  top: string,
  female: boolean
): asserts look is PersonLook {
  Object.assign(look, opts.look || {});
  look.tie2 = shadeHex(look.tie, 1.7);
  let collarCol: string | undefined = top;
  if (opts.look?.collarCol) {
    ({ collarCol } = opts.look);
  } else if (kind === "suit" || kind === "officeLady") {
    collarCol = outfit.inner;
  } else if (kind === "hero") {
    collarCol = "#ef7a2a";
  }
  look.collarCol = collarCol;
  const styles = female
    ? ["bob", "long", "tail", "bun", "short"]
    : ["short", "short", "buzz", "short", "cap"];
  look.hairStyle = opts.hairStyle || look.hairStyle || pick(styles);
  look.fringe =
    opts.look?.fringe ?? (look.hairStyle !== "buzz" && rand() < 0.6);
  if (look.hood || opts.helmet) {
    look.hairStyle = "short";
  }
  look.knit = look.hairStyle === "knit";
  look.wizardHat = look.hairStyle === "wizard";
}

// the look pipeline, split out of makePerson so the bake can run it
// without a scene: same seed, same rng call order, same pixels out
export function deriveLook(seed: number, opts: PersonOpts) {
  const rand = rng(seed * 7919 + 13);
  const pick: Picker = (a) =>
    Array.isArray(a) ? a[Math.trunc(rand() * a.length)] : a;
  const kind = opts.outfit || pick(STREET_OUTFITS);
  const outfit = OUTFITS[kind];
  const top = pick(opts.top || outfit.top);
  const femaleRoll = rand();
  const female =
    opts.female ??
    (kind === "officeLady" ||
      kind === "sailor" ||
      (kind !== "suit" &&
        kind !== "gakuran" &&
        kind !== "worker" &&
        femaleRoll < 0.45));
  const look = rollLook(opts, rand, pick, kind, outfit, top, female);
  finishLook(look, opts, rand, pick, kind, outfit, top, female);
  return { r: rand, kind, F: outfit, female, look };
}
