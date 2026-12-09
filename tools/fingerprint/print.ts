// The fingerprint page's driver (tools/fingerprint.ts runs it): boot the app
// in a same-origin frame with Math.random seeded and the clock faked, drive
// its animation frames by hand under a scripted input, and POST a hash of
// every scene it drew every `every` frames. Two runs of the same code give
// the same list; a change that moves a vertex, a matrix, a uniform or a
// random draw changes it from that frame on.
import type * as THREE from "three";

interface Act {
  at: number;
  down?: string;
  up?: string;
  go?: [number, number, number | null];
}
interface Script {
  frames: number;
  every: number;
  needsGame?: boolean;
  acts: Act[];
}
interface Driven extends Window {
  __fakeNow: number;
  __driving: boolean;
  __raf: FrameRequestCallback[];
  __scenes: THREE.Scene[];
  game?: {
    state?: unknown;
    go: (x: number, z: number, yaw: number | null) => void;
  };
}

const query = new URLSearchParams(location.search);
const target = new URL(query.get("app") ?? "", location.href);
const script = JSON.parse(query.get("script") ?? "{}") as Script;
const collect = query.get("collect");
const errors: string[] = [];
(window as unknown as { printErrors: string[] }).printErrors = errors;
const frame = document.querySelector("#app") as HTMLIFrameElement;

// Runs first in the app: a seeded Math.random that three's uuids do not draw
// from (an extra helper object must not shift the game's draws), a faked
// clock, and the animation frames queued for the driver. Park-Miller, which
// needs no bit operations.
const HOOK = `<base href="${target.href}"><script>
  (() => {
    const errors = parent.printErrors;
    addEventListener("error", (e) => errors.push(String(e.error?.stack ?? e.message)), true);
    addEventListener("unhandledrejection", (e) => errors.push(String(e.reason?.stack ?? e.reason)));
    const stream = (seed) => () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const seeded = stream(20261209);
    const uuid = stream(1234567);
    Math.random = () =>
      (new Error().stack ?? "").includes("generateUUID") ? uuid() : seeded();
    window.__fakeNow = 0;
    window.__driving = false;
    const realNow = performance.now.bind(performance);
    performance.now = () => (window.__driving ? window.__fakeNow : realNow());
    window.__raf = [];
    window.requestAnimationFrame = (cb) => window.__raf.push(cb);
    window.cancelAnimationFrame = () => undefined;
  })();
</${"script"}>`;

// After the import map: the scenes drawn, by first draw. The renderer's
// render() is an own property, so the tap is the hook it calls per scene.
const TAP = `<script type="module">
  import * as THREE from "three";
  window.__scenes = [];
  const before = THREE.Object3D.prototype.onBeforeRender;
  THREE.Object3D.prototype.onBeforeRender = function (...args) {
    if (this.isScene && !window.__scenes.includes(this)) {
      window.__scenes.push(this);
    }
    return before.apply(this, args);
  };
</${"script"}>`;

// a polynomial hash mod a prime below 2^31: exact in doubles, no bit operations
const PRIME = 2_147_483_629;
const START = 5381;
const mix = (h: number, byte: number) => (h * 257 + byte + 1) % PRIME;
const hashBytes = (bytes: Uint8Array, start = START) => {
  let h = start;
  for (const byte of bytes) {
    h = mix(h, byte);
  }
  return h;
};
const text = new TextEncoder();
const hashText = (s: string, h: number) => hashBytes(text.encode(s), h);
const viewBytes = (a: ArrayBufferView) =>
  new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const fold = (h: number, value: number) =>
  mix(mix(h, value % 65_536), Math.floor(value / 65_536));

interface Hashable {
  array: ArrayBufferView;
  version: number;
}
const cache = new WeakMap<Hashable, { version: number; h: number }>();
function hashArray(attr: Hashable): number {
  const hit = cache.get(attr);
  if (hit && hit.version === attr.version) {
    return hit.h;
  }
  const h = hashBytes(viewBytes(attr.array));
  cache.set(attr, { version: attr.version, h });
  return h;
}

