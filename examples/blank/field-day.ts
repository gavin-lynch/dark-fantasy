// The field's climate: a day clock keyed across the sun's path (Hon-Meo's
// time-of-day keyframes, in miniature): a peach morning, a white noon, a gold
// evening, a blue night, round again. One full day is DAY seconds.
import type { Climate, EnvState } from "@df/core/env/env.ts";
import { sampleEnv } from "@df/core/env/env.ts";

export const DAY = 120;

const unit = ({ x, y, z }: EnvState["sunDir"]) => {
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
};
const FILL = unit({ x: -0.4, y: 0.5, z: 0.6 });
const key = (
  sunDir: EnvState["sunDir"],
  sun: number[],
  sunK: number,
  sky: number[],
  skyK: number,
  fog: number[],
  fogFar: number
): EnvState => ({
  sunDir: unit(sunDir),
  sun: { r: sun[0], g: sun[1], b: sun[2] },
  sunK,
  fillDir: FILL,
  fill: { r: 1, g: 0.75, b: 0.63 },
  fillK: 0.2,
  sky: { r: sky[0], g: sky[1], b: sky[2] },
  skyK,
  fog: { r: fog[0], g: fog[1], b: fog[2] },
  fogFar,
});
const MORNING = key(
  { x: 0.8, y: 0.3, z: -0.3 },
  [1, 0.8, 0.62],
  0.9,
  [0.62, 0.62, 0.78],
  0.45,
  [0.78, 0.64, 0.6],
  120
);
const NOON = key(
  { x: 0.5, y: 0.8, z: -0.3 },
  [1, 0.96, 0.88],
  1,
  [0.6, 0.69, 0.85],
  0.5,
  [0.54, 0.64, 0.78],
  150
);
const EVENING = key(
  { x: -0.7, y: 0.3, z: -0.4 },
  [1, 0.66, 0.4],
  0.85,
  [0.56, 0.5, 0.66],
  0.45,
  [0.72, 0.5, 0.44],
  130
);
const NIGHT = key(
  { x: -0.3, y: 0.7, z: 0.5 },
  [0.6, 0.7, 1],
  0.45,
  [0.24, 0.3, 0.5],
  0.4,
  [0.1, 0.13, 0.22],
  90
);
const KEYS: [number, EnvState][] = [
  [0, MORNING],
  [0.25, NOON],
  [0.5, EVENING],
  [0.75, NIGHT],
  [1, MORNING],
];

export const FIELD_CLIMATE: Climate<{ t: number }> = ({ t }) =>
  sampleEnv(KEYS, (((t / DAY) % 1) + 1) % 1);
