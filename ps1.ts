// The PS1 renderer, built from what the hardware did (after David Colson's "Building a PS1 style retro 3D renderer"):
//  - 320x240 frame, no anti-aliasing, scaled up with even pixels
//  - vertices snapped to the pixel grid of that frame (the wobble when things move)
//  - affine texture mapping: uvs, vertex colour and fog are interpolated in screen space, so big polygons warp
//  - lighting per vertex only: level geometry is pre-lit (colours baked into the vertices), everything else is lit
//    by the GTE model (one ambient "back colour" + three directional lights), texture x light with 2x headroom
//  - depth cueing: fog worked out per vertex from screen depth
//  - nearest-neighbour texels from small 4-bit CLUT textures, no mipmaps
//  - the PS1 semi-transparency modes (B/2+F/2, B+F, B-F)
//  - 15-bit colour, with the GPU's own 4x4 dither table applied before the cut to 5 bits per channel
import * as THREE from "three";

THREE.ColorManagement.enabled = false; // work in plain 0..1 display values, like the hardware

export const RES = new THREE.Vector2(320, 240);

export function rng(seed) {
  // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
  let a = seed >>> 0;
  return () => {
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    a = (a + 0x6d_2b_79_f5) | 0;
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return s - Math.floor(s);
};
const v3 = (c, k = 1) => {
  const q = new THREE.Color(c);
  return new THREE.Vector3(q.r * k, q.g * k, q.b * k);
};

// Shared uniforms (the same objects in every material, so one change reaches all of them)
export const U = {
  uRes: { value: RES.clone() }, // the snap grid is the frame's own pixel grid
  uSnap: { value: 1 },
  uAffine: { value: 1 },
  uTime: { value: 0 },
  uFogColor: { value: v3("#cfe6f2") },
  uFogNear: { value: 24 },
  uFogFar: { value: 64 },
  uFogTail: { value: new THREE.Vector3(1, 1000, 2000) }, // (share of the near fog, tail start, tail end): far hills fade in layers
  uAmbient: { value: v3("#6a7090") }, // the GTE "back colour"
  uLightDir: {
    value: [
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1, 0),
    ],
  },
  uLightCol: {
    value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
  },
  uFade: { value: new Array(24).fill(0) }, // per fade group: 0 solid .. 1 gone (walls and roofs that get in the way)
};
// lights: directions point toward the light
export function setLight(i, dir, color, k = 1) {
  U.uLightDir.value[i].copy(dir).normalize();
  const c = new THREE.Color(color);
  U.uLightCol.value[i].set(c.r * k, c.g * k, c.b * k);
}
export function setAmbient(color, k = 1) {
  const c = new THREE.Color(color);
  U.uAmbient.value.set(c.r * k, c.g * k, c.b * k);
}
// fog: a near depth cue (near..far), and optionally a long thin tail beyond it ({ a, near, far }: the near fog only
// reaches a, the rest builds slowly out to the tail's end), so distant hills and mountains fade in layers
export function setFog(color, near, far, tail = null) {
  const c = new THREE.Color(color);
  U.uFogColor.value.set(c.r, c.g, c.b);
  U.uFogNear.value = near;
  U.uFogFar.value = far;
  if (tail) {
    U.uFogTail.value.set(tail.a, tail.near, tail.far);
  } else {
    U.uFogTail.value.set(1, 1000, 2000);
  }
}