const num = (v: number) => (Object.is(v, -0) ? "-0" : String(v));
type Valued = Partial<
  THREE.Color & THREE.Vector4 & THREE.Matrix4 & THREE.Texture
> & {
  isColor?: boolean;
  isTexture?: boolean;
  isMatrix3?: boolean;
  isMatrix4?: boolean;
};
function objectKey(v: Valued): string {
  if (v.isTexture) {
    const img = v.image as { width?: number; height?: number } | undefined;
    return `tex:${v.name}:${img?.width}x${img?.height}:${v.offset?.x},${v.offset?.y}:${v.repeat?.x},${v.repeat?.y}`;
  }
  if (v.isColor) {
    return `c:${num(v.r ?? 0)},${num(v.g ?? 0)},${num(v.b ?? 0)}`;
  }
  if (v.isMatrix3 || v.isMatrix4) {
    return `m:${(v.elements ?? []).map(num).join(",")}`;
  }
  if (typeof v.x === "number") {
    return `v:${num(v.x)},${num(v.y ?? 0)},${num(v.z ?? 0)},${num(v.w ?? 0)}`;
  }
  return "object";
}
function valueKey(v: unknown, depth = 0): string {
  if (typeof v === "number") {
    return num(v);
  }
  if (v === null || typeof v !== "object") {
    return String(v);
  }
  if (ArrayBuffer.isView(v)) {
    return `arr:${hashBytes(viewBytes(v))}`;
  }
  if (Array.isArray(v)) {
    return depth > 3
      ? "[...]"
      : `[${v.map((x) => valueKey(x, depth + 1)).join(",")}]`;
  }
  return objectKey(v as Valued);
}
function materialKey(m: THREE.Material | THREE.Material[]): string {
  if (Array.isArray(m)) {
    return m.map(materialKey).join("|");
  }
  const shader = m as Partial<THREE.ShaderMaterial> & {
    color?: unknown;
    map?: unknown;
  };
  const parts = [
    m.type,
    m.name,
    m.visible,
    m.side,
    m.transparent,
    m.opacity,
    m.depthWrite,
    m.depthTest,
    m.blending,
    valueKey(shader.color),
    valueKey(shader.map),
  ].map(String);
  for (const k of Object.keys(shader.uniforms ?? {}).sort()) {
    parts.push(`${k}=${valueKey(shader.uniforms?.[k]?.value)}`);
  }
  if (shader.vertexShader) {
    parts.push(
      String(hashText(shader.vertexShader, START)),
      String(hashText(shader.fragmentShader ?? "", START))
    );
  }
  parts.push(JSON.stringify(shader.defines ?? {}));
  return parts.join(";");
}
function geometryHash(g: THREE.BufferGeometry, start: number): number {
  let h = start;
  for (const [name, a] of Object.entries(g.attributes)) {
    h = hashText(`${name}:${a.itemSize}:${a.count}`, h);
    const data =
      "isInterleavedBufferAttribute" in a
        ? (a as THREE.InterleavedBufferAttribute).data
        : a;
    h = fold(h, hashArray(data as unknown as Hashable));
  }
  if (g.index) {
    h = fold(h, hashArray(g.index as unknown as Hashable));
  }
  const groups = g.groups
    .map((x) => `${x.start}/${x.count}/${x.materialIndex}`)
    .join(",");
  return hashText(`${g.drawRange.start},${g.drawRange.count},${groups}`, h);
}
interface Drawn extends THREE.Object3D {
  geometry?: THREE.BufferGeometry;
  material?: THREE.Material | THREE.Material[];
  isLight?: boolean;
  color?: THREE.Color;
  intensity?: number;
  isInstancedMesh?: boolean;
  instanceMatrix?: THREE.InstancedBufferAttribute;
  count?: number;
  morphTargetInfluences?: number[];
}
function objectHash(o: Drawn, start: number): number {
  let h = hashText(
    `${o.type}|${o.name}|${o.visible}|${o.renderOrder}|${o.frustumCulled}|${o.children.length}`,
    start
  );
  h = hashBytes(viewBytes(new Float32Array(o.matrixWorld.elements)), h);
  h = hashBytes(viewBytes(new Float32Array(o.matrix.elements)), h);
  if (o.geometry) {
    h = geometryHash(o.geometry, h);
  }
  if (o.material) {
    h = hashText(materialKey(o.material), h);
  }
  if (o.isLight) {
    h = hashText(`${valueKey(o.color)}:${o.intensity}`, h);
  }
  if (o.isInstancedMesh && o.instanceMatrix) {
    h = fold(h, hashArray(o.instanceMatrix as unknown as Hashable));
    h = hashText(String(o.count), h);
  }
  if (o.morphTargetInfluences) {
    h = hashText(o.morphTargetInfluences.map(num).join(","), h);
  }
  for (const child of o.children) {
    h = objectHash(child as Drawn, h);
  }
  return h;
}
function stateHash(view: Driven): string {
  const state = view.game?.state;
  if (!state) {
    return "";
  }
  const seen = new WeakSet<object>();
  const json = JSON.stringify(state, (_k, v: unknown) => {
    if (typeof v === "number") {
      return num(v);
    }
    if (typeof v !== "object" || v === null) {
      return v;
    }
    const three = v as { isObject3D?: boolean; isMaterial?: boolean };
    if (three.isObject3D || three.isMaterial || seen.has(v)) {
      return "~";
    }
    seen.add(v);
    return v;
  });
  return hashText(json, START).toString(36);
}
function canvasHash(doc: Document): string {
  let h = START;
  for (const c of doc.querySelectorAll("canvas")) {
    const ctx = c.width > 0 ? c.getContext("2d") : null;
    if (ctx) {
      h = hashBytes(
        new Uint8Array(ctx.getImageData(0, 0, c.width, c.height).data.buffer),
        h
      );
    }
  }
  return h.toString(36);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ready(view: Driven) {
  for (let i = 0; i < 600; i += 1) {
    if (view.__raf.length > 0 && (!script.needsGame || view.game)) {
      return;
    }
    // biome-ignore lint/performance/noAwaitInLoops: polling the app's boot
    await sleep(100);
  }
}

function act(view: Driven, a: Act) {
  if (a.go) {
    view.game?.go(...a.go);
    return;
  }
  view.dispatchEvent(
    new KeyboardEvent(a.down ? "keydown" : "keyup", {
      code: a.down ?? a.up ?? "",
    })
  );
}

function sceneHash(view: Driven): string {
  let h = START;
  for (const scene of view.__scenes) {
    scene.updateMatrixWorld();
    h = objectHash(scene, h);
  }
  return h.toString(36);
}

function drive(view: Driven): string[] {
  const prints: string[] = [];
  const stepMs = 1000 / 60;
  view.__driving = true;
  for (let f = 0; f < script.frames; f += 1) {
    for (const a of script.acts.filter((x) => x.at === f)) {
      act(view, a);
    }
    view.__fakeNow += stepMs;
    const queue = view.__raf;
    view.__raf = [];
    for (const cb of queue) {
      cb(view.__fakeNow);
    }
    if ((f + 1) % script.every === 0) {
      const doc = frame.contentDocument as Document;
      prints.push(
        `${f + 1}:${sceneHash(view)}:${stateHash(view)}:${canvasHash(doc)}`
      );
    }
  }
  return prints;
}

frame.addEventListener("load", async () => {
  const view = frame.contentWindow as unknown as Driven;
  await ready(view);
  await sleep(500);
  const prints = drive(view);
  fetch(
    `http://localhost:${collect}/print?page=${encodeURIComponent(query.get("app") ?? "")}`,
    {
      method: "POST",
      body: JSON.stringify({ prints, errors, scenes: view.__scenes.length }),
    }
  );
});

const html = await (await fetch(target)).text();
frame.srcdoc = html
  .replace(/<head[^>]*>/i, (head) => head + HOOK)
  .replace(
    /(?<map><script type="importmap">[\s\S]*?<\/script>)/i,
    (map) => map + TAP
  );
