// The touch controls' pixel art, drawn the way the HUD is: hard-edged, in its palette (bevelled grey rims, the
// face-button glyphs in their colours, grey key caps, a dithered stick well, a cream-bordered panel), at its own
// small resolution, then shown scaled up with no smoothing so it sits with the 320x240 picture.
import type { TouchButton } from "@df/core/input/intents.ts";
import { FACE_COLOR, faceGlyph, framedPanel } from "./pixel.ts";
import type { UiTheme } from "@df/core/ui/theme.ts";

type FaceBtn = TouchButton;

// ---- pixel art: drawn at its own small resolution, shown scaled up without smoothing ----
// px(x, y, colour[, w, h]) for single pixels, or px(x, y, w, h, colour) like the HUD's
interface Plot {
  (x: number, y: number, color: string, w?: number, h?: number): void;
  (x: number, y: number, w: number, h: number, color: string): void;
}
type ArtDraw = (plot: Plot, ctx: CanvasRenderingContext2D) => void;

function art(width: number, height: number, draw: ArtDraw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("touch art: no 2d context");
  }
  draw(
    (
      x: number,
      y: number,
      a: string | number,
      b?: number,
      extra?: string | number
    ) => {
      if (typeof a === "string") {
        ctx.fillStyle = a;
        ctx.fillRect(x, y, b ?? 1, (extra as number | undefined) ?? 1);
      } else {
        ctx.fillStyle = extra as string;
        ctx.fillRect(x, y, a, b as number);
      }
    },
    ctx
  );
  return canvas;
}
// show art in a visible canvas at `scale` CSS pixels per art pixel, crisp at the device's resolution
export function show(
  el: Element | ChildNode | null,
  image: HTMLCanvasElement,
  scale: number
) {
  if (!(el instanceof HTMLCanvasElement)) {
    throw new Error("touch UI canvas missing");
  }
  const dpr = Math.min(devicePixelRatio || 1, 3),
    pixelW = Math.max(1, Math.round(image.width * scale * dpr)),
    pixelH = Math.max(1, Math.round(image.height * scale * dpr));
  if (el.width !== pixelW || el.height !== pixelH) {
    el.width = pixelW;
    el.height = pixelH;
  }
  el.style.width = `${image.width * scale}px`;
  el.style.height = `${image.height * scale}px`;
  const ctx = el.getContext("2d");
  if (ctx === null) {
    throw new Error("touch UI: no 2d context");
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, pixelW, pixelH);
  ctx.drawImage(image, 0, 0, pixelW, pixelH);
}
// a line of text as a hard-edged bitmap with the HUD's ink shadow
function textArt(
  theme: UiTheme,
  str: string,
  col: string,
  shadow: string | null = theme.ink
) {
  const width = str.length * 8 + 2,
    height = 10;
  return art(width, height, (_plot, ctx) => {
    ctx.font = `8px ${theme.font}`;
    ctx.textBaseline = "top";
    if (shadow) {
      ctx.fillStyle = shadow;
      ctx.fillText(str, 1, 1);
    }
    ctx.fillStyle = col;
    ctx.fillText(str, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height);
    for (let i = 3; i < pixels.data.length; i += 4) {
      pixels.data[i] = pixels.data[i] > 110 ? 255 : 0;
    }
    ctx.putImageData(pixels, 0, 0);
  });
}
// the face-button glyphs, on a grid centred between pixels (u, v: offsets of a pixel's centre)
type GlyphShape = (u: number, v: number) => boolean;
const SHAPE: Record<FaceBtn, GlyphShape> = {
  x: (u: number, v: number) =>
    Math.max(Math.abs(u), Math.abs(v)) <= 3.5 &&
    Math.abs(Math.abs(u) - Math.abs(v)) <= 1,
  o: (u: number, v: number) => {
    const dist = Math.hypot(u, v);
    return dist >= 2.3 && dist <= 4.2;
  },
  t: (u: number, v: number) => {
    const halfWidth = (v + 4.5) * 0.56;
    return (
      v >= -3.5 &&
      v <= 3.5 &&
      Math.abs(u) <= halfWidth &&
      !(v >= -1.5 && v <= 1.5 && Math.abs(u) <= halfWidth - 2.2)
    );
  },
  s: (u: number, v: number) =>
    Math.max(Math.abs(u), Math.abs(v)) <= 3.5 &&
    Math.max(Math.abs(u), Math.abs(v)) > 1.5,
};
// one pixel of a face button: the rim ring, bevel and cap
function buttonPixel(
  theme: UiTheme,
  plot: Plot,
  i: number,
  j: number,
  down: boolean,
  lit: boolean
) {
  const u = i + 0.5 - 11,
    v = j + 0.5 - 11,
    dist = Math.hypot(u, v),
    diag = u + v,
    chk = (i + j) % 2;
  if (dist > 10.4) {
    return;
  }
  if (dist > 9.4) {
    plot(i, j, lit ? theme.gold : "#0c0a10");
    return;
  }
  if (dist > 8.2) {
    plot(i, j, buttonRim(theme, diag, down, lit));
    return;
  }
  let color = down ? "#1c1a24" : "#2a2733";
  if (!down && diag <= -7 && chk) {
    color = "#3a3648";
  }
  if (!down && diag >= 8 && chk) {
    color = "#211e2a";
  }
  plot(i, j, color);
}
// the bevelled rim colour: lit on one side, shaded on the other (flipped when pressed)
function buttonRim(theme: UiTheme, diag: number, down: boolean, lit: boolean) {
  const hiC = lit ? "#fff0b0" : "#c8c4d4",
    loC = lit ? "#b8801e" : "#4a4658",
    midC = lit ? theme.gold : "#8a8698";
  const hi = down ? diag > 2 : diag < -2,
    lo = down ? diag < -2 : diag > 2;
  if (hi) {
    return hiC;
  }
  return lo ? loC : midC;
}
// stamp a glyph shape f over the 22 px button, shifted by o pixels, in colour c
function stampShape(
  plot: Plot,
  shape: GlyphShape,
  offset: number,
  color: string
) {
  for (let j = 0; j < 22; j += 1) {
    for (let i = 0; i < 22; i += 1) {
      if (shape(i - offset + 0.5 - 11, j - offset + 0.5 - 11)) {
        plot(i, j, color);
      }
    }
  }
}
// a face button: a dark convex cap in a bevelled grey rim, its glyph in colour with an ink shadow. 'down' sinks it
// (the bevel flips, the glyph drops a pixel); 'lit' is the gold blink frame for the button you need
export function buttonArt(theme: UiTheme, kind: FaceBtn, state: string) {
  const down = state === "down",
    lit = state === "lit";
  return art(22, 22, (plot) => {
    for (let j = 0; j < 22; j += 1) {
      for (let i = 0; i < 22; i += 1) {
        buttonPixel(theme, plot, i, j, down, lit);
      }
    }
    const shape = SHAPE[kind];
    if (!down) {
      stampShape(plot, shape, 1, "#0c0a10");
    }
    stampShape(plot, shape, down ? 1 : 0, FACE_COLOR[kind]);
  });
}
// one pixel of the analog stick's well
function basePixel(plot: Plot, i: number, j: number) {
  const u = i + 0.5 - 21,
    v = j + 0.5 - 21,
    dist = Math.hypot(u, v),
    chk = (i + j) % 2;
  if (dist > 20.4) {
    return;
  }
  if (dist > 19.4) {
    plot(i, j, "#0c0a10");
  } else if (dist > 18.2) {
    let rim = "#5e5a6c";
    if (u + v < -3) {
      rim = "#8a8698";
    } else if (u + v > 3) {
      rim = "#3a3646";
    }
    plot(i, j, rim);
  } else if (dist > 17.2) {
    plot(i, j, "#1a1622");
  } else if (chk) {
    plot(i, j, "#140e1c"); // screen-door: half the pixels, half see-through
  }
}
// the analog stick's well: a dithered (see-through) dark disc in a grey rim, with ticks at the four points
export const baseArt = (theme: UiTheme) =>
  art(42, 42, (plot) => {
    for (let j = 0; j < 42; j += 1) {
      for (let i = 0; i < 42; i += 1) {
        basePixel(plot, i, j);
      }
    }
    for (const [x, y] of [
      [20, 5],
      [20, 35],
      [5, 20],
      [35, 20],
    ]) {
      plot(x, y, theme.boneDim, 2, 2);
    }
  });
