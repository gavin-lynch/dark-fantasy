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
  inner?: string;
  hips: string;
  torso: "torso" | "puffer" | "slim";
  legs?: string;
  trim?: string[];
  hood?: boolean;
  young?: boolean;
  short?: boolean;
  vest?: boolean;
  band?: boolean;
}
export const OUTFITS: Record<string, Outfit> = {
  suit: {
    top: ["#1c1e26", "#2a2c34", "#20283a", "#34343c", "#4a4a52"],
    bottom: "same",
    shoe: ["#141414", "#2a1a14"],
    inner: "#d4d6dc",
    hips: "pants",
    torso: "torso",
  },
  officeLady: {
    top: ["#2a2a34", "#d8d0c4", "#4a3a48", "#1a2030"],
    bottom: "same",
    shoe: ["#141414", "#5a2a2a"],
    inner: "#dcdce2",
    hips: "skirt",
    torso: "slim",
    legs: "tights",
  },
  hoodie: {
    top: [
      "#3a3a44",
      "#6a6a74",
      "#2a3a5a",
      "#7a2a3a",
      "#2a4a3a",
      "#c8c0b0",
      "#e07a3a",
    ],
    bottom: ["#2a3a5a", "#1a1a22", "#3a3a44"],
    shoe: ["#e8e8e8", "#1a1a1a", "#c83a3a"],
    hips: "pants",
    torso: "torso",
    hood: true,
  },
  trench: {
    top: ["#a08a68", "#2a2a2c", "#5a4a3a", "#3a3a44", "#7a6a5a"],
    bottom: ["#1a1a22", "#2a2a30"],
    shoe: ["#141414", "#3a2418"],
    hips: "coat",
    torso: "torso",
  },
  puffer: {
    top: ["#1a1a1e", "#e8e4dc", "#2a3a6a", "#8a2a2a", "#c8a03a", "#4a5a3a"],
    bottom: ["#1a1a22", "#2a3a5a", "#3a3a3a"],
    shoe: ["#e8e8e8", "#1a1a1a"],
    hips: "pants",
    torso: "puffer",
  },
  sailor: {
    top: ["#eceaf0"],
    bottom: ["#1a2040"],
    shoe: ["#1a1414"],
    hips: "skirt",
    torso: "slim",
    legs: "socks",
    young: true,
  },
  gakuran: {
    top: ["#14161e"],
    bottom: "same",
    shoe: ["#141414"],
    hips: "pants",
    torso: "slim",
    young: true,
  },
  cyber: {
    top: ["#121216", "#1a1424", "#14202a"],
    bottom: ["#121216", "#1a1a22"],
    shoe: ["#1a1a1a"],
    trim: ["#3affe8", "#ff3ab0", "#ffd23a", "#7a5aff"],
    hips: "pants",
    torso: "torso",
  },
  tee: {
    top: ["#e8e8e8", "#1a1a1a", "#3a5a8a", "#c83a3a", "#e8c83a"],
    bottom: ["#2a3a5a", "#3a3a3a", "#8a7a5a"],
    shoe: ["#e8e8e8", "#1a1a1a"],
    hips: "pants",
    torso: "slim",
    short: true,
  },
  worker: {
    top: ["#ff7a1a", "#e8e03a"],
    bottom: ["#2a3a5a"],
    shoe: ["#1a1a1a"],
    hips: "pants",
    torso: "torso",
    vest: true,
  },
  cook: {
    top: ["#ecece8"],
    bottom: ["#1a1a1a"],
    shoe: ["#1a1a1a"],
    hips: "pants",
    torso: "torso",
    band: true,
  },
  rider: {
    top: ["#1a1a1a", "#2a3a6a", "#3a6a3a"],
    bottom: ["#1a1a22"],
    shoe: ["#1a1a1a"],
    hips: "pants",
    torso: "puffer",
  },
  hero: {
    top: ["#1f9a8c"],
    bottom: ["#3a3e62"],
    shoe: ["#8a3a1e"],
    hips: "pants",
    torso: "torso",
    young: true,
  },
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
  peasant: {
    top: ["#5a4a36", "#4a5a3a", "#6a4a3a"],
    bottom: ["#3a3026", "#2e2a24"],
    shoe: ["#2a1e14"],
    hips: "coat",
    torso: "torso",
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
};
export const STREET_OUTFITS = [
  "suit",
  "suit",
  "suit",
  "officeLady",
  "officeLady",
  "hoodie",
  "hoodie",
  "trench",
  "trench",
  "puffer",
  "puffer",
  "sailor",
  "gakuran",
  "cyber",
  "cyber",
  "tee",
];