const VS = /* glsl */ `
uniform vec2 uRes; uniform float uSnap; uniform float uTime;
uniform vec3 uAmbient; uniform vec3 uLightDir[3]; uniform vec3 uLightCol[3];
uniform float uFogNear; uniform float uFogFar; uniform float uFogOn; uniform vec3 uFogTail;
uniform float uMode; uniform float uAmb; uniform float uSunK; uniform float uWave; uniform vec2 uScroll; uniform vec2 uUvOff;
#ifdef TILED
attribute vec4 tile;
flat out vec4 vTile;
#endif
#ifdef FADE
attribute float fade;
uniform float uFade[24];
flat out float vFade;
#endif
varying vec3 vUvw;     // (uv * w, w): divided by w per pixel, which undoes the perspective correction (affine)
varying vec2 vUvP;     // the perspective-correct uv, for comparison
varying vec4 vLitW;    // (light * w, fog * w): Gouraud colour and fog are affine too
void main() {
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = M * instanceMatrix;
#endif
  vec4 wp = M * vec4(position, 1.0);
  if (uWave > 0.0) {
    wp.y += (sin(uTime * 1.3 + wp.x * 0.55 + wp.z * 0.35) + sin(uTime * 0.9 - wp.x * 0.23 + wp.z * 0.71) * 0.6) * uWave;
  }
  vec3 n = mat3(M) * normal;
  n = dot(n, n) > 1e-10 ? normalize(n) : vec3(0.0, 1.0, 0.0);
  vec3 lit;
  if (uMode < 0.5) {
#ifdef USE_COLOR
    lit = color.rgb;                                       // pre-lit: the vertex colour is the light
#else
    lit = vec3(1.0);
#endif
  } else if (uMode < 1.5) {
    lit = uAmbient                                          // GTE: back colour + three directional lights
        + uLightCol[0] * max(dot(n, uLightDir[0]), 0.0) * uSunK
        + uLightCol[1] * max(dot(n, uLightDir[1]), 0.0)
        + uLightCol[2] * max(dot(n, uLightDir[2]), 0.0);
    lit = max(lit, vec3(uAmb));
#ifdef USE_COLOR
    lit *= color.rgb;
#endif
  } else {
    lit = vec3(1.0);
  }
  vec4 vp = viewMatrix * wp;
  vec4 cp = projectionMatrix * vp;
  if (uSnap > 0.5 && cp.w > 0.0) {                          // snap to the pixel grid (no sub-pixel precision)
    vec2 g = uRes * 0.5;
    cp.xy = floor(cp.xy / cp.w * g + 0.5) / g * cp.w;
  }
  gl_Position = cp;
  vec2 uv2 = uv + uScroll * uTime + uUvOff;
  vUvw = vec3(uv2 * cp.w, cp.w);
  vUvP = uv2;
  float fog = uFogOn * (uFogTail.x * clamp((-vp.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0)   // depth cue from screen depth
    + (1.0 - uFogTail.x) * clamp((-vp.z - uFogTail.y) / (uFogTail.z - uFogTail.y), 0.0, 1.0));
  vLitW = vec4(lit, fog) * cp.w;
#ifdef TILED
  vTile = tile;
#endif
#ifdef FADE
  vFade = fade > 0.5 ? uFade[int(fade + 0.5)] : 0.0;
#endif
}`;

const FS = /* glsl */ `
uniform sampler2D map; uniform float uHasMap; uniform vec3 uColor; uniform float uAffine;
uniform float uAlphaTest; uniform vec3 uFogColor; uniform float uFogToBlack; uniform float uOut;
#ifdef TILED
flat in vec4 vTile;
#endif
#ifdef FADE
flat in float vFade;
#endif
varying vec3 vUvw; varying vec2 vUvP; varying vec4 vLitW;
void main() {
#ifdef FADE
  if (vFade > 0.0) {                                          // stipple it away, a 4x4 ordered dither like PS1 screen-door transparency
    ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    if (vFade * 16.0 > float(m[q.x + q.y * 4]) + 0.5) discard;
  }
#endif
  float iw = 1.0 / vUvw.z;
  vec2 uv = uAffine > 0.5 ? vUvw.xy * iw : vUvP;
#ifdef TILED
  uv = vTile.xy + fract(uv) * vTile.zw;                       // the texture window: repeat inside one atlas tile
#endif
  vec4 tx = uHasMap > 0.5 ? texture2D(map, uv) : vec4(1.0);
  if (tx.a < uAlphaTest) discard;                             // the PS1's "colour 0 is see-through"
  vec4 lf = vLitW * iw;
  vec3 c = tx.rgb * uColor * lf.rgb;
  float fog = clamp(lf.a, 0.0, 1.0);
  c = uFogToBlack > 0.5 ? c * (1.0 - fog) : mix(c, uFogColor, fog);
  c = clamp(c, 0.0, 1.0);
  if (c != c) c = vec3(0.0);                                  // NaN guard (thin triangles squeezed by the snap)
  gl_FragColor = vec4(c, uOut);
}`;

