// The named people of Hollowmere: who exists and how they look is content, so it lives in data
// (roadmap 3d), and the bake ships each page as a PNG (registered in paint.ts; sites add only what
// runtime owns: the sun factor where they stand, and where they stand). The ghost is here too: the
// keep paints her like the rest and re-dresses her materials after.
import type { PersonOpts } from "../actors/people/looks.ts";

export interface PersonSite {
  name: string;
  seed: number;
  o: PersonOpts;
}
export const VILLAGERS: PersonSite[] = [
  {
    name: "baker",
    seed: 31,
    o: {
      outfit: "baker",
      hood: true,
      umb: "none",
      noBag: true,
      female: true,
      hairStyle: "bun",
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        hair: "#5a3018",
        skin: "#e0b896",
        hoodCol: "#f2eadc",
        lipstick: false,
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "fisher",
    seed: 58,
    o: {
      outfit: "fisher",
      umb: "none",
      noBag: true,
      female: false,
      hairStyle: "knit",
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        stubble: false,
        beard: true,
        beardCol: "#d8d0c6",
        hat: "#9a3a2a",
        hair: "#c8c0b6",
        skin: "#c89a78",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "digger",
    seed: 77,
    o: {
      outfit: "digger",
      hood: true,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        stubble: true,
        skin: "#b8987a",
        hair: "#4a4038",
        hoodCol: "#3a3026",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "warden",
    seed: 91,
    o: {
      outfit: "guard",
      helmet: true,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.34,
      look: {
        glasses: false,
        stubble: true,
        moustache: true,
        beardCol: "#5a3a24",
        hair: "#5a3a24",
        skin: "#c8a080",
        hat: "#a0a6b2",
        kettle: true,
        mail: true,
        collarCol: "#8a8e9a",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "wizard",
    seed: 222,
    o: {
      outfit: "wizard",
      umb: "none",
      noBag: true,
      female: false,
      hairStyle: "wizard",
      mask: false,
      amb: 0.55,
      headScale: 1.12,
      look: {
        glasses: false,
        stubble: false,
        beard: true,
        beardCol: "#eceff4",
        longBeard: true,
        hair: "#eceff4",
        hat: "#3a2a7e",
        skin: "#e2c2a2",
        iris: "#2a4a8a",
        necklace: false,
        watch: false,
      },
    },
  },
  {
    name: "ghost",
    seed: 13,
    o: {
      outfit: "robe",
      hood: false,
      umb: "none",
      noBag: true,
      female: false,
      mask: false,
      amb: 0.5,
      look: {
        glasses: false,
        stubble: false,
        hair: "#e8ecf4",
        skin: "#dce6f4",
        necklace: false,
        watch: false,
      },
    },
  },
];
export function villager(name: string): PersonSite {
  const site = VILLAGERS.find((p) => p.name === name);
  if (!site) {
    throw new Error(`villager: no such person "${name}"`);
  }
  return site;
}
