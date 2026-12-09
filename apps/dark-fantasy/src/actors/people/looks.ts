// A person's look, rolled from a seed and an outfit and finished with a named person's overrides:
// the same seed always rolls the same look, so a page can be baked from it.
import type { Rng } from "@df/core/math/random.ts";
import { rng } from "@df/core/math/random.ts";
import type { Outfit, OutfitKind } from "../../content/outfits.ts";
import { HAIR, OUTFITS, SKIN } from "../../content/outfits.ts";

export interface PersonOpts {
  outfit: OutfitKind;
  umb?: "clear" | "color" | "none";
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
  kind: OutfitKind;
  top: string;
  skin: string;
  hair: string;
  shoe: string;
  bottom: string;
  hips: Outfit["hips"];
  trim: string;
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
  watch: boolean;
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

/** The finished look: the rolled one with its derived parts (hair style, fringe, hat kind). */
export interface PersonLook extends RolledLook {
  hairStyle: string;
  fringe: boolean;
  knit: boolean;
  wizardHat: boolean;
}

/** Picks one entry of a palette at random (a lone colour is returned as is). */
type Picker = (a: string | string[]) => string;

// the random part of a person's look: skin, hair, clothes colours, accessories (the r() calls run in this order)
function rollLook(
  opts: PersonOpts,
  rand: Rng,
  pick: Picker,
  kind: OutfitKind,
  outfit: Outfit,
  top: string,
  female: boolean
): RolledLook {
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const shoe = pick(outfit.shoe);
  const bottom = outfit.bottom === "same" ? top : pick(outfit.bottom);
  // the retired street outfits rolled a tie, tights, a trim and a print here,
  // and a pocket square, necklace and sneaker swoosh below; the draws stay so
  // every later roll (and every baked page) lands where it always did
  rand();
  rand();
  rand();
  if (rand() < 0.6) {
    rand();
  }
  const rolled = {
    kind,
    top,
    skin,
    hair,
    shoe,
    bottom,
    hips: outfit.hips,
    trim: "#fff",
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
    stubble: !female && rand() < 0.3,
  };
  if (rand() < 0.4) {
    rand();
  }
  rand();
  const watch = rand() < 0.35;
  rand();
  return { ...rolled, watch };
}

// the look's derived parts: collar colour, hair style, whether a knit cap or wizard hat is worn
function finishLook(
  look: RolledLook & Partial<PersonLook>,
  opts: PersonOpts,
  rand: Rng,
  pick: Picker,
  top: string,
  female: boolean
): asserts look is PersonLook {
  Object.assign(look, opts.look || {});
  look.collarCol = opts.look?.collarCol || top;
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
  const kind = opts.outfit;
  const outfit: Outfit = OUTFITS[kind];
  const top = pick(opts.top || outfit.top);
  const femaleRoll = rand();
  const female = opts.female ?? femaleRoll < 0.45;
  const look = rollLook(opts, rand, pick, kind, outfit, top, female);
  finishLook(look, opts, rand, pick, top, female);
  return { r: rand, kind, F: outfit, female, look };
}