// one pixel of the thumbstick's top
function knobPixel(plot: Plot, i: number, j: number) {
  const u = i + 0.5 - 10,
    v = j + 0.5 - 10,
    dist = Math.hypot(u, v),
    diag = u + v,
    chk = (i + j) % 2;
  if (dist > 9.4) {
    return;
  }
  if (dist > 8.4) {
    plot(i, j, "#0c0a10");
  } else if (dist > 7.0) {
    let rim = "#3e3a4c";
    if (diag < -3) {
      rim = "#6a6680";
    } else if (diag > 3) {
      rim = "#26232e";
    }
    plot(i, j, rim);
  } else if (dist > 4.4 && dist <= 5.4) {
    plot(i, j, "#36323f");
  } else {
    let fill = "#4e4a5e";
    if (diag <= -5 && chk) {
      fill = "#6e6a84";
    } else if (diag >= 5 && chk) {
      fill = "#3e3a4c";
    }
    plot(i, j, fill);
  }
}
// the thumbstick: a grey rubber top with a groove ring and a little highlight
export const knobArt = () =>
  art(20, 20, (plot) => {
    for (let j = 0; j < 20; j += 1) {
      for (let i = 0; i < 20; i += 1) {
        knobPixel(plot, i, j);
      }
    }
  });
// a grey key cap with a label, the HUD's own (as in "SPACE", "E"), sinking a pixel when pressed
export function keyArt(theme: UiTheme, label: string, down: boolean) {
  const width = label.length * 8 + 4,
    labelArt = textArt(theme, label, "#241e2c", null);
  return art(width + 1, 11, (plot, ctx) => {
    const offset = down ? 1 : 0;
    if (!down) {
      plot(1, 1, width, 10, "#0c0a10");
    }
    plot(offset, offset, width, 10, down ? "#a8a4b4" : "#c8c4d0");
    plot(offset, offset, width, 1, down ? "#c8c4d0" : "#f0eef8");
    plot(offset, offset + 9, width, 1, "#7a7688");
    ctx.drawImage(labelArt, offset + 2, offset + 1);
  });
}
// a HUD panel (cream border, brown inner line, dark plum fill, drop shadow) with lines of text, and glyphs if given
interface PanelRow {
  text: string;
  g?: FaceBtn;
  col?: string;
}
export function panelArt(theme: UiTheme, rows: PanelRow[]) {
  const textWidth = Math.max(
      ...rows.map((r) => r.text.length * 8 + (r.g ? 16 : 0))
    ),
    width = textWidth + 16,
    height = rows.length * 13 + 9;
  return art(width + 2, height + 2, (_plot, ctx) => {
    framedPanel(ctx, theme, 0, 0, width, height, { alpha: 0.86 });
    rows.forEach((r, k) => {
      const y = 6 + k * 13;
      if (r.g) {
        faceGlyph(ctx, r.g, 13, y + 4);
      }
      ctx.drawImage(
        textArt(theme, r.text, r.col || theme.bone),
        r.g ? 24 : 8,
        y
      );
    });
  });
}
