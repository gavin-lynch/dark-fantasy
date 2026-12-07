// Every URL switch the game reads, in one place. (?gpu=tsl, the renderer's
// backend door, is read by @df/render where the context mints.)
//   ?look=name   boot one of lopoly's library looks (unknown: Hollowmere's)
//   ?lvl=code    build the static layer with the builders, never the files
//   ?play        skip the title card
//   ?fps=60      draw every step instead of at 30 fps
//   ?t=seconds   freeze the clock at that time: a still, drawn every frame
//   ?at=x,z      wake the knight there instead of at the spawn
//   ?yaw=deg     and facing that way

export interface Flags {
  look: string | null;
  levelFiles: "never" | "auto";
  play: boolean;
  fps30: boolean;
  fixedT: number | null;
  at: [number, number] | null;
  yawDeg: number | null;
}

export function readFlags(search: string): Flags {
  const params = new URLSearchParams(search);
  const at = params.get("at");
  return {
    look: params.get("look"),
    levelFiles: params.get("lvl") === "code" ? "never" : "auto",
    play: params.has("play"),
    fps30: params.get("fps") !== "60",
    fixedT: params.has("t") ? Number(params.get("t")) : null,
    at: at === null ? null : (at.split(",").map(Number) as [number, number]),
    yawDeg: params.has("yaw") ? Number(params.get("yaw")) : null,
  };
}
