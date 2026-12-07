// Drawing from a seeded stream: the stream's shape (any () => number in [0, 1), such as render's
// rng(seed)), and picking one of a list with a single draw.

export type Rng = () => number;

export const pick = <T>(rand: Rng, options: readonly T[]): T =>
  options[Math.trunc(rand() * options.length)];