// One material for every surface.
//  mode: 'lit' (GTE lights, default), 'prelit' (vertex colours are the light), 'unlit'
//  blend: null | 'half' (B/2 + F/2) | 'add' (B + F) | 'sub' (B - F)
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
export function mat(o: any = {}) {
  const col = new THREE.Color(o.color ?? "#ffffff");
  const k = o.intensity ?? 1;
  const mode = o.unlit
    ? 2
    : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
      o.mode === "prelit"
      ? 0
      : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        o.mode === "unlit"
        ? 2
        : 1;
  const blend =
    o.blend ??
    // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
    (o.opacity !== null && o.opacity < 1 ? "half" : o.additive ? "add" : null);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      map: { value: o.map ?? null },
      uHasMap: { value: o.map ? 1 : 0 },
      uColor: { value: new THREE.Vector3(col.r * k, col.g * k, col.b * k) },
      uMode: { value: mode },
      uAmb: { value: o.amb ?? 0 },
      uSunK: o.sunK ?? { value: 1 },
      uFogOn: { value: o.fog === false ? 0 : 1 },
      uFogToBlack: { value: blend === "add" || blend === "sub" ? 1 : 0 },
      uAlphaTest: { value: o.alphaTest ?? 0.5 },
      uWave: { value: o.wave ?? 0 },
      uScroll: { value: new THREE.Vector2(...(o.scroll ?? [0, 0])) },
      uUvOff: { value: new THREE.Vector2() },
      uAffine: o.affine === false ? { value: 0 } : U.uAffine,
      uOut: { value: blend === "half" ? 0.5 : 1 },
    },
    defines: {
      ...(o.tiled ? { TILED: "" } : {}),
      ...(o.fade ? { FADE: "" } : {}),
    },
    vertexShader: VS,
    fragmentShader: FS,
    side: o.side ?? THREE.FrontSide,
    vertexColors: mode === 0 || !!o.vertexColors,
  });
  if (blend) {
    m.transparent = true;
    m.depthWrite = false;
    if (blend === "add") {
      m.blending = THREE.AdditiveBlending;
    }
    if (blend === "sub") {
      m.blending = THREE.CustomBlending;
      m.blendEquation = THREE.ReverseSubtractEquation;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = THREE.OneFactor;
    }
  }
  if (o.decal) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -8 * (o.decal === true ? 1 : o.decal);
  }
  if (o.depthTest === false) {
    m.depthTest = false;
  }
  if (o.depthWrite === false) {
    m.depthWrite = false;
  }
  m.setColor = (c, kk = 1) => {
    const q = new THREE.Color(c);
    m.uniforms.uColor.value.set(q.r * kk, q.g * kk, q.b * kk);
  };
  return m;
}

// ---------- textures ----------
export function canvasTex(w, h, draw, { repeat = true } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  draw(g, w, h);
  return texFromCanvas(c, repeat);
}
export function texFromCanvas(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.userData.g = c.getContext("2d");
  return t;
}

