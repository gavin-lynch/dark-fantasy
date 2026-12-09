// ---------- outfits ----------

export const SKIN = [
  "#f0d2b4",
  "#e6c09c",
  "#d8a882",
  "#c08a64",
  "#9a6646",
  "#f4dcc8",
];
export const HAIR = [
  "#141012",
  "#1c1416",
  "#2a1c18",
  "#3a2618",
  "#5a3a22",
  "#8a6a48",
  "#c8b8a8",
  "#e04a9a",
  "#3ab8e0",
  "#d8c060",
];
/** An outfit's palette and cut: colours are picked from the lists; `bottom: "same"` matches the top. */
export interface Outfit {
  top: string[];
  bottom: string | string[];
  shoe: string[];
  hips: "gown" | "coat";
  torso: "torso" | "slim";
  hood?: boolean;
}
export const OUTFITS = {
  // Hollowmere's villagers: a baker in a linen coif, laced bodice and floury apron over a long skirt; an old
  // fisherman in a knitted cap and a belted wool tunic; a gravedigger in a cowl, a patched tunic and a leather apron;
  // a warden in a kettle hat, mail and a crimson tabard with the town's gold bell
  fisher: {
    top: ["#6e5c44"],
    bottom: ["#4a4a3e"],
    shoe: ["#4a3020"],
    hips: "coat",
    torso: "torso",
  },
  baker: {
    top: ["#ece2cc"],
    bottom: ["#5a2a3c"],
    shoe: ["#3a2418"],
    hips: "gown",
    torso: "slim",
    hood: true,
  },
  digger: {
    top: ["#5e5242"],
    bottom: ["#3e3a32"],
    shoe: ["#3a2a1c"],
    hips: "coat",
    torso: "torso",
    hood: true,
  },
  robe: {
    top: ["#2e2a34", "#3a3036"],
    bottom: "same",
    shoe: ["#1a1414"],
    hips: "coat",
    torso: "torso",
    hood: true,
  },
  guard: {
    top: ["#9a1e2c"],
    bottom: ["#4a4440"],
    shoe: ["#3a2418"],
    hips: "coat",
    torso: "torso",
  },
  wizard: {
    top: ["#3a2a7e"],
    bottom: ["#3a2a7e"],
    shoe: ["#2a1e30"],
    hips: "gown",
    torso: "torso",
  },
} satisfies Record<string, Outfit>;
export type OutfitKind = keyof typeof OUTFITS;
