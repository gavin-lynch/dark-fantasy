// The HUD's pixel-art pieces that the touch controls draw too: the little face-button glyph and the framed panel.
import type { UiTheme } from "@df/core/ui/theme.ts";

export type FaceGlyph = "x" | "o" | "t" | "s";

export const FACE_COLOR: Record<FaceGlyph, string> = {
  x: "#7ab4ff",
  o: "#ff6a6a",
  t: "#6ae09a",
  s: "#ff8ad8",
};

const dot = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

// one pixel of the glyph's dark round body and its bevel
function glyphDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  i: number,
  j: number
) {
  const dist = Math.hypot(i, j);
  if (dist > 5.4) {
    return;
  }
  let fill = "#26242e";
  if (dist > 4.4) {
    fill = i + j < 0 ? "#b8b8c8" : "#4a4a58";
  }
  dot(ctx, x + i, y + j, 1, 1, fill);
}

// a PlayStation face button, 11 px: a dark round button with its coloured symbol
export function faceGlyph(
  ctx: CanvasRenderingContext2D,
  kind: FaceGlyph,
  x: number,
  y: number
) {
  for (let j = -5; j <= 5; j += 1) {
    for (let i = -5; i <= 5; i += 1) {
      glyphDot(ctx, x, y, i, j);
    }
  }
  const color = FACE_COLOR[kind];
  if (kind === "x") {
    for (let i = -2; i <= 2; i += 1) {
      dot(ctx, x + i, y + i, 1, 1, color);
      dot(ctx, x + i, y - i, 1, 1, color);
    }
  }
  if (kind === "o") {
    for (let a = 0; a < 16; a += 1) {
      dot(
        ctx,
        Math.round(x + Math.cos((a / 16) * 6.28) * 2.6),
        Math.round(y + Math.sin((a / 16) * 6.28) * 2.6),
        1,
        1,
        color
      );
    }
  }
  if (kind === "t") {
    for (let i = -2; i <= 2; i += 1) {
      dot(ctx, x + i, y + 2, 1, 1, color);
    }
    for (let k = 0; k < 3; k += 1) {
      dot(ctx, x - 2 + k, y + 2 - k * 2, 1, 2, color);
      dot(ctx, x + 2 - k, y + 2 - k * 2, 1, 2, color);
    }
  }
  if (kind === "s") {
    dot(ctx, x - 2, y - 2, 5, 1, color);
    dot(ctx, x - 2, y + 2, 5, 1, color);
    dot(ctx, x - 2, y - 2, 1, 5, color);
    dot(ctx, x + 2, y - 2, 1, 5, color);
  }
}

export interface PanelStyle {
  alpha?: number;
  fill?: number[];
  accent?: string;
}

// a framed panel: a dark, half-clear fill (B/2 + F/2 style), a bone-white border with a darker inner line,
// nicked corners and a hard shadow down and to the right
export function framedPanel(
  ctx: CanvasRenderingContext2D,
  theme: UiTheme,
  x: number,
  y: number,
  w: number,
  h: number,
  { alpha = 0.78, fill = [22, 14, 26], accent = theme.boneDim }: PanelStyle = {}
) {
  dot(ctx, x + 2, y + h, w, 2, "rgba(0,0,0,0.55)");
  dot(ctx, x + w, y + 2, 2, h, "rgba(0,0,0,0.55)");
  for (let i = 0; i < h; i += 1) {
    const shade = i / h;
    dot(
      ctx,
      x + 1,
      y + i,
      w - 2,
      1,
      `rgba(${Math.trunc(fill[0] + shade * 10)},${Math.trunc(fill[1] + shade * 6)},${Math.trunc(
        fill[2] + shade * 14
      )},${alpha})`
    );
  }
  dot(ctx, x + 1, y, w - 2, 1, theme.bone);
  dot(ctx, x + 1, y + h - 1, w - 2, 1, theme.bone);
  dot(ctx, x, y + 1, 1, h - 2, theme.bone);
  dot(ctx, x + w - 1, y + 1, 1, h - 2, theme.bone);
  dot(ctx, x + 2, y + 2, w - 4, 1, accent);
  dot(ctx, x + 2, y + h - 3, w - 4, 1, accent);
  dot(ctx, x + 2, y + 2, 1, h - 4, accent);
  dot(ctx, x + w - 3, y + 2, 1, h - 4, accent);
}