// A canvas drawing turned into a PS1 texture: a soft painted mottle, then cut to a small palette (a 4-bit CLUT
// is 16 colours) on the 15-bit grid with a 4x4 ordered dither. Alpha is cut to on/off.
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
export function ps1Texture(
  g,
  w,
  h,
  { colors = 16, mottle = 0.06, seed = 7, dither = 10, x0 = 0, y0 = 0 } = {}
) {
  const id = g.getImageData(x0, y0, w, h),
    d = id.data;
  for (let i = 3; i < d.length; i += 4) {
    d[i] = d[i] > 127 ? 255 : 0;
  }
  if (mottle > 0) {
    const r = rng(seed * 977 + w * 31 + h);
    const layer = (cx, wt) => {
      const cy = Math.max(1, Math.round((cx * h) / w)),
        L = new Float32Array(cx * cy);
      for (let i = 0; i < L.length; i += 1) {
        L[i] = r() * 2 - 1;
      }
      return { cx, cy, L, wt };
    };
    const layers = [
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      layer(Math.max(2, w >> 3), 1),
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      layer(Math.max(2, w >> 2), 0.45),
    ];
    const sm = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let n = 0;
        for (const { cx, cy, L, wt } of layers) {
          const fx = ((x + 0.5) / w) * cx,
            fy = ((y + 0.5) / h) * cy,
            xi = Math.floor(fx),
            yi = Math.floor(fy),
            tx = sm(fx - xi),
            ty = sm(fy - yi);
          // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
          const v = (i, j) => L[((j + cy) % cy) * cx + ((i + cx) % cx)];
          n +=
            wt *
            ((v(xi, yi) * (1 - tx) + v(xi + 1, yi) * tx) * (1 - ty) +
              (v(xi, yi + 1) * (1 - tx) + v(xi + 1, yi + 1) * tx) * ty);
        }
        const k = 1 + (n * mottle) / 1.45,
          i = (y * w + x) * 4;
        for (let c = 0; c < 3; c += 1) {
          d[i + c] = Math.max(0, Math.min(255, d[i + c] * k));
        }
      }
    }
  }
  if (colors > 0) {
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const px = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 127) {
        px.push([d[i], d[i + 1], d[i + 2]]);
      }
    }
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    const seen = new Set(px.map((p) => (p[0] << 16) | (p[1] << 8) | p[2]));
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let pal = null;
    if (seen.size > colors) {
      const boxes = [px];
      while (boxes.length < colors) {
        // median cut
        let bi = -1,
          br = -1,
          bc = 0;
        // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
        // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
        boxes.forEach((b, i) => {
          if (b.length < 2) {
            return;
          }
          for (let c = 0; c < 3; c += 1) {
            let lo = 255,
              hi = 0;
            for (const p of b) {
              if (p[c] < lo) {
                lo = p[c];
              }
              if (p[c] > hi) {
                hi = p[c];
              }
            }
            if (hi - lo > br) {
              br = hi - lo;
              bi = i;
              bc = c;
            }
          }
        });
        if (bi < 0 || br <= 0) {
          break;
        }
        const b = boxes[bi].sort((p, q) => p[bc] - q[bc]),
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          m = b.length >> 1;
        boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
      }
      pal = boxes.map((b) =>
        [0, 1, 2].map((c) =>
          Math.min(
            248,
            Math.round(b.reduce((a, p) => a + p[c], 0) / b.length / 8) * 8
          )
        )
      );
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        if (d[i + 3] <= 127) {
          continue;
        }
        if (!pal) {
          for (let c = 0; c < 3; c += 1) {
            d[i + c] = Math.min(248, Math.round(d[i + c] / 8) * 8);
          }
          continue;
        }
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        const t = (BAYER4[(y & 3) * 4 + (x & 3)] / 15 - 0.5) * dither;
        const r0 = d[i] + t,
          g0 = d[i + 1] + t,
          b0 = d[i + 2] + t;
        let best = 0,
          bd = Number.POSITIVE_INFINITY;
        for (let k = 0; k < pal.length; k += 1) {
          const p = pal[k],
            e =
              (p[0] - r0) ** 2 * 0.3 +
              (p[1] - g0) ** 2 * 0.59 +
              (p[2] - b0) ** 2 * 0.11;
          if (e < bd) {
            bd = e;
            best = k;
          }
        }
        d[i] = pal[best][0];
        d[i + 1] = pal[best][1];
        d[i + 2] = pal[best][2];
      }
    }
  }
  g.putImageData(id, x0, y0);
}

// ---------- the frame: 320x240 scene -> 15-bit dither + HUD -> scaled to the window ----------
const FULL_VS =
  /* glsl */ "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";
function fullTri(material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
  );
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  const s = new THREE.Scene();
  s.add(m);
  return s;
}

// the CRT look (key 6, on by default), the same one as the demo video's final cut ("crt2" in its look.py): a scanline
// for each of the game's rows that a bright row swells over, the colour smearing sideways more than the brightness and
// landing a hair to the right, a glow off the lights, darker corners, and a gently curved tube
// (a little dimmer than the video at the top end: less glow, and whites ease off from `knee` to `white` instead of to pure white)
export const CRT = {
  lines: 0.46,
  glow: 0.34,
  vig: 0.22,
  thr: 0.7,
  sat: 1.14,
  smear: 0.93,
  curve: 0.0225,
  knee: 0.78,
  white: 0.93,
};

