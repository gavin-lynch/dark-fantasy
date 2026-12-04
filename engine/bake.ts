// Baking: light per vertex. Moonlight (with shadows), the night sky, a violet fill from the south, and
// the warm pools round every lantern, brazier and torch (W.lights). Indoors: the room's own fires and
// candles, a little moonlight through the windows; corners darken with ambient occlusion; the mere's
// bed fades green with depth. bake() walks a finished Builder and multiplies its vertex colours by all
// of that.
import { clamp, dot, len, mul, sm, sub, norm, add } from "./v3.ts";

// ---------- baking: light per vertex ----------
// Moonlight (with shadows), the night sky, a violet fill from the south, and the warm pools round every
// lantern, brazier and torch (W.lights). Indoors: the room's own fires and candles, a little moonlight
// through the windows.
// ambient occlusion from the boxes the point sits on top of: the ground gets darker against walls
function boxAo(ao0, W, p) {
  let ao = ao0;
  for (const b of W.boxes) {
    if (b.y1 < p[1] + 0.3 || b.y0 > p[1] + 0.2) {
      continue;
    }
    const dx = Math.max(b.x0 - p[0], 0, p[0] - b.x1),
      dz = Math.max(b.z0 - p[2], 0, p[2] - b.z1);
    if (dx > 1.4 || dz > 1.4) {
      continue;
    }
    const d = Math.hypot(dx, dz);
    if (d < 1.4) {
      ao *= 0.7 + 0.3 * sm(0, 1.4, d);
    }
  }
  return ao;
}
// walls get darker toward the ground, the ground darker against walls, foliage darker low down
function vertexAo(W, p, n, mode) {
  let ao = 1;
  if (Math.abs(n[1]) < 0.6) {
    ao *= 0.68 + 0.32 * sm(0, 1.3, p[1] - W.H(p[0], p[2]));
  }
  if (n[1] > 0.6) {
    ao = boxAo(ao, W, p);
  }
  if (mode === 1) {
    ao *= 0.8 + 0.25 * clamp((p[1] - W.H(p[0], p[2])) / 4, 0, 1);
  }
  return ao;
}
// the room the point is inside, if any
function roomAt(W, p) {
  return W.rooms.find(
    (r) =>
      p[0] > r.x0 - 0.06 &&
      p[0] < r.x1 + 0.06 &&
      p[2] > r.z0 - 0.06 &&
      p[2] < r.z1 + 0.06 &&
      p[1] > r.y0 - 0.1 &&
      p[1] < r.y1 + 0.06
  );
}
// light indoors: the room's ambient, its fires and candles, a little moonlight through the windows, the sun
function roomLight(room, p, n, ao, sunAmt, light) {
  const C = [room.amb.r, room.amb.g, room.amb.b].map(
    (chan) => chan * (0.8 + 0.2 * n[1]) * ao
  );
  for (const l of room.lights) {
    const d = sub(l.p, p),
      dist = len(d) || 1e-3,
      att = Math.max(0, 1 - dist / l.r) ** 2,
      lightNdl = Math.max(0, dot(n, mul(d, 1 / dist))) * 0.8 + 0.2;
    C[0] += l.col.r * l.k * att * lightNdl;
    C[1] += l.col.g * l.k * att * lightNdl;
    C[2] += l.col.b * l.k * att * lightNdl;
  }
  for (const wd of room.windows) {
    const d = sub(wd.p, p),
      dist = len(d) || 1e-3,
      att = Math.max(0, 1 - dist / 4.0) ** 2,
      face = Math.max(0, dot(n, mul(d, 1 / dist)));
    const winK =
      0.2 *
      att *
      (0.3 + 0.7 * face) *
      (dot(mul(d, -1 / dist), wd.n) > -0.2 ? 1 : 0.3);
    C[0] += 0.55 * winK;
    C[1] += 0.62 * winK;
    C[2] += 0.95 * winK;
  }
  return C.map(
    (chan, ci) => chan + light.sun[["r", "g", "b"][ci]] * sunAmt * 0.9
  );
}
// the warm pools round the lanterns, braziers and torches
function addPointLights(L, W, p, n) {
  for (const l of W.lights) {
    const dx = l.p[0] - p[0],
      dy = l.p[1] - p[1],
      dz = l.p[2] - p[2];
    if (Math.abs(dx) > l.r || Math.abs(dz) > l.r) {
      continue;
    }
    const dist = Math.hypot(dx, dy, dz) || 1e-3;
    if (dist > l.r) {
      continue;
    }
    const att = (1 - dist / l.r) ** 2,
      f = Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / dist) * 0.85 + 0.15;
    L[0] += l.col.r * l.k * att * f;
    L[1] += l.col.g * l.k * att * f;
    L[2] += l.col.b * l.k * att * f;
  }
}
// light outdoors: sky, sun, the violet fill, the bounce, and the lantern pools
function openLight(W, p, n, amb, ao, sunAmt, light) {
  const { sky } = light;
  const fill =
    Math.max(0, dot(n, [light.fillDir.x, light.fillDir.y, light.fillDir.z])) *
    light.fillK;
  const bounce =
    Math.max(0, -n[1]) * light.bounceK +
    Math.max(0, 1 - Math.abs(n[1])) * light.bounceK * 0.5;
  const L = [0, 1, 2].map((c) => {
    const ch = ["r", "g", "b"][c];
    return (
      sky[ch] * amb +
      light.sun[ch] * sunAmt * (0.75 + 0.25 * ao) +
      light.fill[ch] * fill +
      light.bounce[ch] * bounce
    );
  });
  addPointLights(L, W, p, n);
  return L;
}
// the baked light at one (position, normal, mode)
function lightAt(W, p, n, mode, light, sun) {
  const ndl = Math.max(0, dot(n, [sun.x, sun.y, sun.z]));
  const lit = ndl > 0 && W.sunlit(add(p, mul(n, 0.06)));
  const sunAmt = ndl * (lit ? 1 : 0) * light.sunK;
  const ao = vertexAo(W, p, n, mode);
  const amb = light.skyK * (0.72 + 0.28 * n[1]) * ao;
  const room = roomAt(W, p);
  return room
    ? roomLight(room, p, n, ao, sunAmt, light)
    : openLight(W, p, n, amb, ao, sunAmt, light);
}
// light and sun come in from the caller (the game's dusk), so the engine
// doesn't import the game's lights
export function bake(B, W, light, sun) {
  const P = B.positions,
    N = B.normals,
    Hn = B.hints,
    out = new Float32Array(P.length);
  const cache = new Map();
  for (let v = 0; v < P.length / 3; v += 1) {
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    let n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    const mode = Hn[v * 2],
      k = Hn[v * 2 + 1];
    if (mode === 2) {
      out[v * 3] = k;
      out[v * 3 + 1] = k;
      out[v * 3 + 2] = k;
      continue;
    }
    if (mode === 1) {
      n = norm([n[0] * 0.25, 1, n[2] * 0.25]); // foliage: lit like a soft blob
    }
    const key =
      p.map((q) => Math.round(q * 50)).join(",") +
      "|" +
      n.map((q) => Math.round(q * 20)).join(",") +
      "|" +
      mode;
    let L = cache.get(key);
    if (!L) {
      L = lightAt(W, p, n, mode, light, sun);
      cache.set(key, L);
    }
    out[v * 3] = L[0] * k;
    out[v * 3 + 1] = L[1] * k;
    out[v * 3 + 2] = L[2] * k;
  }
  return out;
}