export class Frame {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  aspect: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  blitMat: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  blitScene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  blurMat: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  blurScene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  brightMat: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  brightScene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cam2: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  crt: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  game: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  glowA: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  glowB: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  glowSize: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  hud: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  low: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  quant: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  quantMat: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  quantScene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  r: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  reserve: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  rtOut: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  rtScene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  size: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  tall: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  time: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  under: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  view: any;

  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.setPixelRatio(1);
    this.r.autoClear = true;
    this.low = true; // 320x240 (off: the window's own resolution, to compare)
    this.quant = true; // 15-bit colour + dither
    this.crt = true;
    this.hud = null;
    this.size = new THREE.Vector2(RES.x, RES.y);
    const rt = (filter, depth) =>
      new THREE.WebGLRenderTarget(RES.x, RES.y, {
        minFilter: filter,
        magFilter: filter,
        depthBuffer: depth,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      });
    this.rtScene = rt(THREE.NearestFilter, true);
    this.rtOut = rt(THREE.LinearFilter, false);
    this.quantMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.rtScene.texture },
        tHud: { value: null },
        uHud: { value: 0 },
        uRes: { value: this.size },
        uQuant: { value: 1 },
        uUnder: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: FULL_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene; uniform sampler2D tHud; uniform float uHud; uniform vec2 uRes; uniform float uQuant; uniform float uUnder; uniform float uTime;
        // the PS1 GPU's dither table (added to 8-bit colour before it is cut to 5 bits)
        const float DM[16] = float[16](-4.0, 0.0, -3.0, 1.0,  2.0, -2.0, 3.0, -1.0,  -3.0, 1.0, -4.0, 0.0,  3.0, -1.0, 2.0, -2.0);
        void main() {
          vec2 uv = gl_FragCoord.xy / uRes;
          vec2 suv = uv;
          if (uUnder > 0.5) suv.x += sin(uv.y * 26.0 + uTime * 2.3) * 0.0045 + sin(uv.y * 9.0 - uTime * 1.1) * 0.002;   // under water the picture sways
          vec3 c = texture2D(tScene, suv).rgb;
          if (uUnder > 0.5) c = c * vec3(0.5, 0.82, 0.95) + vec3(0.0, 0.035, 0.06);
          if (uQuant > 0.5) {
            ivec2 p = ivec2(gl_FragCoord.xy);
            int py = (int(uRes.y) - 1 - p.y) & 3;
            vec3 c8 = floor(c * 255.0 + 0.5) + DM[py * 4 + (p.x & 3)];
            c = clamp(floor(c8 / 8.0), 0.0, 31.0) / 31.0;
          }
          if (uHud > 0.5) { vec4 h = texture2D(tHud, uv); c = mix(c, h.rgb, h.a); }
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quantScene = fullTri(this.quantMat);
    // the CRT's glow: the bright parts at half size, blurred across and then down (two small passes)
    this.glowSize = new THREE.Vector2(160, 120);
    const grt = () =>
      new THREE.WebGLRenderTarget(160, 120, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      });
    this.glowA = grt();
    this.glowB = grt();
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: this.rtOut.texture },
        uRes: { value: this.glowSize },
        uThr: { value: CRT.thr },
      },
      vertexShader: FULL_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc; uniform vec2 uRes; uniform float uThr;
        void main() { vec3 c = texture2D(tSrc, gl_FragCoord.xy / uRes).rgb; gl_FragColor = vec4(max(c - uThr, 0.0) / (1.0 - uThr), 1.0); }`,
      depthTest: false,
      depthWrite: false,
    });
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: null },
        uRes: { value: this.glowSize },
        uDir: { value: new THREE.Vector2(1, 0) },
        uSig: { value: 1.8 },
      },
      vertexShader: FULL_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc; uniform vec2 uRes; uniform vec2 uDir; uniform float uSig;
        void main() {
          vec2 uv = gl_FragCoord.xy / uRes; vec3 s = vec3(0.0); float ws = 0.0;
          for (int i = -4; i <= 4; i += 1) { float w = exp(-float(i * i) / (2.0 * uSig * uSig)); s += texture2D(tSrc, uv + uDir * float(i) / uRes).rgb * w; ws += w; }
          gl_FragColor = vec4(s / ws, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.brightScene = fullTri(this.brightMat);
    this.blurScene = fullTri(this.blurMat);
    this.game = new THREE.Vector2(RES.x, RES.y); // the game's own rows and columns (320 wide), whatever the resolution
    this.blitMat = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: this.rtOut.texture },
        tGlow: { value: this.glowA.texture },
        uSrc: { value: this.size },
        uGame: { value: this.game },
        uOut: { value: new THREE.Vector2(1, 1) },
        uOff: { value: new THREE.Vector2() },
        uCrt: { value: 1 },
        uLines: { value: CRT.lines },
        uGlow: { value: CRT.glow },
        uKnee: { value: CRT.knee },
        uWhite: { value: CRT.white },
        uVig: { value: CRT.vig },
        uSat: { value: CRT.sat },
        uSmear: { value: CRT.smear },
        uCurve: { value: CRT.curve },
      },
      vertexShader: FULL_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc; uniform sampler2D tGlow; uniform vec2 uSrc; uniform vec2 uGame; uniform vec2 uOut; uniform vec2 uOff; uniform float uCrt;
        uniform float uLines; uniform float uGlow; uniform float uKnee; uniform float uWhite; uniform float uVig; uniform float uSat; uniform float uSmear; uniform float uCurve;
        // "sharp bilinear": whole-pixel blocks, with a one-pixel blend only at block edges, so a
        // non-integer scale still gives evenly sized pixels (q: 0..1 across the picture)
        vec3 sharp(vec2 q) {
          vec2 texel = q * uSrc;
          vec2 sc = max(floor(uOut / uSrc), vec2(1.0));
          vec2 tf = floor(texel), s = fract(texel) - 0.5;
          vec2 rr = 0.5 - 0.5 / sc;
          vec2 f = (s - clamp(s, -rr, rr)) * sc + 0.5;
          return texture2D(tSrc, (tf + f) / uSrc).rgb;
        }
        float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        void main() {
          vec2 q = (gl_FragCoord.xy - uOff) / uOut;
          if (uCrt < 0.5) { gl_FragColor = vec4(sharp(q), 1.0); return; }
          // the tube bulges, so the picture (scanlines and all) bows in toward its edges. Scaled so the middle of each
          // edge stays put (nothing the HUD draws by an edge is lost): only the corners roll off, softly
          vec2 uv = q * 2.0 - 1.0;
          float A = uOut.x / uOut.y, r2 = uv.x * uv.x * A * A + uv.y * uv.y;
          vec2 cv = uv * (1.0 + uCurve * 0.5 * r2) / vec2(1.0 + uCurve * 0.5 * A * A, 1.0 + uCurve * 0.5);
          vec2 soft = max(vec2(0.006, 0.008), 2.5 / uOut);
          float edge = (1.0 - smoothstep(1.0 - soft.x, 1.0, abs(cv.x))) * (1.0 - smoothstep(1.0 - soft.y, 1.0, abs(cv.y)));
          if (edge <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
          q = cv * 0.5 + 0.5;
          vec3 c = sharp(q);
          // composite smear: the colour (not the brightness) runs sideways over about a pixel, landing a hair right,
          // and runs a little hot
          vec3 sm = vec3(0.0); float ws = 0.0;
          for (int i = -2; i <= 2; i += 1) { float w = exp(-float(i * i) / (2.0 * uSmear * uSmear)); sm += texture2D(tSrc, q + vec2((float(i) - 0.44) / uGame.x, 0.0)).rgb * w; ws += w; }
          sm /= ws;
          c = vec3(luma(c)) + (sm - vec3(luma(sm))) * uSat;
          c += uGlow * texture2D(tGlow, q).rgb;                          // the lights glow
          // a scanline for each of the game's rows, a bright row swelling over its gap; faded out where the rows are
          // too few pixels tall to hold one cleanly
          float lines = uLines * smoothstep(1.6, 3.0, uOut.y / uGame.y);
          float depth = lines * (1.0 - 0.55 * clamp(luma(c), 0.0, 1.0));
          c *= (1.0 - depth * (0.5 + 0.5 * cos(6.2831853 * fract(q.y * uGame.y)))) / (1.0 - lines * 0.30);
          c *= clamp(1.0 - uVig * (cv.x * cv.x * cv.y * cv.y * 0.6 + dot(cv, cv) * 0.25), 0.0, 1.0);   // darker corners
          float sh = uWhite - uKnee; c = mix(c, uKnee + sh * tanh((c - uKnee) / sh), step(uKnee, c));      // whites ease off, never clip
          gl_FragColor = vec4(c * edge, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.blitScene = fullTri(this.blitMat);
    this.cam2 = new THREE.Camera();
    this.view = { x: 0, y: 0, w: 1, h: 1 };
    this.tall = 1.0; // held upright (a phone), the picture may grow taller than 4:3, up to this height:width (square;
    // much taller widens the camera's vertical angle so far the picture looks stretched). 0: off
    this.reserve = null; // () => ({ top, bottom }): CSS px a taller picture keeps clear of (the touch controls)
    this.aspect = 4 / 3; // the picture's shape (width / height); the internal picture is always 320 wide
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.round(window.innerWidth * dpr)),
      H = Math.max(1, Math.round(window.innerHeight * dpr));
    this.r.setSize(W, H, false);
    this.r.domElement.style.width = `${window.innerWidth}px`;
    this.r.domElement.style.height = `${window.innerHeight}px`;
    // the largest 4:3 picture that fits, centred (black bars, like a 4:3 TV picture)
    let w = W,
      h = Math.round((W * 3) / 4);
    if (h > H) {
      h = H;
      w = Math.round((H * 4) / 3);
    }
    let y = Math.floor((H - h) / 2);
    // held upright, a 4:3 picture is a thin strip across the middle: it grows taller instead (up to square) into the room
    // between what the touch controls keep clear above and below. The view across stays the same (main.js widens the
    // camera's vertical angle), so it shows more above and below, at the same pixel size
    if (this.tall && H > W) {
      const rs = this.reserve?.() || { top: 0, bottom: 0 },
        top = Math.round(rs.top * dpr),
        bot = Math.round(rs.bottom * dpr),
        room = H - top - bot;
      if (room > h) {
        h = Math.min(room, Math.round(W * this.tall));
        w = W;
        y = bot + Math.floor((room - h) / 2);
      }
    }
    this.view = { x: Math.floor((W - w) / 2), y, w, h }; // (y counts up from the bottom, as GL's viewport does)
    this.aspect = w / h;
    this.setLow(this.low);
  }

  setLow(on) {
    this.low = on;
    const w = on ? RES.x : Math.min(this.view.w, 1600),
      h = Math.round(w / this.aspect); // 320x240 at 4:3; taller upright
    this.size.set(w, h);
    U.uRes.value.set(w, h);
    this.rtScene.setSize(w, h);
    this.rtOut.setSize(w, h);
    this.game.set(RES.x, RES.x / this.aspect);
    this.glowSize.set(160, Math.round(160 / this.aspect));
    this.glowA.setSize(this.glowSize.x, this.glowSize.y);
    this.glowB.setSize(this.glowSize.x, this.glowSize.y);
  }

  render(scene, camera) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const r = this.r;
    r.setRenderTarget(this.rtScene);
    r.setClearColor(0x00_00_00, 1);
    r.render(scene, camera);
    this.quantMat.uniforms.uQuant.value = this.quant ? 1 : 0;
    this.quantMat.uniforms.uUnder.value = this.under || 0;
    this.quantMat.uniforms.uTime.value = this.time || 0;
    this.quantMat.uniforms.tHud.value = this.hud;
    this.quantMat.uniforms.uHud.value = this.hud ? 1 : 0;
    r.setRenderTarget(this.rtOut);
    r.render(this.quantScene, this.cam2);
    if (this.crt) {
      // the glow: bright parts at half size, blurred across, then down
      const b = this.blurMat.uniforms;
      r.setRenderTarget(this.glowA);
      r.render(this.brightScene, this.cam2);
      b.tSrc.value = this.glowA.texture;
      b.uDir.value.set(1, 0);
      b.uSig.value = 1.8;
      r.setRenderTarget(this.glowB);
      r.render(this.blurScene, this.cam2);
      b.tSrc.value = this.glowB.texture;
      b.uDir.value.set(0, 1);
      b.uSig.value = 1.35;
      r.setRenderTarget(this.glowA);
      r.render(this.blurScene, this.cam2);
    }
    r.setRenderTarget(null);
    r.setScissorTest(false);
    r.setViewport(0, 0, r.domElement.width, r.domElement.height);
    r.setClearColor(0x00_00_00, 1);
    r.clear();
    const v = this.view;
    r.setViewport(v.x, v.y, v.w, v.h);
    this.blitMat.uniforms.uOut.value.set(v.w, v.h);
    this.blitMat.uniforms.uOff.value.set(v.x, v.y);
    this.blitMat.uniforms.uCrt.value = this.crt ? 1 : 0;
    r.autoClear = false;
    r.render(this.blitScene, this.cam2);
    r.autoClear = true;
  }

  // the 320x240 picture as it is before scaling (for stills)
  readFrame() {
    const { x: w, y: h } = this.size,
      px = new Uint8Array(w * h * 4);
    this.r.readRenderTargetPixels(this.rtOut, 0, 0, w, h, px);
    return { w, h, px };
  }
}
