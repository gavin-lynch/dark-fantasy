// Hollowmere: a small dark-fantasy PS1-style game. A knight in a village stuck in endless dusk under Blackspire
// Keep: run, jump, climb, swim, and gather the fifteen soul shards.
import * as THREE from "three";
import {
  Frame,
  U,
  mat,
  setLight,
  setAmbient,
  setFog,
  canvasTex,
} from "./ps1.ts";
import {
  buildLevel,
  SUN,
  LIGHT,
  WATER_Y,
  DAWN_SUN,
  DAWN,
  CY,
  HALL,
} from "./level.ts";
import { FOG_COLOR, DAWN_FOG } from "./textures.ts";
import { Player, FollowCam, blobShadow } from "./player.ts";
import { tintHero, SWORD, ATTACKS } from "./hero.ts";
import { makePerson, seat, animate as animatePerson } from "./people.ts";
import { Builder } from "./level.ts";
import { Hud, wrap } from "./hud.ts";
import { Sfx } from "./audio.ts";
import { initPhysics, Physics, waveY, RAPIER, G, groups } from "./physics.ts";
import { buildFar } from "./far.ts";
import { Enemies } from "./enemies.ts";
import { Banner } from "./cloth.ts";
import { Trees } from "./trees.ts";
import { Fish } from "./fish.ts";
import { Touch } from "./touch.ts";

await initPhysics();

const Q = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>("#c");
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const frame: any = new Frame(canvas);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, 4 / 3, 0.15, 1600);

// the GTE lights for everything that moves: the moon, a violet fill from the south, a little warm bounce
setLight(0, SUN, LIGHT.sun, LIGHT.sunK);
setLight(1, LIGHT.fillDir, LIGHT.fill, LIGHT.fillK + 0.08);
setLight(2, new THREE.Vector3(0, -1, 0), new THREE.Color("#8a5a3a"), 0.16);
setAmbient(LIGHT.sky, LIGHT.skyK * 0.9);
// a near depth cue, then a long thin tail so the far lands fade in layers out to the horizon
const FOG = [FOG_COLOR, 26, 170, { a: 0.55, near: 160, far: 1150 }];
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
setFog(...(FOG as [any, any, any, any]));

const level = buildLevel(scene);
const W = level.world;
const far = buildFar(scene, level); // the lands beyond the valley, out to the horizon
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const sfx: any = new Sfx();
const hud = new Hud();
// the camera's fov is always set as it would be for a 4:3 picture; a taller picture (a phone held upright) keeps the
// same view across and widens the vertical angle to match, so it sees more above and below (applied in render())
const vfov = (f) =>
  frame.aspect >= 4 / 3 - 1e-3
    ? f
    : (2 *
        Math.atan((Math.tan((f * Math.PI) / 360) * (4 / 3)) / frame.aspect) *
        180) /
      Math.PI;
document.fonts
  ?.load('8px "Press Start 2P"')
  .then(() => hud.clearCache())
  // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
  .catch(() => {});

// ---------- skulls (the collectables): the bone-white skulls of the lost, eyes glowing, a ghostly halo ----------
const GEM_COLS = ["#8affd8", "#7ae0ff", "#b8ffc8", "#c8f0ff", "#9ab8ff"];
const SKULL = (() => {
  const flat = (g) => {
    const n = g.toNonIndexed();
    n.computeVertexNormals();
    return n;
  };
  return {
    cranium: flat(
      new THREE.IcosahedronGeometry(0.3, 0)
        .scale(1, 0.9, 1.1)
        .translate(0, 0.07, -0.03)
    ),
    face: flat(new THREE.BoxGeometry(0.36, 0.2, 0.26).translate(0, -0.1, 0.1)),
    jaw: flat(new THREE.BoxGeometry(0.28, 0.1, 0.22).translate(0, -0.24, 0.1)),
    socket: new THREE.BoxGeometry(0.13, 0.11, 0.03),
    eye: new THREE.BoxGeometry(0.06, 0.05, 0.03),
    nose: new THREE.BoxGeometry(0.06, 0.08, 0.03),
    teeth: new THREE.BoxGeometry(0.22, 0.045, 0.03),
    halo: flat(new THREE.IcosahedronGeometry(0.42, 0)),
  };
})();
const BONE = mat({ color: "#f2e8cc", amb: 0.85, intensity: 1.15 }),
  SOCKET = mat({ color: "#1a1420", mode: "unlit" });
// a soft beam of light standing over each skull, bright at the bottom and fading out 14 m up (added on, B + F)
const BEAM_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.14, 0.28, 14, 6, 4, true).translate(
      0,
      7,
      0
    ),
    pos = g.attributes.position,
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    c = [];
  for (let i = 0; i < pos.count; i += 1) {
    const k = (1 - pos.getY(i) / 14) ** 1.6;
    c.push(k, k, k);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  return g;
})();
function makeSkull(col) {
  const g = new THREE.Group(),
    at2 = (m, x, y, z) => {
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
  at2(new THREE.Mesh(SKULL.cranium, BONE), 0, 0, 0);
  at2(new THREE.Mesh(SKULL.face, BONE), 0, 0, 0);
  at2(new THREE.Mesh(SKULL.jaw, BONE), 0, 0, 0);
  const glow = mat({ color: col, mode: "unlit", intensity: 1.2 });
  for (const s of [-1, 1]) {
    at2(new THREE.Mesh(SKULL.socket, SOCKET), s * 0.085, -0.03, 0.232);
    at2(new THREE.Mesh(SKULL.eye, glow), s * 0.085, -0.03, 0.245);
  }
  at2(new THREE.Mesh(SKULL.nose, SOCKET), 0, -0.11, 0.235);
  at2(
    new THREE.Mesh(SKULL.teeth, mat({ color: "#d8ccb0", mode: "unlit" })),
    0,
    -0.2,
    0.215
  );
  const halo = at2(
    new THREE.Mesh(
      SKULL.halo,
      mat({
        color: col,
        mode: "unlit",
        blend: "add",
        intensity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    0,
    0,
    0
  );
  halo.renderOrder = 3;
  g.scale.setScalar(1.6);
  g.userData = { halo, glow };
  return g;
}
function gemGeometry() {
  const n = 6,
    r = 0.27,
    top = [0, 0.44, 0],
    bot = [0, -0.42, 0],
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    ring = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    ring.push([Math.cos(a) * r, 0.07, Math.sin(a) * r]);
  }
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const p = [],
    nm = [];
  const tri = (a, b, c) => {
    const cx = (a[0] + b[0] + c[0]) / 3,
      cy = (a[1] + b[1] + c[1]) / 3,
      cz = (a[2] + b[2] + c[2]) / 3,
      l = Math.hypot(cx, cy, cz);
    for (const v of [a, b, c]) {
      p.push(...v);
      nm.push(cx / l, cy / l, cz / l);
    }
  };
  for (let i = 0; i < n; i += 1) {
    const a = ring[i],
      b = ring[(i + 1) % n];
    tri(top, b, a);
    tri(bot, a, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nm, 3));
  g.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)
  );
  return g;
}
const GEM_GEO = gemGeometry();
const gems = level.gemSpots.map((pos, i) => {
  const col = GEM_COLS[i % GEM_COLS.length],
    m = makeSkull(col);
  m.position.copy(pos);
  m.rotation.y = i * 1.3;
  scene.add(m);
  const beam = new THREE.Mesh(
    BEAM_GEO,
    mat({
      color: col,
      mode: "prelit",
      blend: "add",
      intensity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.set(pos.x, pos.y - 0.6, pos.z);
  beam.renderOrder = 3;
  scene.add(beam);
  const sh = blobShadow(level.atlas);
  sh.scale.setScalar(0.55);
  scene.add(sh);
  const g = W.ground(pos.x, pos.z, pos.y - 0.3, 0.05).y;
  sh.position.set(pos.x, g + 0.03, pos.z);
  return {
    mesh: m,
    beam,
    shadow: sh,
    base: pos.clone(),
    got: false,
    i,
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    follow: null as any,
  };
});
let gotCount = 0;
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const bits = [];
// little particle bursts: gem sparkles (B + F), splashes and clay dust
function fx(
  pos,
  color,
  n,
  { speed = 3, up = 3, size = 0.3, life = 0.7, add = true, grav = 9 } = {}
) {
  const m = mat({
    color,
    blend: add ? "add" : null,
    mode: "unlit",
    side: THREE.DoubleSide,
    intensity: add ? 1.2 : 1,
  });
  for (let k = 0; k < n; k += 1) {
    const b = new THREE.Mesh(GEM_GEO, m);
    b.position.copy(pos);
    b.scale.setScalar(size);
    const a = (k / n) * Math.PI * 2 + Math.random() * 0.5,
      sp = speed * (0.6 + Math.random() * 0.6);
    b.userData = {
      v: new THREE.Vector3(
        Math.cos(a) * sp,
        up * (0.6 + Math.random() * 0.8),
        Math.sin(a) * sp
      ),
      life,
      life0: life,
      size,
      grav,
    };
    scene.add(b);
    bits.push(b);
  }
}
const burst = (pos, color) => fx(pos, color, 12);
const splash = (p, n = 10) =>
  fx(new THREE.Vector3(p.x, WATER_Y + 0.05, p.z), "#9ab0c8", n, {
    speed: 1.6,
    up: 4.5,
    size: 0.2,
    life: 0.75,
    add: false,
    grav: 14,
  });
const dust = (p) =>
  fx(new THREE.Vector3(p.x, p.y, p.z), "#8a7a68", 8, {
    speed: 1.4,
    up: 1.6,
    size: 0.18,
    life: 0.5,
    add: false,
    grav: 4,
  });

// ---------- villagers ----------
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const npcs = [];
// the dialogue box holds four rows of 34; a longer line goes over as many pages as it needs, shared out evenly
const pages = (lines) =>
  lines.flatMap((ln) => {
    const r = wrap(ln, 34),
      per = Math.ceil(r.length / Math.ceil(r.length / 4)),
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      out = [];
    for (let i = 0; i < r.length; i += per) {
      out.push(r.slice(i, i + per).join(" "));
    }
    return out;
  });
const at = (m, x, y, z) => {
  m.position.set(x, y, z);
  return m;
};
const sunAt = (p) => ({ value: W.sunlit([p.x, p.y + 1.4, p.z]) ? 1 : 0.2 });
{
  const b = level.npcSpots.baker;
  const p = makePerson(scene, 31, {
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
    sunK: sunAt(b.pos),
  });
  p.root.position.copy(b.pos);
  p.root.rotation.y = b.yaw;
  npcs.push({
    p,
    name: "MIRA THE BAKER",
    home: b.yaw,
    face: true,
    lines: [
      "Bread's still warm, sir knight. Little else is, in Hollowmere.",
      "The bells of Blackspire stopped a year past. The sun went with them. It has been dusk ever since.",
      "The dead of the long night can't rest. Their skulls lie all over the valley, eyes still glowing. Fifteen of them.",
      "There's one grinning down from the old granary roof. The crates beside it make good steps.",
      "The Grand Stair climbs straight up the hill to the keep. Walk up the avenue from the square; the Pilgrim Gate stands at the foot of the stair.",
    ],
    happy: [
      "You did it, sir knight! The sun came up over the hill, and I wept right into the dough.",
      "There's a dawn loaf in the oven, the first in a year. Honey and oats. The whole square can smell it.",
      "Have you seen the fountain? Flowers round the rim, and a crystal of morning light over it. The children can't stop staring.",
      "Hollowmere will sing tonight. Come back for supper. You'll never pay for bread here again.",
    ],
    cheer: "Sir knight! The sun! Real sunlight on my doorstep!",
  });
}
{
  const f = level.npcSpots.fisher;
  const p = makePerson(scene, 58, {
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
    sunK: { value: 1 },
  });
  seat(p, { legs: -1.4, knees: 1.5, arms: [-1.0, -0.5] });
  p.root.position.set(f.pos.x + 0.05, f.pos.y + 0.12 - 0.94 * p.scale, f.pos.z);
  p.root.rotation.y = f.yaw;
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.022, 2.6, 4),
    mat({ color: "#4a3424", amb: 0.4 })
  );
  rod.position.set(0, 2.0, 1.6);
  rod.rotation.x = 0.95;
  p.root.add(rod);
  p.root.updateMatrixWorld(true);
  const tip = p.root.localToWorld(
    new THREE.Vector3(0, 2.0 + Math.cos(0.95) * 1.3, 1.6 + Math.sin(0.95) * 1.3)
  );
  const lg = new THREE.BufferGeometry().setFromPoints([
    tip,
    new THREE.Vector3(tip.x + 0.3, WATER_Y, tip.z),
  ]);
  scene.add(new THREE.Line(lg, mat({ color: "#a8b0c0", unlit: true })));
  const tamRod = { rod, lg, p };
  W.cyl(f.pos.x - 0.1, f.pos.z, 0.38, f.pos.y, f.pos.y + 1.0, { cast: false });
  npcs.push({
    p,
    name: "OLD TAM",
    home: f.yaw,
    face: false,
    rod: tamRod,
    lines: [
      "Nothing bites in the mere any more. Only the cold.",
      "Saw a skull grinning out on the drowned stones to the west. Hop from one to the next...",
      "...and mind the water. Black as ink, and deeper than it looks.",
    ],
    happy: [
      "Had a bite just now! First in a year. Lost him, mind. Doesn't matter one bit.",
      "The mere's gone from ink to silver. I can see the stones on the bottom again.",
      "I'll sit here and watch the sun climb. Then a real sundown, and a real night after. Imagine that.",
    ],
    cheer: "A bite! I had a bite! First in a year, sir knight!",
  });
}
{
  const d = level.npcSpots.digger;
  const p = makePerson(scene, 77, {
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
    sunK: sunAt(d.pos),
  });
  p.root.position.copy(d.pos);
  p.root.rotation.y = d.yaw;
  // his spade in his right hand, upright like a staff (the arm holds still; the spade turns against it to stand straight)
  p.fixed.arm0 = [-0.32, -0.6];
  const spade = new THREE.Group();
  spade.rotation.x = 0.92;
  spade.position.set(
    0,
    -0.32 - 0.98 * Math.cos(0.92),
    0.03 - 0.98 * Math.sin(0.92)
  );
  p.arms[0][1].add(spade);
  const haft = mat({ color: "#5a4028", amb: 0.4 }),
    iron = mat({ color: "#6a6a76", amb: 0.45 });
  spade.add(
    at(
      new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.28, 5), haft),
      0,
      0.78,
      0
    )
  );
  spade.add(
    at(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), haft), 0, 1.42, 0)
  ); // the T-grip
  spade.add(
    at(
      new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.025), iron),
      0,
      0.06,
      0
    )
  );
  spade.add(
    at(
      new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.035), iron),
      0,
      0.24,
      0
    )
  ); // the socket
  npcs.push({
    p,
    name: "BRAM THE DIGGER",
    home: d.yaw,
    face: true,
    lines: [
      "Dig, dig. They don't stay buried, not since the bells stopped.",
      "There's a skull lying at the crypt door. Wasn't me. Take it. The dead won't mind... I think.",
      "The keep road starts behind me: up the bluff past the gibbet, then over the gorge bridge. Don't look in the cage. Or down.",
    ],
    happy: [
      "Quiet in the graveyard now. Proper quiet. Nobody climbing out, nobody grinning at me.",
      "Reckon I'll plant flowers on the graves instead of digging new ones. Makes a nice change.",
      "The dead are resting, thanks to you. So am I, for once. Off you go, hero.",
    ],
    cheer: "Quiet graves at last! Lovely, lovely quiet.",
  });
}
{
  const w = level.npcSpots.warden;
  const p = makePerson(scene, 91, {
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
    sunK: sunAt(w.pos),
  });
  p.root.position.copy(w.pos);
  p.root.rotation.y = w.yaw;
  const spear = new THREE.Group();
  spear.position.set(0.34, 0, 0.12);
  p.root.add(spear);
  spear.add(
    at(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 2.3, 4),
        mat({ color: "#3a2a1e", amb: 0.4 })
      ),
      0,
      1.15,
      0
    )
  );
  spear.add(
    at(
      new THREE.Mesh(
        new THREE.ConeGeometry(0.05, 0.3, 4),
        mat({ color: "#9a9aa6", amb: 0.5 })
      ),
      0,
      2.42,
      0
    )
  );
  npcs.push({
    p,
    name: "THE LAST WARDEN",
    home: w.yaw,
    face: true,
    lines: [
      "Halt! ...No. Go on. There is no one left to keep out. I only stand at the top of these stairs out of habit.",
      "Lord Corvane sealed the keep and rang the bells until they cracked. Then, silence. Then the dusk.",
      "Gather all fifteen skulls and let their spirits go. Then the bells will ring, and perhaps the great doors will open for you.",
      "The stairs inside the side walls climb to the wall-walk. I have seen skulls grinning up there.",
    ],
    happy: [
      "Sir Aldric! The bells, the doors, the sun! All my years on these stairs and I never thought to see it.",
      "The great hall stands open. Lord Corvane waits on his throne within. Go and pay your respects.",
      "I may even take my helmet off. ...Tomorrow, perhaps. Habit, you understand.",
    ],
    cheer: "Sir Aldric! The bells! I heard the bells ring!",
  });
}

// ---------- physics: the props, the hanging signs, the rope bridge and the boat ----------
// ---------- Osric the Stargazer, practising his magic out on the landing before his tower's door (tower.js) ----------
const TW = level.tower;
const wizard = (() => {
  const c = TW.osric;
  const p = makePerson(scene, 222, {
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
    sunK: { value: 0.25 },
  });
  p.root.position.copy(c);
  p.root.rotation.y = Math.PI; // facing up the bridge
  // his staff, gnarled, a crystal in its crown
  const staff = new THREE.Group();
  staff.rotation.x = 0.4;
  staff.position.set(0, -0.3, 0.05);
  p.arms[0][1].add(staff);
  staff.add(
    at(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.035, 1.9, 5),
        mat({ color: "#6a4a2a", amb: 0.5 })
      ),
      0,
      0.25,
      0
    )
  );
  for (const [x, y, rz] of [
    [0.05, 1.12, -0.6],
    [-0.05, 1.15, 0.6],
  ]) {
    const twig = at(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.18, 0.02),
        mat({ color: "#5a3a20", amb: 0.5 })
      ),
      x,
      y,
      0
    );
    twig.rotation.z = rz;
    staff.add(twig);
  } // the crown's twisted prongs
  const gem = at(
    new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0).scale(1, 1.6, 1),
      mat({ color: "#b0e8ff", mode: "unlit", intensity: 1.3 })
    ),
    0,
    1.3,
    0
  );
  staff.add(gem);
  const flare = at(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.2, 0),
      mat({
        color: "#8ad0ff",
        mode: "unlit",
        blend: "add",
        intensity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    0,
    1.3,
    0
  );
  flare.renderOrder = 3;
  staff.add(flare);
  W.cyl(c.x, c.z, 0.4, c.y, c.y + 1.9, { cast: false });
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const n: any = {
    p,
    name: "OSRIC THE STARGAZER",
    home: Math.PI,
    face: true,
    wizard: true,
    staff,
    flare,
    healT: -99,
    lines: [
      "Ah! A visitor. Mind the circle, it nips. Osric, stargazer and student of the impossible, at your service. Do look round the tower; mind the cauldron.",
      "The bells did not simply stop, you know. Lord Corvane bound their voices into the skulls of the dead, so the night could never end. Free the souls, and you free the bells.",
      "I read the stars for skulls. One grins on the rim of the keep's well. Two sit high on the castle walls, where only a climber would look. And one sits on my own bridge. I have grown rather fond of it, but take it, take it.",
      "And the sea stones off the shore hold another. The little fish know. So does the shark. It has opinions about knights.",
      "There. A mending charm for the road. Come back when you are bruised; I always have a spare.",
    ],
    happy: [
      "Splendid, splendid! A sunrise! I had quite forgotten the sky could be that colour. I shall need new inks.",
      "Freed souls, freed bells and a fresh dawn. I have rewritten three chapters of my book already.",
      "I hung a little something over the fountain in the square: a crystal of morning light, with your fifteen souls round it.",
      "And a mending charm, as ever. Even heroes bruise.",
    ],
    cheer: "Splendid! Do go and look at the fountain, sir knight!",
  };
  n.onTalk = () => {
    if (S.t - n.healT > 30) {
      n.healT = S.t;
      player.hp = player.maxHp;
      S.lifeFlash = 1;
      sfx.spell();
      fx(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), "#b8a0ff", 18, {
        speed: 2,
        up: 3,
        size: 0.1,
        life: 0.9,
        grav: -2,
      });
    }
  };
  npcs.push(n);
  return n;
})();
// his magic: the rune circle, three orbiting orbs, books afloat, the orrery, the cauldron's glow, potions, the crystal
// ball, candles under the ceiling, the crystals and round windows outside, the moon on the vane
const magic = (() => {
  const add = (m, o = 3) => {
    m.renderOrder = o;
    scene.add(m);
    return m;
  };
  const glow = (col, k = 0.5) =>
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity: k,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  // the rune circle: violet-magenta lines inked over a dark indigo outline, so it reads on the pale paving
  const runeTex = canvasTex(128, 128, (g) => {
    const draw = (col, lw, o) => {
      g.strokeStyle = col;
      g.fillStyle = col;
      g.lineWidth = lw;
      for (const r of [60, 52, 30]) {
        g.beginPath();
        g.arc(64, 64, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.beginPath();
      for (let k = 0; k <= 8; k += 1) {
        const a = (k * Math.PI * 2 * 3) / 8 - Math.PI / 2;
        const x = 64 + Math.cos(a) * 52,
          y = 64 + Math.sin(a) * 52;
        // biome-ignore lint/suspicious/noUnusedExpressions: pre-existing game code; clean up incrementally
        // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      for (let k = 0; k < 16; k += 1) {
        const a = (k / 16) * Math.PI * 2,
          x = 64 + Math.cos(a) * 56,
          y = 64 + Math.sin(a) * 56;
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.fillRect(-1 - o, -3 - o, 2 + 2 * o, 6 + 2 * o);
        if (k % 2) {
          g.fillRect(-3 - o, -1 - o, 6 + 2 * o, 2 + 2 * o);
        } else {
          g.fillRect(-3 - o, 1 - o, 4 + 2 * o, 2 + 2 * o);
        }
        g.restore();
      }
      g.beginPath();
      g.arc(64, 64, 8 + o, 0, Math.PI * 2);
      g.fill();
    };
    draw("#1c0848", 5.5, 1.5);
    draw("#d860ff", 2.5, 0);
  });
  const c = TW.osric,
    inside = TW.centre;
  const rune = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2),
      mat({
        map: runeTex,
        mode: "unlit",
        side: THREE.DoubleSide,
        alphaTest: 0.5,
        decal: 2,
      })
    )
  );
  rune.position.set(c.x, c.y + 0.06, c.z);
  const orbs = ["#7af0ff", "#ff70d8", "#ffd060"].map((col) => {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.07, 0),
        mat({ color: col, mode: "unlit", intensity: 1.4 })
      )
    );
    g.add(
      new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), glow(col, 0.45))
    );
    add(g);
    return g;
  });
  const bookCols = ["#8a2a2a", "#2a4a8a", "#2a6a3a"],
    books = bookCols.map((col) => {
      const g = new THREE.Group(),
        cover = mat({ color: col, amb: 0.6 }),
        page = mat({ color: "#f0e8d0", amb: 0.7 });
      for (const s of [-1, 1]) {
        const half = new THREE.Group();
        half.rotation.z = s * 0.35;
        g.add(half);
        half.add(
          at(
            new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.015, 0.24), cover),
            s * 0.085,
            0,
            0
          )
        );
        half.add(
          at(
            new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.22), page),
            s * 0.08,
            0.016,
            0
          )
        );
      }
      add(g, 0);
      return g;
    });
  // the orrery: a sun, three brass rings with their worlds, hung from the ceiling
  const orr = new THREE.Group();
  orr.position.copy(TW.orrery);
  orr.scale.setScalar(0.62);
  add(orr, 0);
  orr.add(
    at(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, (TW.Y1 - TW.orrery.y) / 0.62, 4),
        mat({ color: "#c8a040", amb: 0.6 })
      ),
      0,
      (TW.Y1 - TW.orrery.y) / 0.62 / 2,
      0
    )
  );
  orr.add(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.13, 0),
      mat({ color: "#ffd070", mode: "unlit", intensity: 1.3 })
    )
  );
  orr.add(
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), glow("#ffb040", 0.35))
  );
  const rings = (
    [
      [0.45, "#7ab0ff", 0.6],
      [0.7, "#ff8a5a", -0.4],
      [0.95, "#9aff9a", 0.25],
    ] as [number, string, number][]
  ).map(([r, col, sp], i) => {
    const g = new THREE.Group();
    g.rotation.x = 0.35 * (i - 1);
    g.rotation.z = 0.2 * i;
    orr.add(g);
    g.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.012, 3, 20).rotateX(Math.PI / 2),
        mat({ color: "#d0a848", amb: 0.6 })
      )
    );
    const pl = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.06 + i * 0.015, 0),
      mat({ color: col, amb: 0.8, intensity: 1.2 })
    );
    pl.position.x = r;
    g.add(pl);
    return { g, sp };
  });
  const cauldron = add(
    new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 10).rotateX(-Math.PI / 2),
      glow("#60ff80", 0.7)
    )
  );
  cauldron.position.copy(TW.cauldron);
  const ball = new THREE.Group();
  ball.position.copy(TW.ball);
  add(ball);
  ball.add(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.17, 1),
      mat({ color: "#c8e8ff", mode: "unlit", intensity: 1.0 })
    )
  );
  const ballGlow = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 0),
    glow("#6aa8ff", 0.4)
  );
  ball.add(ballGlow);
  const potCols = ["#ff4a8a", "#4affa0", "#7a8aff", "#ffb040", "#c060ff"];
  const bottles = TW.bottles.map((b, i) => {
    const col = potCols[i % potCols.length],
      g = new THREE.Group();
    g.position.set(...b);
    g.add(
      at(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6),
          mat({ color: col, mode: "unlit", intensity: 1.1 })
        ),
        0,
        0.08,
        0
      )
    );
    g.add(
      at(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.022, 0.07, 4),
          mat({ color: "#d8d0c0", amb: 0.6 })
        ),
        0,
        0.19,
        0
      )
    );
    g.add(
      at(
        new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), glow(col, 0.25)),
        0,
        0.08,
        0
      )
    );
    add(g);
    return g;
  });
  const candles = [0, 1, 2, 3, 4].map((_k) => {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5),
        mat({ color: "#f0e8d8", amb: 0.8 })
      )
    );
    g.add(
      at(
        new THREE.Mesh(
          new THREE.OctahedronGeometry(0.04, 0).scale(1, 1.8, 1),
          mat({ color: "#ffd080", mode: "unlit", intensity: 1.4 })
        ),
        0,
        0.14,
        0
      )
    );
    g.add(
      at(
        new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.11, 0),
          glow("#ffa040", 0.35)
        ),
        0,
        0.14,
        0
      )
    );
    add(g);
    return g;
  });
  const crystals = TW.crystals.flatMap(([x, y, z, m], i) =>
    [0, 1, 2].map((k) => {
      const col = i % 2 ? "#ff7ae0" : "#7af0ff",
        g = new THREE.Group();
      g.position.set(
        x + Math.cos(m + k * 2.1) * 0.22,
        y,
        z + Math.sin(m + k * 2.1) * 0.22
      );
      g.rotation.set((k - 1) * 0.35, m, (k - 1) * 0.25);
      const s = 0.6 + k * 0.25;
      g.add(
        at(
          new THREE.Mesh(
            new THREE.OctahedronGeometry(0.15 * s, 0).scale(1, 3, 1),
            mat({ color: col, mode: "unlit", intensity: 1.1 })
          ),
          0,
          0.3 * s,
          0
        )
      );
      const h = at(
        new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.35 * s, 0),
          glow(col, 0.22)
        ),
        0,
        0.3 * s,
        0
      );
      g.add(h);
      add(g);
      return { g, h, ph: i + k };
    })
  );
  for (const [i, w] of TW.windows.entries()) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 10),
      mat({
        color: ["#c080ff", "#70e0ff", "#ff80c0", "#ffd070"][i],
        mode: "unlit",
        intensity: 1.15,
        side: THREE.DoubleSide,
      })
    );
    m.position.copy(w.p);
    m.lookAt(w.p.clone().add(w.n));
    add(m, 0);
  }
  const moon = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.07, 3, 10, Math.PI * 1.2),
    mat({
      color: "#ffe080",
      mode: "unlit",
      intensity: 1.2,
      side: THREE.DoubleSide,
    })
  );
  moon.position.copy(TW.vane);
  add(moon, 0);
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    mat({ color: "#fff2b0", mode: "unlit", intensity: 1.4 })
  );
  star.position.copy(TW.doorStar);
  add(star, 0);
  const starGlow = add(
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), glow("#ffe090", 0.3))
  );
  starGlow.position.copy(TW.doorStar);
  let spellT = 3,
    flash = 0;
  return {
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
    update(dt, t, talking) {
      const near = player.pos.distanceTo(c) < 40;
      if (!near) {
        return;
      }
      rune.rotation.y += dt * 0.25;
      rune.material.uniforms.uColor.value
        .set(1, 1, 1)
        .multiplyScalar(0.88 + 0.12 * Math.sin(t * 2.1) + flash * 0.6);
      const sp = talking ? 0.6 : 1.3 + flash * 3;
      orbs.forEach((o, i) => {
        const a = t * sp + i * 2.094;
        o.position.set(
          c.x + Math.cos(a) * 0.95,
          c.y + 1.45 + Math.sin(t * 2 + i) * 0.25,
          c.z + Math.sin(a) * 0.95
        );
        if (Math.random() < 0.15) {
          fx(o.position.clone(), ["#7af0ff", "#ff70d8", "#ffd060"][i], 1, {
            speed: 0.2,
            up: 0.3,
            size: 0.05,
            life: 0.5,
            grav: -0.5,
          });
        }
      });
      books.forEach((b, i) => {
        const a = t * 0.35 + i * 2.094;
        b.position.set(
          c.x + Math.cos(a) * 1.7,
          c.y + 1.8 + Math.sin(t * 1.1 + i * 2) * 0.25,
          c.z + Math.sin(a) * 1.7
        );
        b.rotation.y = -a;
        b.children.forEach((h, k) => {
          h.rotation.z = (k ? 1 : -1) * (0.3 + 0.2 * Math.sin(t * 3 + i));
        });
      });
      orr.rotation.y += dt * 0.2;
      // biome-ignore lint/complexity/noForEach: pre-existing game code; clean up incrementally
      rings.forEach((r) => {
        r.g.rotation.y += dt * r.sp;
      });
      cauldron.material.uniforms.uColor.value
        .set(0.38, 1, 0.5)
        .multiplyScalar(0.55 + 0.2 * Math.sin(t * 5.3) * Math.sin(t * 2.1));
      if (Math.random() < 0.25) {
        fx(
          TW.cauldron
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 0.6,
                0.02,
                (Math.random() - 0.5) * 0.6
              )
            ),
          "#80ff90",
          1,
          { speed: 0.1, up: 0.8, size: 0.06, life: 0.6, grav: -1 }
        );
      }
      ballGlow.scale.setScalar(1 + 0.15 * Math.sin(t * 2.7));
      bottles.forEach((b, i) => {
        b.children[2].scale.setScalar(1 + 0.25 * Math.sin(t * 2 + i));
      });
      candles.forEach((g, k) => {
        const a = t * 0.18 + k * 1.2566;
        g.position.set(
          inside.x + Math.cos(a) * 2.5,
          TW.Y1 - 1.0 + Math.sin(t * 1.3 + k) * 0.12,
          inside.z + Math.sin(a) * 2.5
        );
      });
      for (const cr of crystals) {
        cr.h.scale.setScalar(1 + 0.2 * Math.sin(t * 1.7 + cr.ph));
      }
      starGlow.scale.setScalar(1 + 0.2 * Math.sin(t * 2.3));
      star.rotation.y += dt;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      star.visible = starGlow.visible = U.uFade.value[TW.room.ids.n] < 0.4; // gone with the door's wall when the camera looks in past it
      moon.rotation.y = Math.sin(t * 0.3) * 0.4;
      // the spell: every few seconds (unless he's talking to you): the staff flares, sparks spiral up, a chime
      flash = Math.max(0, flash - dt * 1.6);
      if (!talking) {
        spellT -= dt;
        if (spellT < 0) {
          spellT = 5 + Math.random() * 3;
          flash = 1;
          const top = c.clone().add(new THREE.Vector3(0, 2.2, 0));
          fx(top, "#b8a0ff", 16, {
            speed: 1.8,
            up: 3.2,
            size: 0.09,
            life: 1.0,
            grav: -1.5,
          });
          fx(top, "#7af0ff", 10, {
            speed: 1.2,
            up: 4,
            size: 0.07,
            life: 1.2,
            grav: -2,
          });
          if (player.pos.distanceTo(c) < 16) {
            sfx.spell();
          }
        }
      }
      wizard.flare.scale.setScalar(1 + flash * 2.2 + 0.1 * Math.sin(t * 6));
      // a slow stream of glowing motes rising off the crooked tip of the roof, seen from across the terrace
      if (Math.random() < 0.18) {
        fx(
          TW.vane
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 0.6,
                0.2,
                (Math.random() - 0.5) * 0.6
              )
            ),
          Math.random() < 0.5 ? "#c8a0ff" : "#90e8ff",
          1,
          { speed: 0.25, up: 0.9, size: 0.14, life: 2.6, grav: -0.25 }
        );
      }
    },
  };
})();

// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const phys: any = new Physics(W, scene, level.atlas, sfx);
for (const p of level.props) {
  if (p.kind === "crate") {
    phys.crate(p.x, p.y, p.z, p.s ?? 1, { mass: p.mass });
  } else if (p.kind === "barrel") {
    phys.barrel(p.x, p.y, p.z);
  } else if (p.kind === "pot") {
    phys.pot(p.x, p.y, p.z);
  } else if (p.kind === "ball") {
    phys.ball(p.x, p.y, p.z, p.r, {
      tile: p.tile,
      mass: p.mass,
      restitution: p.restitution,
    });
  } else if (p.kind === "loaf") {
    phys.loaf(p.x, p.y, p.z);
  } else if (p.kind === "stool") {
    phys.stool(p.x, p.y, p.z);
  } else if (p.kind === "chair") {
    phys.chair(p.x, p.y, p.z, p.rot);
  } else if (p.kind === "cup") {
    phys.cup(p.x, p.y, p.z);
  } else if (p.kind === "sack") {
    phys.sack(p.x, p.y, p.z);
  } else if (p.kind === "pumpkin") {
    phys.pumpkin(p.x, p.y, p.z, p.s ?? 1);
  } else if (p.kind === "urn") {
    phys.urn(p.x, p.y, p.z);
  }
}
for (const r of level.rooms) {
  for (const d of r.doors) {
    if (!d.noPhys) {
      phys.door(d);
    }
  }
}
for (const sg of level.signs) {
  phys.sign(sg.pivot, sg.tile);
}
// biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
if (level.bridge) {
  phys.bridge(level.bridge.a, level.bridge.b);
}
const boat = phys.boat(level.boatGeo, level.boat.pos, level.boat.moor);
phys.onSplash = (p) => splash(p, 6);
phys.onBreak = (p, kind) => {
  if (kind === "sack") {
    fx(new THREE.Vector3(p.x, p.y + 0.2, p.z), "#f4f0e4", 16, {
      speed: 1.6,
      up: 1.4,
      size: 0.22,
      life: 0.9,
      add: false,
      grav: 1,
    }); // a puff of flour
  } else if (kind === "pumpkin") {
    fx(new THREE.Vector3(p.x, p.y, p.z), "#f08a2a", 10, {
      speed: 2.4,
      up: 2.5,
      size: 0.12,
      life: 0.6,
      add: false,
      grav: 10,
    });
  } else {
    dust(p);
  }
  if (Math.random() < 0.2) {
    spawnEmber(p);
  }
};
// the gem in the boat rides with it
{
  const bp = boat.body.translation(),
    g = gems.reduce((a, q) =>
      q.base.distanceTo(new THREE.Vector3(bp.x, bp.y, bp.z)) <
      a.base.distanceTo(new THREE.Vector3(bp.x, bp.y, bp.z))
        ? q
        : a
    );
  g.follow = {
    body: boat.body,
    local: g.base.clone().sub(new THREE.Vector3(bp.x, bp.y, bp.z)),
  };
}
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const player: any = new Player(
  scene,
  W,
  phys,
  level.atlas,
  level.spawn,
  level.spawnYaw,
  sfx
);
const cam = new FollowCam(camera, W);

// ---------- villagers stroll a little ----------
// Between a few spots each, pausing a while (some turning to face their stall or the stair); they stop and turn
// to you when you come near. They're moving capsules, so you bump into them rather than walk through.
const WALKS = {
  "MIRA THE BAKER": [
    [-7.0, -7.2, 0, 6],
    [-9.8, -8.4],
    [-10.0, -3.6, 0.5, 3],
    [-9.8, -8.4],
    [-4.0, -9.2, 2.6, 2.5],
  ],
  "BRAM THE DIGGER": [
    [-29.0, -10.6, 1.97, 5],
    [-29.4, -8.0],
    [-32.6, -8.0, -1.4, 4],
    [-29.4, -8.0],
    [-28.2, -5.2, 0.6, 3],
  ],
  "THE LAST WARDEN": [
    [3.0, -55.6, 0, 5],
    [-3.0, -55.6, 0, 5],
  ],
};
for (const n of npcs) {
  const pts = WALKS[n.name];
  if (!pts) {
    continue;
  }
  const pos = n.p.root.position;
  n.walk = { pts, i: 1, wait: pts[0][3] ?? 2, face: pts[0][2] ?? null };
  n.body = phys.world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      pos.x,
      pos.y + 0.9,
      pos.z
    )
  );
  phys.world.createCollider(
    RAPIER.ColliderDesc.capsule(0.55, 0.32).setCollisionGroups(
      groups(G.STATIC, 0xff_ff)
    ),
    n.body
  );
}
const wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function walkNpc(n, dt, d) {
  const w = n.walk,
    pos = n.p.root.position;
  if (d < 4.2 || S.dialog?.npc === n || S.mode !== "play") {
    return 0; // stop for you
  }
  if (w.wait > 0) {
    w.wait -= dt;
    return 0;
  }
  const [tx, tz] = w.pts[w.i],
    dx = tx - pos.x,
    dz = tz - pos.z,
    L = Math.hypot(dx, dz);
  if (L < 0.12) {
    const pt = w.pts[w.i];
    w.face = pt[2] ?? null;
    w.wait = pt[3] ?? 1.2 + Math.random() * 2;
    w.i = (w.i + 1) % w.pts.length;
    return 0;
  }
  w.face = null;
  const sp = Math.min(n.name === "THE LAST WARDEN" ? 1.0 : 0.85, L * 3);
  pos.x += (dx / L) * sp * dt;
  pos.z += (dz / L) * sp * dt;
  pos.y = W.ground(pos.x, pos.z, pos.y + 0.4).y;
  n.p.root.rotation.y +=
    wrapAng(Math.atan2(dx, dz) - n.p.root.rotation.y) * (1 - Math.exp(-dt * 6));
  n.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + 0.9, z: pos.z });
  return sp;
}

// ---------- life in the mere: schools of little fish, big carp, and a shark further out (fish.js) ----------
const fish = new Fish(scene, {
  W,
  player,
  sfx,
  splash: (p, big) => splash(p, big ? 16 : 7),
  ripple,
});

// ---------- banners of cloth: in the square on the way up to the avenue, and a pair in the keep's courtyard ----------
// (in the keep's courtyard, a pair either side of the way in, so the view to the hall stays open)
const banners = [
  new Banner(scene, phys, {
    pos: new THREE.Vector3(0, W.H(0, -12), -12),
    yaw: 0,
    sfx,
  }),
  ...[-1, 1].map(
    (sd) =>
      new Banner(scene, phys, {
        pos: new THREE.Vector3(sd * 4.9, CY, -72.0),
        yaw: 0,
        sfx,
      })
  ),
];
// a gusty breeze off the mere (the cloth and nothing else feels it, so far)
const windAt = (t) => {
  const s =
    2.2 +
    1.7 * Math.sin(t * 0.61) * Math.sin(t * 0.23 + 1.3) +
    0.8 * Math.sin(t * 1.9 + Math.sin(t * 0.7) * 2);
  return new THREE.Vector3(0.55 * s, 0, -0.84 * s);
};

// ---------- the dead: grave thralls, gloom bats and barrow brutes across the land (none in the village) ----------
const enemies = new Enemies(scene, {
  W,
  phys,
  player,
  sfx,
  atlas: level.atlas,
});
// the valley's trees, each one fellable (trees.js); the sword finds them as it finds the dead
const trees = new Trees(scene, level, phys, sfx);
player.foes = () => [...enemies.targets(), ...trees.targets()];
// biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
player.foeHit = (f, dir, power, dmg, step) =>
  f.tree
    ? trees.hit(f, dir, power, dmg)
    : enemies.hurt(f, dir, power, dmg, step);
const FOES = [
  // the graveyard: three lie under the turf, and claw their way up when you come near
  ["thrall", -35.5, -11.6, { buried: true, feet: 5 }],
  ["thrall", -32.2, -8.5, { buried: true, helm: true, feet: 5 }],
  ["thrall", -35.0, -3.5, { buried: true, shield: true, feet: 5 }],
  // the bluff road, and a brute barring the way onto the great bridge
  ["thrall", -59.5, -40, { shield: true }],
  ["thrall", -61.5, -60, { helm: true }],
  ["bat", -56, -50, { alt: 4 }],
  ["brute", -56.5, -88, { yaw: 0 }],
  // down in the gorge
  ["thrall", -40, -48],
  ["thrall", -38.5, -74, { helm: true, shield: true }],
  ["bat", -40, -62, { alt: 5 }],
  // round the Grand Stair
  ["bat", 2, -36, { alt: 4 }],
  ["bat", -3, -47, { alt: 4 }],
  // the courtyard, and a brute before the great hall's doors
  ["thrall", -12, -76, { feet: CY + 0.3 }],
  ["thrall", 12.5, -78, { feet: CY + 0.3, shield: true }],
  ["thrall", -14, -94, { feet: CY + 0.3, helm: true }],
  ["brute", 0, -79, { feet: CY + 0.3, yaw: 0 }],
  ["bat", 8, -90, { alt: 6, feet: CY + 0.3 }],
  // the wooded ridge east of the hill
  ["thrall", 36, -42, { helm: true }],
];
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
for (const [kind, x, z, o = {}] of FOES as any[]) {
  enemies.spawn(
    kind,
    x,
    W.ground(x, z, o.feet ?? 99).y + (kind === "bat" ? (o.alt ?? 3) : 0),
    z,
    o
  );
}
// falling: you rise again where you began, in the square, with full life, and every skull you'd gathered goes back to
// where it lay (until the bells have rung: then there's nothing left to lose). The dead you put down stay down; the
// rest give up the chase and go home
function revive() {
  const p = level.spawn;
  player.respawn(
    new THREE.Vector3(p.x, W.ground(p.x, p.z, 99).y, p.z),
    level.spawnYaw
  );
  player.hp = player.maxHp;
  player.inv = 2.5;
  cam.snap(player);
  enemies.calm();
  S.dying = null;
  const lost = F.t < 0 ? returnSkulls() : 0;
  toast(lost ? `${lost} SKULL${lost > 1 ? "S" : ""} LOST` : "YOU RISE AGAIN"); // short: it sits top right, clear of the soul meter
  if (lost) {
    S.toastT = 4; // long enough to read
  }
}
function returnSkulls() {
  let n = 0;
  for (const g of gems) {
    // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
    if (g.got) {
      g.got = false;
      scene.add(g.mesh);
      scene.add(g.beam);
      scene.add(g.shadow);
      n += 1;
    }
  }
  gotCount = 0;
  S.gems = 0;
  return n;
}
// life embers: dropped by the dead and now and then by smashed pots and urns; each gives back three. Come near
// and one comes to you, the way a gem flies to a little dragon (you can take them at full health too)
const EMBER_GEO = (() => {
  const g = new THREE.OctahedronGeometry(0.26, 0)
    .scale(1, 1.35, 1)
    .toNonIndexed();
  g.computeVertexNormals();
  return g;
})();
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const embers = [];
function spawnEmber(p) {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      EMBER_GEO,
      mat({ color: "#ff3048", amb: 0.9, intensity: 1.35 })
    )
  );
  const h = new THREE.Mesh(
    EMBER_GEO,
    mat({
      color: "#ff6070",
      mode: "unlit",
      blend: "add",
      intensity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  h.scale.setScalar(1.9);
  h.renderOrder = 3;
  g.add(h);
  scene.add(g);
  embers.push({ g, base: new THREE.Vector3(p.x, p.y + 0.75, p.z), t: 0 });
}

// ---------- state ----------
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const S: any = {
  mode: Q.has("play") ? "play" : "title",
  t: 0,
  gems: 0,
  total: gems.length,
  flash: 0,
  allDone: 0,
  prompt: null,
  promptKey: "E",
  dialog: null,
  toast: null,
  toastT: 0,
  music: true,
  toggles: [],
  page: 0,
  playT: 0,
  gotFlash: 0,
  hitstop: 0,
  shake: 0,
  hp: 8,
  maxHp: 8,
  hurtFlash: 0,
  downFade: 0,
  dying: null,
  boss: null,
};
let fps30 = Q.get("fps") !== "60";
const toggleList = () => [
  ["1", "VERTEX SNAP", U.uSnap.value > 0.5],
  ["2", "AFFINE TEXTURES", U.uAffine.value > 0.5],
  ["3", "15-BIT + DITHER", frame.quant],
  ["4", "320 X 240", frame.low],
  ["5", "30 FPS", fps30],
  ["6", "CRT", frame.crt],
];
function toast(msg) {
  S.toast = msg;
  S.toastT = 2.2;
}

// ---------- the night's small motions: crows round the keep, smoke from the chimneys ----------
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const crows = [];
{
  const body = new THREE.BufferGeometry(),
    wing = new THREE.BufferGeometry();
  body.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0.22, -0.05, 0, -0.1, 0.05, 0, -0.1, 0, 0.05, 0, 0, 0, 0.22, 0,
        0.05, 0, -0.05, 0, -0.1, 0, 0, 0.22, 0, -0.1, -0.24, 0.08, 0, -0.1,
        -0.08, 0, -0.1,
      ],
      3
    )
  );
  wing.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0.08, 0.36, 0, 0.02, 0.3, 0, -0.1, 0, 0, 0.08, 0.3, 0, -0.1, 0, 0,
        -0.08,
      ],
      3
    )
  );
  for (const g of [body, wing]) {
    g.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(
        new Array(g.attributes.position.count * 3).fill(0),
        3
      )
    );
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(
        new Array(g.attributes.position.count * 2).fill(0),
        2
      )
    );
  }
  const cm = mat({ color: "#121016", mode: "unlit", side: THREE.DoubleSide });
  for (let i = 0; i < 7; i += 1) {
    const root = new THREE.Group(),
      L = new THREE.Mesh(wing, cm),
      Rw = new THREE.Mesh(wing, cm);
    Rw.scale.x = -1;
    root.add(new THREE.Mesh(body, cm), L, Rw);
    root.scale.setScalar(1.6 + Math.random() * 0.6);
    scene.add(root);
    crows.push({
      root,
      L,
      R: Rw,
      r: 7 + Math.random() * 9,
      h: -10 + Math.random() * 16,
      sp: (0.25 + Math.random() * 0.2) * (i % 2 ? 1 : -1),
      ph: Math.random() * 6.3,
      flap: 7 + Math.random() * 3,
    });
  }
}
// chimney smoke, PS1 style: billboards of a chunky 4-shade puff, four frames (dense, billowing, thinning,
// breaking up), growing in steps, drawn solid with dithered holes as they thin
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const smoke = [];
const SMOKE_GEO = [0, 1, 2, 3].map((f) => {
  const B = new Builder();
  B.patch([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], {
    tile: "smoke",
    nu: 1,
    nv: 1,
    uRep: 0.5,
    vRep: 0.5,
    uOff: (f % 2) * 0.5,
    vOff: 0.5 - Math.floor(f / 2) * 0.5,
    want: [0, 0, 1],
  });
  return B.geometry();
});
const SMOKE_MAT = mat({
  map: level.atlas,
  tiled: true,
  mode: "unlit",
  color: "#9a92ac",
  fog: true,
  side: THREE.DoubleSide,
}); // solid cut-out puffs, dithered as they thin, like the era's sprites
let smokeT = 0;
function updateNight(dt, t) {
  const c = level.keepTop;
  for (const k of crows) {
    if (k.flee) {
      k.root.position.addScaledVector(k.flee, dt);
      k.flee.y += dt * 0.5;
      k.L.rotation.z = Math.sin(t * 14 + k.ph);
      k.R.rotation.z = -k.L.rotation.z;
      if (k.root.position.y > 140) {
        k.root.visible = false;
      }
      continue;
    }
    const a = k.ph + t * k.sp;
    k.root.position.set(
      c.x + Math.cos(a) * k.r,
      c.y + k.h + Math.sin(t * 0.7 + k.ph) * 1.2,
      c.z + Math.sin(a) * k.r
    );
    k.root.rotation.set(
      0,
      -a + (k.sp > 0 ? 0 : Math.PI),
      Math.sin(t * 0.9 + k.ph) * 0.3 * Math.sign(k.sp)
    );
    const f = Math.sin(t * k.flap + k.ph),
      glide = Math.sin(t * 0.5 + k.ph) > 0.4 ? 0.15 : 1;
    k.L.rotation.z = f * 0.8 * glide;
    k.R.rotation.z = -f * 0.8 * glide;
  }
  smokeT -= dt;
  if (smokeT < 0) {
    smokeT = 0.35;
    for (const ch of level.chimneys) {
      const m = new THREE.Mesh(SMOKE_GEO[0], SMOKE_MAT);
      m.position.set(ch[0], ch[1], ch[2]);
      m.renderOrder = 2;
      scene.add(m);
      smoke.push({
        m,
        age: 0,
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        roll: (((Math.random() * 4) | 0) * Math.PI) / 2,
        v: new THREE.Vector3(
          0.3 + Math.random() * 0.15,
          0.6 + Math.random() * 0.2,
          (Math.random() - 0.5) * 0.12
        ),
      });
    }
  }
  for (let i = smoke.length - 1; i >= 0; i -= 1) {
    const s = smoke[i];
    s.age += dt;
    s.m.position.addScaledVector(s.v, dt);
    s.v.x += dt * 0.05;
    s.m.geometry = SMOKE_GEO[Math.min(3, Math.floor(s.age / 1.0))];
    s.m.quaternion.copy(camera.quaternion);
    s.m.rotateZ(s.roll);
    s.m.scale.setScalar(0.7 + Math.floor(s.age / 0.5) * 0.24); // grows in steps, not smoothly
    if (s.age > 4) {
      scene.remove(s.m);
      smoke.splice(i, 1);
    }
  }
  // wisps: little lights drifting over the graveyard, the gorge and the shore
  for (const w of wisps) {
    const k = Math.max(0, Math.sin(t * 1.7 + w.ph)) * (1 - dawnK * 0.8);
    w.m.position.set(
      w.base.x + Math.sin(t * 0.45 + w.ph) * 1.3,
      w.base.y + Math.sin(t * 0.9 + w.ph * 2) * 0.35,
      w.base.z + Math.cos(t * 0.38 + w.ph) * 1.3
    );
    w.m.scale.setScalar(0.05 + 0.06 * k);
    w.m.rotation.y += dt * 3;
  }
  // the bell: a slow creak while it hangs silent, a full swing when it rings
  bell.rotation.x = Math.sin(t * 0.7) * 0.025 + bellAmp * Math.sin(t * 2.6);
  bellAmp = Math.max(0, bellAmp - dt * 0.035);
}

// ---------- the bell, the keep's great doors, the ghost on the throne, the beam, the wisps ----------
const bell = new THREE.Group();
bell.position.copy(level.bell);
scene.add(bell);
let bellAmp = 0;
{
  const B = new Builder();
  B.box(-0.1, -0.12, -0.1, 0.1, 0.0, 0.1, { tile: "iron" });
  for (const [y0, y1, r0, r1] of [
    [-0.32, -0.1, 0.16, 0.14],
    [-0.58, -0.32, 0.36, 0.24],
    [-1.25, -0.58, 0.5, 0.36],
    [-1.6, -1.25, 0.82, 0.5],
    [-1.72, -1.6, 0.88, 0.82],
  ]) {
    B.prism(0, 0, y0, y1, r0, r1, 12, {
      tile: "bronze",
      top: false,
      uRep: 3,
      vRep: 0.4,
    });
  }
  B.prism(0, 0, -1.7, -1.69, 0.82, 0.82, 12, {
    tile: "iron",
    top: false,
    bottom: true,
  });
  B.prism(0, 0, -1.65, -1.3, 0.1, 0.07, 6, { tile: "iron", bottom: true });
  bell.add(
    new THREE.Mesh(
      B.geometry(),
      mat({ map: level.atlas, tiled: true, amb: 0.55, side: THREE.DoubleSide })
    )
  );
}
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const leaves = [];
{
  const B = new Builder();
  B.box(0, 0, -0.12, HALL.door, 6.0, 0.12, {
    tiles: { s: "gateLeaf", n: "gateLeaf", side: "wood" },
    uv: "cell",
    cell: 9,
    skip: ["bottom", "top"],
  });
  const g = B.geometry(),
    m = mat({
      map: level.atlas,
      tiled: true,
      amb: 0.55,
      side: THREE.DoubleSide,
    });
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * HALL.door, CY, HALL.z1 - 0.45);
    const leaf = new THREE.Mesh(g, m);
    if (s > 0) {
      leaf.scale.x = -1;
    }
    pivot.add(leaf);
    scene.add(pivot);
    leaves.push({ pivot, s });
  }
}
let doorCol = phys.staticCol(
  RAPIER.ColliderDesc.cuboid(HALL.door, 3.1, 0.35).setTranslation(
    0,
    CY + 3.1,
    HALL.z1 - 0.5
  )
);
const beam = new THREE.Mesh(
  new THREE.CylinderGeometry(2.4, 1.3, 160, 8, 1, true),
  mat({
    color: "#ffe8a8",
    mode: "unlit",
    blend: "add",
    fog: false,
    side: THREE.DoubleSide,
    depthWrite: false,
    intensity: 0.7,
  })
);
beam.visible = false;
beam.renderOrder = 5;
scene.add(beam);
// biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
let ghost;
{
  const g = level.npcSpots.ghost;
  const p = makePerson(scene, 13, {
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
    sunK: { value: 1 },
  });
  seat(p, { legs: -1.45, knees: 1.45, arms: [-0.5, -0.9] });
  p.root.position.set(g.pos.x, CY + 1.25 - 0.94 * p.scale, g.pos.z);
  p.root.rotation.y = g.yaw;
  p.root.traverse((o) => {
    if (o.isMesh) {
      const map = o.material.uniforms?.map?.value;
      o.material = mat({
        map,
        mode: "unlit",
        blend: "add",
        color: "#8ac8ff",
        intensity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      o.renderOrder = 4;
    }
  });
  p.root.visible = false;
  ghost = {
    p,
    name: "LORD CORVANE",
    home: g.yaw,
    face: false,
    hidden: true,
    lines: [
      "You rang them. After all this time... you rang the bells.",
      "I am Corvane, last lord of Blackspire. When the dark came I barred my doors and rang the bells until they cracked, and the dusk swallowed us all.",
      "Each skull you gathered was one of my people, lost in the long night. Now their spirits rest, and the sun remembers Hollowmere.",
      "The keep is open, Sir Aldric, and the valley is yours to guard. Thank you.",
    ],
  };
  npcs.push(ghost);
}
// ---------- the dawn crystal: once the bells have rung, a crystal of morning light hangs over the fountain with the
// fifteen freed souls circling it, and flowers open round the basin's rim and on its water. It all grows in the first
// time you come back to the square. ----------
const bloom = (() => {
  const FX = 0,
    FZ = -4,
    Y = 4.9,
    C = (h) => new THREE.Color(h);
  const root = new THREE.Group();
  root.position.set(FX, 0, FZ);
  root.visible = false;
  scene.add(root);
  const mesh = (p, c, m) => {
    // flat triangles, vertex-coloured
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)
    );
    g.computeVertexNormals();
    return new THREE.Mesh(g, m);
  };
  const glow = (col, k) =>
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity: k,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  // the crystal: an eight-sided bipyramid, its facets pre-lit light and dark in turn so it reads as cut stone
  const spin = new THREE.Group();
  spin.position.y = Y;
  root.add(spin);
  {
    const n = 8,
      top = 1.0,
      bot = -0.9,
      r = 0.44,
      ry = 0.12,
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      p = [],
      c = [];
    const up = [C("#fffaf0"), C("#ffe08a")],
      dn = [C("#ffb060"), C("#ff7a9a")];
    for (let i = 0; i < n; i += 1) {
      const a0 = (i / n) * Math.PI * 2,
        a1 = ((i + 1) / n) * Math.PI * 2;
      const A = [Math.cos(a0) * r, ry, Math.sin(a0) * r],
        B = [Math.cos(a1) * r, ry, Math.sin(a1) * r];
      for (const [tri, col] of [
        [[[0, top, 0], B, A], up[i % 2]],
        [[[0, bot, 0], A, B], dn[i % 2]],
      ]) {
        for (const v of tri) {
          p.push(...v);
          c.push(col.r, col.g, col.b);
        }
      }
    }
    spin.add(
      mesh(
        p,
        c,
        mat({ mode: "prelit", intensity: 1.2, side: THREE.DoubleSide })
      )
    );
  }
  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 0),
    glow("#ffd890", 0.1)
  );
  halo.position.y = Y;
  halo.renderOrder = 3;
  root.add(halo);
  const aura = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.25, 1),
    glow("#ff9a60", 0.03)
  );
  aura.position.y = Y;
  aura.renderOrder = 3;
  root.add(aura);
  // a pool of warm light on the water of both bowls
  for (const [y, r, k] of [
    [2.52, 0.86, 0.16],
    [1.38, 2.0, 0.08],
  ]) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 16).rotateX(-Math.PI / 2),
      glow("#ffcf80", k)
    );
    m.position.y = y;
    m.renderOrder = 3;
    root.add(m);
  }
  // the souls: one mote for each skull, in its colour (solid, so it holds its colour against the bright dawn sky), on tilted orbits
  const souls = level.gemSpots.map((_, i) => {
    const m = new THREE.Mesh(
      GEM_GEO,
      mat({
        color: GEM_COLS[i % GEM_COLS.length],
        mode: "unlit",
        intensity: 1.05,
      })
    );
    m.renderOrder = 4;
    root.add(m);
    return {
      m,
      r: 1.15 + (i % 3) * 0.2,
      sp: 0.55 + (i % 4) * 0.07,
      ph: (i / level.gemSpots.length) * Math.PI * 2,
      tilt: ((i % 5) - 2) * 0.16,
    };
  });
  // the flowers: five or six petals round a gold eye, two leaves under them; each cluster is its own mesh so it can open
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const flowers = [];
  const HUES = [
    "#ff5a8a",
    "#ffd04a",
    "#b47aff",
    "#fff2e2",
    "#ff8a3a",
    "#7ac8ff",
  ];
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  function cluster(x, y, z, heads, leafCol, pad) {
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const p = [],
      c = [],
      push = (tri, col) => {
        for (const v of tri) {
          p.push(v[0], v[1], v[2]);
          c.push(col.r, col.g, col.b);
        }
      };
    if (pad) {
      // a lily pad: a flat fan with a notch cut out of it
      const n = 9,
        R = pad,
        cx = 0,
        cz = 0,
        k0 = Math.random() * 6.3;
      for (let i = 0; i < n; i += 1) {
        const a0 = k0 + (i / (n + 1)) * Math.PI * 2,
          a1 = k0 + ((i + 1) / (n + 1)) * Math.PI * 2;
        push(
          [
            [cx, 0, cz],
            [cx + Math.cos(a1) * R, 0, cz + Math.sin(a1) * R],
            [cx + Math.cos(a0) * R, 0, cz + Math.sin(a0) * R],
          ],
          i % 2 ? C("#3a9a48") : C("#4ab858")
        );
      }
    }
    for (const h of heads) {
      const n = h.n ?? 5,
        L = h.s,
        col = C(h.col),
        inner = col.clone().lerp(C("#ffffff"), 0.35),
        lift = h.lift ?? 0.45,
        yy = h.y ?? 0.06;
      if (leafCol) {
        for (let k = 0; k < 2; k += 1) {
          // leaves
          const a = h.a + k * Math.PI + 0.5,
            l = L * 1.5;
          push(
            [
              [h.x, 0.01, h.z],
              [
                h.x + Math.cos(a + 0.35) * l * 0.5,
                0.04,
                h.z + Math.sin(a + 0.35) * l * 0.5,
              ],
              [h.x + Math.cos(a) * l, 0.02, h.z + Math.sin(a) * l],
            ],
            C(leafCol[k % 2])
          );
          push(
            [
              [h.x, 0.01, h.z],
              [h.x + Math.cos(a) * l, 0.02, h.z + Math.sin(a) * l],
              [
                h.x + Math.cos(a - 0.35) * l * 0.5,
                0.04,
                h.z + Math.sin(a - 0.35) * l * 0.5,
              ],
            ],
            C(leafCol[(k + 1) % 2])
          );
        }
      }
      for (let i = 0; i < n; i += 1) {
        // petals: a diamond from the eye out, tipped up
        const a = h.a + (i / n) * Math.PI * 2,
          w = (Math.PI / n) * 0.9,
          o = [h.x, yy, h.z];
        const side = (da, f) => [
          h.x + Math.cos(a + da) * L * f,
          yy + L * f * lift * 0.6,
          h.z + Math.sin(a + da) * L * f,
        ];
        const tip = [
            h.x + Math.cos(a) * L,
            yy + L * lift,
            h.z + Math.sin(a) * L,
          ],
          s0 = side(-w, 0.55),
          s1 = side(w, 0.55);
        push([o, s1, s0], inner);
        push([s0, s1, tip], col);
      }
      const e = L * 0.28; // the eye
      push(
        [
          [h.x - e, yy + 0.01, h.z],
          [h.x, yy + e * 1.2, h.z],
          [h.x + e, yy + 0.01, h.z],
        ],
        C("#ffe060")
      );
      push(
        [
          [h.x, yy + 0.01, h.z - e],
          [h.x, yy + e * 1.2, h.z],
          [h.x, yy + 0.01, h.z + e],
        ],
        C("#f0b030")
      );
    }
    const m = mesh(
      p,
      c,
      mat({ mode: "prelit", intensity: 1.05, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.scale.setScalar(0.001);
    root.add(m);
    flowers.push({ m, d: flowers.length * 0.07 });
  }
  // round the rim, in little clumps of two or three
  for (let k = 0; k < 10; k += 1) {
    const a = (k / 10) * Math.PI * 2 + 0.2,
      r = 2.27,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      heads = [];
    const m = 2 + (k % 2);
    for (let j = 0; j < m; j += 1) {
      const da = (j - (m - 1) / 2) * 0.09,
        rr = r + (j % 2 ? 0.08 : -0.06);
      heads.push({
        x: Math.cos(a + da) * rr - x,
        z: Math.sin(a + da) * rr - z,
        a: k + j * 1.7,
        s: 0.13 + ((k + j) % 3) * 0.025,
        col: HUES[(k * 2 + j) % HUES.length],
      });
    }
    cluster(x, 1.62, z, heads, ["#4aa848", "#2e7a36"], undefined);
  }
  // water lilies on the basin, and a few small blossoms afloat in the top bowl
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 + 0.6,
      r = 1.25 + (k % 2) * 0.4;
    cluster(
      Math.cos(a) * r,
      1.37,
      Math.sin(a) * r,
      [
        {
          x: 0.05,
          z: 0.04,
          a: k,
          s: 0.16,
          n: 6,
          lift: 0.9,
          y: 0.03,
          col: ["#fff2f6", "#ff9ac0", "#ffe8a0"][k % 3],
        },
      ],
      null,
      0.3
    );
  }
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    cluster(
      Math.cos(a) * 0.6,
      2.51,
      Math.sin(a) * 0.6,
      [
        {
          x: 0,
          z: 0,
          a: k,
          s: 0.1,
          n: 5,
          lift: 0.7,
          y: 0.02,
          col: HUES[(k * 2 + 1) % HUES.length],
        },
      ],
      null,
      undefined
    );
  }
  const S0 = { t: -1 };
  return {
    update(dt, t) {
      if (S0.t < 0) {
        // waiting: the bells must have rung, and you must be back in the square
        if (
          !(F.t > 1e8) ||
          S.mode !== "play" ||
          Math.hypot(player.pos.x - FX, player.pos.z - FZ) > 30
        ) {
          return;
        }
        S0.t = 0;
        root.visible = true;
        sfx.spell();
        fx(new THREE.Vector3(FX, Y, FZ), "#ffe8a8", 18, {
          speed: 2.2,
          up: 2,
          size: 0.12,
          life: 1.1,
          grav: -1,
        });
      }
      S0.t += dt;
      const u = S0.t;
      const g = ease(u / 1.6),
        bob = Math.sin(t * 1.3) * 0.12;
      spin.scale.setScalar(Math.max(0.001, g));
      spin.position.y = Y + bob;
      spin.rotation.y = t * 0.6;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      halo.position.y = aura.position.y = Y + bob;
      halo.scale.setScalar(Math.max(0.001, g * (1 + 0.12 * Math.sin(t * 2.4))));
      aura.scale.setScalar(Math.max(0.001, g * (1 + 0.06 * Math.sin(t * 1.1))));
      for (const s of souls) {
        const a = s.ph + t * s.sp,
          r = s.r * (0.3 + 0.7 * g),
          k = ease((u - 0.4) / 1.6);
        s.m.position.set(
          Math.cos(a) * r,
          Y + bob + Math.sin(a) * r * s.tilt + Math.sin(t * 1.7 + s.ph) * 0.1,
          Math.sin(a) * r
        );
        s.m.scale.setScalar(Math.max(0.001, 0.3 * k));
        s.m.rotation.y = t * 2 + s.ph;
      }
      for (const f of flowers) {
        const k = ease((u - 0.8 - f.d) / 0.7);
        f.m.scale.setScalar(
          Math.max(0.001, k * (1 + 0.25 * Math.sin(Math.min(1, k) * Math.PI)))
        );
      }
    },
    get open() {
      return S0.t >= 0;
    },
  };
})();
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const wisps = [];
{
  const cols = ["#8affd8", "#fff08a", "#c8a0ff", "#8ad8ff"].map((c) =>
    mat({
      color: c,
      mode: "unlit",
      blend: "add",
      intensity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const r = (a) => (Math.random() - 0.5) * a;
  for (const [cx, cz, rad, n] of [
    [-35, -7, 4.5, 12],
    [-40, -45, 7, 14],
    [0, 13.5, 14, 12],
    [-56, -40, 5, 6],
  ]) {
    for (let i = 0; i < n; i += 1) {
      const x = cx + r(rad * 2),
        z = cz + r(rad * 2),
        m = new THREE.Mesh(GEM_GEO, cols[i % cols.length]);
      m.renderOrder = 3;
      scene.add(m);
      wisps.push({
        m,
        base: new THREE.Vector3(
          x,
          Math.max(W.H(x, z), WATER_Y) + 0.8 + Math.random() * 1.6,
          z
        ),
        ph: Math.random() * 6.3,
      });
    }
  }
}

// ---------- the sword: its trail, what a hit looks and sounds like, villagers' opinions of it ----------
// the trail: the last few positions of the blade, base and tip, drawn as a ribbon added on that fades behind it
const TRAIL_N = 14,
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  trailPts = [];
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute(
  "position",
  new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 3), 3)
);
trailGeo.setAttribute(
  "color",
  new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 3), 3)
);
trailGeo.setAttribute(
  "normal",
  new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 3), 3)
);
trailGeo.setAttribute(
  "uv",
  new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 2), 2)
);
const trail = new THREE.Mesh(
  trailGeo,
  mat({
    color: "#ffffff",
    mode: "prelit",
    blend: "add",
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: true,
  })
);
trail.frustumCulled = false;
trail.renderOrder = 4;
scene.add(trail);
const SWB = new THREE.Vector3(...SWORD.base),
  SWT = new THREE.Vector3(...SWORD.tip);
function updateTrail() {
  const sw = player.hero.sword;
  if (player.hero.anim.trail && sw.visible) {
    sw.updateMatrixWorld(true);
    trailPts.unshift([
      sw.localToWorld(SWB.clone()),
      sw.localToWorld(SWT.clone()),
    ]);
    if (trailPts.length > TRAIL_N) {
      trailPts.pop();
    }
  } else if (trailPts.length) {
    trailPts.pop();
  }
  const P = trailGeo.attributes.position.array,
    Cc = trailGeo.attributes.color.array;
  P.fill(0);
  Cc.fill(0);
  for (let i = 0; i < trailPts.length - 1; i += 1) {
    const [a0, a1] = trailPts[i],
      [b0, b1] = trailPts[i + 1],
      ka = 1 - i / TRAIL_N,
      kb = 1 - (i + 1) / TRAIL_N;
    const v = [a0, a1, b1, a0, b1, b0],
      k = [ka * 0.25, ka, kb, ka * 0.25, kb, kb * 0.25];
    for (let j = 0; j < 6; j += 1) {
      P.set([v[j].x, v[j].y, v[j].z], (i * 6 + j) * 3);
      Cc.set([0.5 * k[j], 0.72 * k[j], 0.85 * k[j]], (i * 6 + j) * 3);
    }
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;
}
const HIT_COL = {
  tree: "#c89a60",
  thrall: "#f6eed8",
  bat: "#b070d0",
  brute: "#a8b898",
  pot: "#e0905a",
  urn: "#7a96ff",
  pumpkin: "#ff9a3a",
  crate: "#d8b080",
  barrel: "#c8905a",
  stool: "#c8905a",
  sack: "#f4f0e4",
  door: "#c8905a",
  sign: "#c8905a",
};
function swordHit(e) {
  const col = HIT_COL[e.kind] ?? "#fff4c0";
  fx(e.hit, "#fff8d8", 6, {
    speed: 3.0,
    up: 1.6,
    size: 0.09,
    life: 0.25,
    grav: 6,
  });
  fx(e.hit, col, e.broke ? 10 : 5, {
    speed: e.broke ? 3.2 : 2.0,
    up: 2.0,
    size: 0.13,
    life: 0.45,
    add: false,
    grav: 10,
  });
  // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
  S.hitstop = e.foe ? (e.broke ? 0.11 : 0.075) : e.broke ? 0.07 : 0.05;
  // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
  S.shake = Math.max(S.shake, e.power > 1.5 ? 0.18 : e.foe ? 0.12 : 0.08);
  sfx.slashHit(e.kind, e.broke);
}
const OUCH = {
  "MIRA THE BAKER": "Mind that blade, sir knight! I've only the one apron.",
  "OLD TAM": "Steady on! You'll scare the fish. Not that there are any.",
  "BRAM THE DIGGER": "Oi! I dig the graves. I don't fill them!",
  "THE LAST WARDEN": "Ha! A good arm. Save it for the dark.",
  "LORD CORVANE": "Your blade passes through me. Habit, I suppose.",
};
const OUCH_DAWN = {
  // after the bells ring
  "MIRA THE BAKER": "Mind that blade, sir knight! Today of all days!",
  "OLD TAM": "Steady on! The fish are back. Don't scare them off.",
  "BRAM THE DIGGER": "Oi! No more graves, remember? We're done with all that.",
  "THE LAST WARDEN": "Ha! Still a good arm. Rest it now, the dark is gone.",
};
function swingAtVillagers() {
  const a = player.atk;
  if (!a || a.warned) {
    return;
  }
  const A = ATTACKS[a.step],
    f = a.t / A.dur;
  if (f < A.win[0] || f > A.win[1]) {
    return;
  }
  for (const n of npcs) {
    if (n.hidden) {
      continue;
    }
    const p = n.p.root.position,
      dx = p.x - player.pos.x,
      dz = p.z - player.pos.z,
      d = Math.hypot(dx, dz);
    if (d > A.reach + 0.3 || Math.abs(p.y - player.pos.y) > 2) {
      continue;
    }
    a.warned = true;
    S.bark = {
      name: n.name,
      text: (F.t >= 0 && OUCH_DAWN[n.name]) || OUCH[n.name],
      t: 3.0,
    };
    n.p.root.rotation.y = Math.atan2(-dx, -dz);
    n.flinch = 0.4;
    sfx.blip();
    break;
  }
}

// ---------- the finale: every shard found ----------
// The spirits of the skulls rise from the knight in a spiral and fly up to the keep's spire; the camera cuts to the keep as the
// cracked bell swings and rings, a beam of light climbs from the spire, the crows scatter; a flash, and the sky
// turns to dawn; then the camera cuts into the courtyard as the great doors of the keep swing open; then back
// to the knight. Afterwards it stays dawn, the beam stands over the keep, and Lord Corvane's ghost waits on his
// throne in the great hall.
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const F: any = { t: -1, sparks: [], cutA: null };
let dawnK = 0,
  dawnT = -1;
const sparkMats = GEM_COLS.map((c) =>
  mat({
    color: c,
    mode: "unlit",
    blend: "add",
    intensity: 1.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
);
function startFinale() {
  if (F.t >= 0) {
    return;
  }
  F.t = 0;
  S.mode = "finale";
  S.dialog = null;
  S.prompt = null;
  S.flash = 1.0;
  sfx.fanfare();
  player.hero.anim.cheer();
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }
  const p0 = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
  for (let i = 0; i < gems.length; i += 1) {
    const m = new THREE.Mesh(GEM_GEO, sparkMats[i % sparkMats.length]);
    m.scale.setScalar(0.22);
    m.renderOrder = 4;
    scene.add(m);
    F.sparks.push({ m, i, p0 });
  }
}
const ease = (x) => {
  // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
const lerpC = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
function applyDawn(k) {
  FOG[0] = `#${lerpC(FOG_COLOR, DAWN_FOG, k).getHexString()}`;
  FOG[2] = 170 + 40 * k;
  if (!under) {
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    setFog(...(FOG as [any, any, any, any]));
  }
  setLight(
    0,
    SUN.clone().lerp(DAWN_SUN, k).normalize(),
    lerpC(LIGHT.sun, DAWN.sun, k),
    LIGHT.sunK + (DAWN.sunK - LIGHT.sunK) * k
  );
  setLight(
    1,
    LIGHT.fillDir,
    lerpC(LIGHT.fill, DAWN.fill, k),
    LIGHT.fillK + 0.08 + (DAWN.fillK - LIGHT.fillK) * k
  );
  setAmbient(
    lerpC(LIGHT.sky, DAWN.sky, k),
    (LIGHT.skyK + (DAWN.skyK - LIGHT.skyK) * k) * 0.9
  );
  for (const name of ["level", "foliage", "decals"]) {
    level.meshes[name].material.uniforms.uColor.value.set(
      1 + 0.12 * k,
      1 + 0.05 * k,
      1 - 0.06 * k
    );
  }
  level.meshes.water.material.uniforms.uColor.value.set(
    1 + 0.18 * k,
    1 + 0.14 * k,
    1 + 0.06 * k
  );
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function runFinale(dt) {
  F.t += dt;
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const t = F.t;
  // the shards: a spiral round the knight, then up to the spire
  for (let i = F.sparks.length - 1; i >= 0; i -= 1) {
    const s = F.sparks[i],
      u = t - s.i * 0.06;
    if (u < 1.7) {
      const a = u * 5 + s.i * 0.42,
        r = 1.1 + u * 0.4;
      s.m.position.set(
        s.p0.x + Math.cos(a) * r,
        s.p0.y + u * 1.8,
        s.p0.z + Math.sin(a) * r
      );
    } else {
      if (!s.from) {
        s.from = s.m.position.clone();
      }
      const k = ease((u - 1.7) / 1.3);
      s.m.position.lerpVectors(s.from, level.beamAt, k);
      s.m.position.y += Math.sin(k * Math.PI) * 12;
    }
    s.m.rotation.y += dt * 8;
    if (u > 3.0) {
      scene.remove(s.m);
      F.sparks.splice(i, 1);
      if (!F.sparks.length) {
        burst(level.beamAt, "#fff0b0");
      }
    }
  }
  // the camera: hold on the knight, cut to the keep from the terrace, cut into the courtyard, cut back
  const shot = (a, b, look, k) => {
    camera.position.lerpVectors(a, b, ease(k));
    camera.lookAt(look);
    camera.fov = 56;
    camera.updateProjectionMatrix();
  };
  if (t < 2.0) {
    cam.update(dt, player, NONE);
  } else if (t < 6.5) {
    shot(
      new THREE.Vector3(22, CY + 8, -18),
      new THREE.Vector3(12, CY + 12, -28),
      new THREE.Vector3(0, CY + 30, -94),
      (t - 2) / 4.5
    );
  } else if (t < 9.6) {
    shot(
      new THREE.Vector3(3.5, CY + 3.0, -72),
      new THREE.Vector3(0.6, CY + 3.3, -76.5),
      new THREE.Vector3(0, CY + 3.2, -85),
      (t - 6.5) / 3.1
    );
  }
  // the bell rings
  if (t > 2.2 && !F.rang) {
    F.rang = true;
    bellAmp = 0.6;
  }
  // the beam climbs from the spire
  if (t > 2.6) {
    const k = ease((t - 2.6) / 1.6);
    beam.visible = true;
    beam.scale.set(1, Math.max(0.01, k), 1);
    beam.position.set(level.beamAt.x, level.beamAt.y + 80 * k, level.beamAt.z);
    beam.material.setColor(
      "#ffe8a8",
      0.35 + 0.45 * (1 - k) + 0.1 * Math.sin(t * 6)
    );
  }
  if (t > 2.2 && !F.scatter) {
    F.scatter = true;
    for (const c of crows) {
      c.flee = new THREE.Vector3(
        Math.cos(c.ph) * 6,
        3 + Math.random() * 3,
        Math.sin(c.ph) * 6
      );
    }
  }
  // dawn
  if (t > 4.0 && dawnT < 0) {
    dawnT = 0;
    S.flash = 0.9;
    level.sky.material.uniforms.map.value = level.dawnSky;
    sfx.dawn = true;
    enemies.dawn();
  }
  // the great doors
  if (t > 6.8) {
    if (doorCol) {
      phys.world.removeCollider(doorCol, true);
      doorCol = null;
    }
    const k = ease((t - 6.8) / 2.0);
    for (const l of leaves) {
      l.pivot.rotation.y = -l.s * 1.75 * k;
    }
  }
  S.caption =
    t > 2.2 && t < 6.4
      ? "THE BELLS OF BLACKSPIRE RING AGAIN"
      : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        t > 6.6 && t < 9.5
        ? "THE GREAT DOORS OPEN"
        : null;
  if (t >= 9.6) {
    S.mode = "play";
    S.caption = null;
    cam.snap(player);
    S.allDone = 7;
    ghost.hidden = false;
    ghost.p.root.visible = true;
    S.area = { text: "THE GREAT HALL IS OPEN", t: 2.8 };
    F.t = 1e9;
  }
}

if (Q.has("at")) {
  const [x, z] = Q.get("at").split(",").map(Number);
  player.respawn(new THREE.Vector3(x, W.ground(x, z, 99).y, z), undefined);
}
if (Q.has("yaw")) {
  player.facing = (Number(Q.get("yaw")) * Math.PI) / 180;
}
cam.snap(player);

// ---------- input ----------
const keys = new Set();
let jumpPress = false,
  usePress = false,
  dashPress = false,
  attackPress = false,
  mdx = 0,
  mdy = 0,
  dragging = false;
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const padPrev = [];
function startGame() {
  if (S.mode !== "title") {
    return;
  }
  sfx.start();
  sfx.select();
  S.mode = "play";
  cam.snap(player);
}
function togglePause() {
  if (S.mode === "play") {
    S.mode = "paused";
    S.page = 0;
    S.dialog = null;
    sfx.select();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  } else if (S.mode === "paused") {
    S.mode = "play";
    sfx.blip();
  }
  // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
  jumpPress = usePress = dashPress = false;
}
function flipPage() {
  S.page = 1 - S.page;
  sfx.blip();
}
// touch controls (phones and tablets): touch.js. Starting from a tap also goes full screen where the browser allows
// it, turned sideways on a phone
const touch = new Touch({
  start: () => {
    startGame();
    fullScreen();
  },
  pause: () => {
    if (S.mode === "play") {
      togglePause();
    }
  },
  resume: () => {
    if (S.mode === "paused") {
      togglePause();
    }
  },
  page: () => {
    if (S.mode === "paused") {
      flipPage();
    }
  },
  tap: () => {
    if (S.mode === "play") {
      usePress = true;
    }
  },
  layout: () => layout(),
});
function fullScreen() {
  const el = document.documentElement,
    phone = Math.min(screen.width, screen.height) < 600;
  if (document.fullscreenElement || !el.requestFullscreen) {
    return;
  }
  el.requestFullscreen({ navigationUI: "hide" })
    .then(() => {
      if (phone) {
        // biome-ignore lint/suspicious/noNestedPromises: pre-existing game code; clean up incrementally
        // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
        screen.orientation?.lock?.("landscape").catch(() => {});
      }
    })
    // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
    .catch(() => {});
}
addEventListener("visibilitychange", () => {
  if (document.hidden && touch.on && S.mode === "play") {
    togglePause();
  }
}); // switched away on a phone: wait paused
// sound on phones: it may only start, or start again after the phone suspended it, inside a touch or a key press. On a
// touch screen the very first touch on the title starts it (whichever of touchend and pointerup the browser sends first)
for (const t of ["touchend", "pointerup", "keydown"]) {
  addEventListener(
    t,
    () => {
      if (!sfx.ctx && touch.on && S.mode === "title") {
        sfx.start();
      } else {
        sfx.wake();
      }
    },
    true
  );
}
function toggle(n) {
  if (n === 1) {
    U.uSnap.value = 1 - U.uSnap.value;
    // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
    toast(`VERTEX SNAP ${U.uSnap.value ? "ON" : "OFF"}`);
  }
  if (n === 2) {
    U.uAffine.value = 1 - U.uAffine.value;
    // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
    toast(`AFFINE TEXTURES ${U.uAffine.value ? "ON" : "OFF"}`);
  }
  if (n === 3) {
    frame.quant = !frame.quant;
    toast(`15-BIT DITHER ${frame.quant ? "ON" : "OFF"}`);
  }
  if (n === 4) {
    frame.setLow(!frame.low);
    toast(frame.low ? "320 X 240" : "FULL RES");
  }
  if (n === 5) {
    fps30 = !fps30;
    toast(fps30 ? "30 FPS" : "60 FPS");
  }
  if (n === 6) {
    frame.crt = !frame.crt;
    toast(`CRT ${frame.crt ? "ON" : "OFF"}`);
  }
}
addEventListener("keydown", (e) => {
  if (e.repeat) {
    return;
  }
  keys.add(e.code);
  if (
    S.mode === "title" &&
    (e.code === "Enter" || e.code === "Space" || e.code === "KeyE")
  ) {
    startGame();
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    togglePause();
  }
  if (
    S.mode === "paused" &&
    ["ArrowLeft", "ArrowRight", "KeyQ", "KeyE", "KeyA", "KeyD"].includes(e.code)
  ) {
    flipPage();
    return;
  }
  if (e.code === "Space") {
    jumpPress = true;
    e.preventDefault();
  }
  if (e.code === "KeyE" || e.code === "Enter") {
    usePress = true;
  }
  if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyK") {
    dashPress = true;
  }
  if (e.code === "KeyF" || e.code === "KeyJ") {
    attackPress = true;
  }
  if (e.code === "KeyM") {
    S.music = sfx.toggleMusic();
    toast(`MUSIC ${S.music ? "ON" : "OFF"}`);
  }
  // biome-ignore lint/style/useNamedCaptureGroup: pre-existing game code; clean up incrementally
  const d = /^Digit([1-6])$/.exec(e.code);
  if (d) {
    toggle(Number(d[1]));
  }
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("mousedown", (e) => {
  if (S.mode === "title") {
    startGame();
    return;
  }
  if (S.mode === "paused") {
    togglePause();
    return;
  }
  if (e.button === 0) {
    attackPress = true; // left click swings the sword
  }
  dragging = e.button !== 0 || !document.pointerLockElement;
  if (!document.pointerLockElement && canvas.requestPointerLock) {
    try {
      const r = canvas.requestPointerLock();
      if (r?.catch) {
        // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
        r.catch(() => {});
      }
    } catch {
      /* drag instead */
    }
  }
});
addEventListener("mouseup", () => {
  dragging = false;
});
addEventListener("mousemove", (e) => {
  if (document.pointerLockElement === canvas || dragging) {
    mdx += e.movementX;
    mdy += e.movementY;
  }
});
// the picture's shape follows the window (and the touch controls, which a taller picture keeps clear of)
function layout() {
  frame.resize();
  hud.resize(Math.round(320 / frame.aspect));
}
frame.reserve = () => touch.reserve();
layout();
addEventListener("resize", layout);

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function readInput() {
  const k = (c) => keys.has(c);
  let x = (k("KeyD") ? 1 : 0) - (k("KeyA") ? 1 : 0);
  let y = (k("KeyW") ? 1 : 0) - (k("KeyS") ? 1 : 0);
  let camX = (k("ArrowRight") ? 1 : 0) - (k("ArrowLeft") ? 1 : 0);
  let camY = (k("ArrowDown") ? 1 : 0) - (k("ArrowUp") ? 1 : 0),
    jumpHeld = k("Space"),
    jump = jumpPress,
    use = usePress,
    dash = dashPress,
    attack = attackPress,
    start = false;
  let diveHeld = k("ShiftLeft") || k("ShiftRight") || k("KeyK") || k("KeyC"),
    shoulder = false;
  const pad = navigator.getGamepads
    ? [...navigator.getGamepads()].find((p) => p)
    : null;
  if (pad) {
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    x += dz(pad.axes[0]);
    y -= dz(pad.axes[1]);
    camX += dz(pad.axes[2] ?? 0);
    camY += dz(pad.axes[3] ?? 0);
    const b = (i) => !!pad.buttons[i]?.pressed;
    if (b(14)) {
      x -= 1;
    }
    if (b(15)) {
      x += 1;
    }
    if (b(12)) {
      y += 1;
    }
    if (b(13)) {
      y -= 1;
    }
    if (b(4)) {
      camX -= 1;
    }
    if (b(5)) {
      camX += 1;
    }
    if ((b(4) && !padPrev[4]) || (b(5) && !padPrev[5])) {
      shoulder = true;
    }
    jumpHeld = jumpHeld || b(0);
    if (b(0) && !padPrev[0]) {
      jump = true;
    }
    if (b(2) && !padPrev[2]) {
      use = true;
    }
    if (b(3) && !padPrev[3]) {
      attack = true;
    }
    if (b(1) && !padPrev[1]) {
      dash = true;
    }
    diveHeld = diveHeld || b(1);
    if (b(9) && !padPrev[9]) {
      start = true;
    }
    for (let i = 0; i < pad.buttons.length; i += 1) {
      padPrev[i] = b(i);
    }
  }
  if (touch.on) {
    const T = touch.read();
    x += T.x;
    y += T.y;
    mdx += T.dx * 1.6;
    mdy += T.dy * 1.6;
    jump ||= T.jump;
    jumpHeld ||= T.jumpHeld;
    attack ||= T.attack;
    dash ||= T.dash;
    diveHeld ||= T.diveHeld;
    use ||= T.use;
  }
  S.touch = touch.on;
  touch.sync(S);
  sfx.ambK = touch.on ? 0.45 : 1; // the sea and wind, softer on a phone's speaker
  jumpPress = false;
  usePress = false;
  dashPress = false;
  attackPress = false;
  const l = Math.hypot(x, y);
  if (l > 1) {
    x /= l;
    y /= l;
  }
  const mouseX = mdx,
    mouseY = mdy;
  mdx = 0;
  mdy = 0;
  return {
    x,
    y,
    camX: Math.max(-1, Math.min(1, camX)),
    camY,
    jump,
    jumpHeld,
    use,
    dash,
    diveHeld,
    start,
    mouseX,
    mouseY,
    shoulder,
    attack,
  };
}

let moveYaw = 0,
  moveSig = "";
// ripples: rings that spread on the water and fade (B + F, the colour going to black)
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const rings = [];
let rippleT = 0;
const RING_GEO = (() => {
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const p = [],
    n = 12;
  for (let k = 0; k < n; k += 1) {
    const a = (k / n) * Math.PI * 2,
      b = ((k + 1) / n) * Math.PI * 2,
      P = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r];
    p.push(
      ...P(a, 0.82),
      ...P(b, 1),
      ...P(a, 1),
      ...P(a, 0.82),
      ...P(b, 0.82),
      ...P(b, 1)
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(p.length).fill(0), 3)
  );
  g.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)
  );
  return g;
})();
function ripple(pos, size = 1.2, delay = 0) {
  const m = new THREE.Mesh(
    RING_GEO,
    mat({
      color: "#a8d8f0",
      blend: "add",
      mode: "unlit",
      side: THREE.DoubleSide,
    })
  );
  m.position.set(pos.x, 0, pos.z);
  m.scale.setScalar(0.25);
  m.renderOrder = 3;
  m.visible = delay <= 0;
  scene.add(m);
  rings.push({ m, t: -delay, size });
}
// ---------- rooms: the camera's way in, walls and roofs that fade, a name card ----------
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function fadeTo(id, target, dt) {
  const v = U.uFade.value,
    k = 1 - Math.exp(-dt * (target > v[id] ? 7 : 4));
  v[id] += (target - v[id]) * k;
  if (v[id] < 0.01) {
    v[id] = 0;
  }
}
function blocks(a, b, O) {
  // does the line from the camera to the knight pass through this house?
  for (let i = 1; i < 14; i += 1) {
    const t = i / 14,
      x = a.x + (b.x - a.x) * t,
      y = a.y + (b.y - a.y) * t,
      z = a.z + (b.z - a.z) * t;
    if (x > O.x0 && x < O.x1 && z > O.z0 && z < O.z1 && y > 1 && y < O.top) {
      return true;
    }
  }
  return false;
}
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
let lastRegion = null;
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function updateRooms(dt) {
  const p = player.pos,
    k = 1 - Math.exp(-dt * 3.5),
    head = p.clone().add(new THREE.Vector3(0, 1.1, 0)),
    c = camera.position;
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  let best = null,
    bw = 0;
  for (const r of level.rooms) {
    const inside =
      (r.round
        ? Math.hypot(p.x - r.round.x, p.z - r.round.z) < r.round.r
        : p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) &&
      p.y > r.y0 - 0.6 &&
      p.y < r.y1;
    let w = inside ? 1 : 0;
    if (!inside) {
      for (const d of r.doors) {
        w = Math.max(
          w,
          (1 -
            smooth(
              0.25,
              1.7,
              Math.hypot(p.x - d.center[0], p.z - d.center[2])
            )) *
            0.55
        );
      }
    }
    r.w += (w - r.w) * k;
    if (r.w > bw) {
      bw = r.w;
      best = r;
    }
    if (inside && !r.inside && S.mode === "play") {
      S.area = { text: r.name, t: 2.8 };
    }
    r.inside = inside;
    const O = r.outer,
      fr = smooth(0.08, 0.6, r.w),
      fw = smooth(0.55, 0.92, r.w),
      occl = r.w < 0.3 && blocks(c, head, O);
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    let beyond: any = {
      s: c.z > O.z1 - 0.05,
      n: c.z < O.z0 + 0.05,
      e: c.x > O.x1 - 0.05,
      w: c.x < O.x0 + 0.05,
    };
    if (r.planes) {
      beyond = {};
      for (const q of r.planes) {
        if ((c.x - r.round.x) * q.n[0] + (c.z - r.round.z) * q.n[1] > q.d) {
          beyond[q.f] = true;
        }
      }
    } // a round room: by its own faces
    for (const f of ["s", "n", "e", "w"]) {
      fadeTo(r.ids[f], beyond[f] ? Math.max(fw, occl ? 0.7 : 0) : 0, dt);
    }
    fadeTo(r.ids.roof, Math.max(fr, occl ? 0.7 : 0), dt);
  }
  cam.room = best;
  cam.roomW = bw;
  // the valley's named places get a card too
  if (!best || bw < 0.5) {
    const reg =
      level.regions.find(
        (g) =>
          p.x > g.x0 &&
          p.x < g.x1 &&
          p.z > g.z0 &&
          p.z < g.z1 &&
          // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
          (g.y0 === null || p.y > g.y0)
      ) || null;
    if (reg && reg !== lastRegion && S.mode === "play" && !S.area) {
      S.area = { text: reg.name, t: 2.8 };
    }
    if (reg) {
      lastRegion = reg;
    }
  }
  tintHero(player.hero, 1.08 - 0.1 * bw, 1.0 - 0.16 * bw, 0.92 - 0.26 * bw);
}

// what the knight glances at: the nearest gem or villager close by
function lookTarget() {
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  let best = null,
    bd = 6.5;
  for (const g of gems) {
    // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
    if (!g.got) {
      const d = g.base.distanceTo(player.pos);
      if (d < bd) {
        bd = d;
        best = g.base;
      }
    }
  }
  for (const n of npcs) {
    if (n.hidden) {
      continue;
    }
    const p = n.p.root.position,
      d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    if (d < Math.min(bd, 4)) {
      bd = d;
      best = new THREE.Vector3(p.x, p.y + 1.5, p.z);
    }
  }
  return best;
}

// ---------- the game step (60 Hz) ----------
const NONE = {
  x: 0,
  y: 0,
  camX: 0,
  camY: 0,
  jump: false,
  jumpHeld: false,
  use: false,
  dash: false,
  diveHeld: false,
  mouseX: 0,
  mouseY: 0,
  attack: false,
};
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function step(dt) {
  S.t += dt;
  const inp = readInput();
  if (inp.start) {
    if (S.mode === "title") {
      startGame();
    } else {
      togglePause();
    }
  }
  if (S.mode === "title" && (inp.jump || inp.use)) {
    startGame();
  }
  if (S.mode === "paused" && inp.shoulder) {
    flipPage();
  }
  const playing = S.mode === "play";
  if (playing) {
    S.playT += dt;
  }
  S.gotFlash = Math.max(0, S.gotFlash - dt * 2.5);

  // talk
  S.prompt = null;
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  let near = null,
    nd = 2.6;
  for (const n of npcs) {
    if (n.hidden) {
      continue;
    }
    const d = Math.hypot(
      n.p.root.position.x - player.pos.x,
      n.p.root.position.z - player.pos.z
    );
    if (d < nd && Math.abs(n.p.root.position.y - player.pos.y) < 2) {
      near = n;
      nd = d;
    }
  }
  let talked = false;
  if (playing && S.dialog) {
    talked = true;
    const d = S.dialog,
      line = d.lines[d.i];
    if (!d.done) {
      const before = Math.floor(d.chars);
      d.chars += dt * 42;
      const now = Math.floor(d.chars);
      if (now !== before && now % 2 === 0) {
        sfx.blip();
      }
      d.shown = line.slice(0, now);
      if (now >= line.length) {
        d.done = true;
        d.shown = line;
      }
    }
    if (inp.use || inp.jump || inp.attack) {
      if (!d.done) {
        d.done = true;
        d.shown = line;
        d.chars = line.length;
      } else if (d.i + 1 < d.lines.length) {
        d.i += 1;
        d.chars = 0;
        d.done = false;
        d.shown = "";
        sfx.blip();
      } else {
        S.dialog = null;
      }
    }
  } else if (playing && player.canClimb) {
    S.prompt = "CLIMB";
    S.promptKey = "SPACE";
  } else if (playing && near) {
    S.prompt = "TALK";
    S.promptKey = "E";
    if (inp.use) {
      S.dialog = {
        npc: near,
        name: near.name,
        lines: pages(F.t >= 0 && near.happy ? near.happy : near.lines),
        i: 0,
        chars: 0,
        done: false,
        shown: "",
      };
      sfx.select();
      talked = true;
      near.onTalk?.();
    }
  }
  if (playing && !near && inp.use && navigator.getGamepads?.()[0]) {
    inp.attack = true;
  }

  const ctl =
    playing && !S.dialog && !talked
      ? inp
      : {
          ...NONE,
          mouseX: playing ? inp.mouseX : 0,
          mouseY: playing ? inp.mouseY : 0,
        };
  if (S.mode === "paused") {
    // paused: the knight keeps breathing on the condition screen (standing, whatever he was doing)
    const v = player.vel.clone(),
      gr = player.grounded,
      sw = player.swim;
    player.vel.set(0, 0, 0);
    player.grounded = true;
    player.swim = false;
    player.animate(dt, S.t);
    player.vel.copy(v);
    player.grounded = gr;
    player.swim = sw;
  } else {
    player.talking = !!S.dialog;
    player.lookAt = lookTarget();
    // keep the walking direction steady while the stick is held, even as the camera swings round (it only
    // catches up when you let go, change direction, or turn the camera yourself)
    const sig = `${Math.sign(Math.round(ctl.x * 3))},${Math.sign(Math.round(ctl.y * 3))}`;
    if (
      Math.hypot(ctl.x, ctl.y) < 0.1 ||
      sig !== moveSig ||
      Math.abs(ctl.camX) + Math.abs(ctl.mouseX) > 0.01
    ) {
      moveYaw = cam.yaw;
    }
    moveSig = sig;
    // hit-stop: a hit freezes the world for a few frames, so it lands
    // (events are only read on a step the knight actually moved, or the same hit would fire again as it ends)
    const frozen = S.hitstop > 0;
    if (frozen) {
      S.hitstop -= dt;
      player.animate(0, S.t);
    } else {
      player.update(dt, ctl, moveYaw, S.t);
      phys.step(dt, S.t);
      enemies.update(dt, S.t, S.mode === "play" && !S.dialog);
      {
        const sw = player.hero.sword,
          blade =
            player.hero.anim.trail && sw.visible
              ? // biome-ignore lint/complexity/noCommaOperator: pre-existing game code; clean up incrementally
                (sw.updateMatrixWorld(true),
                [sw.localToWorld(SWB.clone()), sw.localToWorld(SWT.clone())])
              : null;
        const body = { pos: player.pos, vel: player.vel, r: 0.42, h: 1.75 },
          wind = windAt(S.t);
        for (const b of banners) {
          b.update(dt, S.t, body, blade, wind);
        }
      }
      for (const e of enemies.events) {
        if (e.die) {
          fx(e.die, HIT_COL[e.kind], e.kind === "brute" ? 26 : 16, {
            speed: 3.4,
            up: 3.2,
            size: 0.14,
            life: 0.7,
            add: false,
            grav: 10,
          });
          fx(e.die, "#c8f8ff", 10, {
            speed: 2,
            up: 2.5,
            size: 0.12,
            life: 0.8,
            grav: -1,
          });
          dust(e.die.clone().setY(e.die.y - 0.6));
        }
        if (e.slam) {
          dust(e.slam);
          dust(e.slam.clone().add(new THREE.Vector3(1, 0, 0)));
          dust(e.slam.clone().add(new THREE.Vector3(-1, 0, 0)));
          fx(e.slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#d8c8a8", 18, {
            speed: 4.5,
            up: 1.5,
            size: 0.18,
            life: 0.5,
            add: false,
            grav: 6,
          });
          ripple(e.slam, 2.8);
          S.shake = Math.max(S.shake, 0.32);
          sfx.slam();
        }
        if (e.rise) {
          fx(e.rise.clone().add(new THREE.Vector3(0, 0.2, 0)), "#6a4a30", 16, {
            speed: 2,
            up: 3,
            size: 0.16,
            life: 0.7,
            add: false,
            grav: 9,
          });
          dust(e.rise);
          S.shake = Math.max(S.shake, 0.06);
        }
        if (e.drop) {
          spawnEmber(e.drop);
        }
      }
      enemies.events.length = 0;
      trees.update(dt);
      magic.update(
        dt,
        S.t,
        S.dialog?.npc === wizard || player.pos.distanceTo(TW.osric) < 3.6
      );
      fish.update(dt, S.t);
      for (const e of trees.events) {
        if (e.chips) {
          fx(e.chips, "#c89a60", 8, {
            speed: 2.6,
            up: 2.2,
            size: 0.09,
            life: 0.5,
            add: false,
            grav: 10,
          });
        }
        if (e.leaves) {
          fx(e.leaves, "#5aa860", e.n, {
            speed: e.wide ? 3.2 : 1.6,
            up: e.wide ? 2.5 : 1,
            size: 0.14,
            life: e.wide ? 1.4 : 0.9,
            add: false,
            grav: 2,
          });
        }
        if (e.fell) {
          dust(e.fell);
          dust(e.along);
          dust(e.along.clone().lerp(e.fell, 0.5));
          fx(e.along, "#8a7a5a", 14, {
            speed: 3,
            up: 1.4,
            size: 0.16,
            life: 0.6,
            add: false,
            grav: 6,
          });
          S.shake = Math.max(S.shake, e.heavy ? 0.28 : 0.18);
          sfx.thud(1, "barrel");
        }
      }
      trees.events.length = 0;
    }
    for (const e of frozen ? [] : player.events) {
      if (e.hit) {
        swordHit(e);
      }
      if (e.hurt && !S.tipHurt) {
        S.tipHurt = true;
        toast("ROLL TO DODGE!");
      }
      if (e.hurt) {
        S.hurtFlash = e.heavy ? 0.7 : 0.5;
        S.shake = Math.max(S.shake, e.heavy ? 0.3 : 0.15);
        S.hitstop = 0.06;
        sfx.hurt(e.heavy);
        fx(e.hurt.clone().add(new THREE.Vector3(0, 1.2, 0)), "#ff5060", 10, {
          speed: 2.6,
          up: 2,
          size: 0.1,
          life: 0.4,
          grav: 8,
        });
      }
      if (e.clang) {
        fx(e.clang, "#fff4c0", 7, {
          speed: 2.5,
          up: 1.5,
          size: 0.08,
          life: 0.3,
          grav: 8,
        });
        sfx.clang();
        S.shake = Math.max(S.shake, 0.06);
      }
      if (e.slam) {
        dust(e.slam);
        fx(e.slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#e8d8c0", 10, {
          speed: 3.2,
          up: 1.2,
          size: 0.16,
          life: 0.45,
          add: false,
          grav: 5,
        });
        S.shake = Math.max(S.shake, 0.16);
        sfx.thud(0.8, "hit");
      }
      if (e.splash) {
        splash(e.splash, e.big ? 18 : 10);
        ripple(e.splash, 1.6);
        if (e.big) {
          ripple(e.splash, 2.4, 0.15);
        }
      }
      if (e.dust) {
        dust(e.dust);
      }
      if (e.bubble) {
        fx(e.bubble, "#d8f4ff", 1, {
          speed: 0.2,
          up: 1.2,
          size: 0.07,
          life: 1.4,
          add: false,
          grav: -1.5,
        });
      }
    }
    // rings on the water round a swimmer
    if (player.swim && !player.dive) {
      rippleT -=
        dt * (Math.hypot(player.vel.x, player.vel.z) > 0.5 ? 2.6 : 1.1);
      if (rippleT < 0) {
        rippleT = 1;
        ripple(player.pos, 1.1);
      }
    }
    if (!frozen) {
      player.animate(dt, S.t);
    }
    updateTrail();
    swingAtVillagers();
  }
  if (S.mode === "title") {
    // attract mode: a slow orbit over the plaza
    const a = Math.sin(S.t * 0.07) * 0.55;
    camera.position.set(
      Math.sin(a) * 26,
      7.5 + Math.sin(S.t * 0.3) * 1.0,
      14 + Math.cos(a) * 8
    );
    camera.lookAt(0, 12, -34);
  } else if (S.mode === "play") {
    updateRooms(dt);
    cam.update(dt, player, ctl);
    if (S.shake > 0) {
      camera.position.add(
        new THREE.Vector3(
          Math.random() - 0.5,
          Math.random() - 0.5,
          Math.random() - 0.5
        ).multiplyScalar(S.shake)
      );
      S.shake = Math.max(0, S.shake - dt * 0.9);
    }
  } else if (S.mode === "finale") {
    runFinale(dt);
  }

  far.update(dt, S.t);

  // gems
  for (const g of gems) {
    // biome-ignore lint/suspicious/noUnnecessaryConditions: pre-existing game code; clean up incrementally
    if (g.got) {
      continue;
    }
    g.mesh.rotation.y += dt * 1.1;
    g.mesh.rotation.z = Math.sin(S.t * 1.7 + g.i) * 0.12;
    {
      const k = 0.5 + 0.5 * Math.sin(S.t * 3 + g.i);
      g.mesh.userData.halo.scale.setScalar(1 + 0.25 * k);
      g.mesh.userData.halo.material.setColor(
        GEM_COLS[g.i % GEM_COLS.length],
        0.12 + 0.12 * k
      );
    }
    if (g.follow) {
      g.beam.position.set(g.base.x, g.base.y - 0.6, g.base.z);
    }
    if (g.follow) {
      const tr = g.follow.body.translation(),
        q = g.follow.body.rotation();
      g.base
        .copy(g.follow.local)
        .applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w))
        .add(new THREE.Vector3(tr.x, tr.y, tr.z));
      g.mesh.position.x = g.base.x;
      g.mesh.position.z = g.base.z;
      g.shadow.visible = false;
    }
    g.mesh.position.y = g.base.y + Math.sin(S.t * 2.2 + g.i) * 0.1;
    const dx = g.base.x - player.pos.x,
      dy = g.base.y - (player.pos.y + 0.9),
      dz = g.base.z - player.pos.z;
    if (playing && dx * dx + dy * dy + dz * dz < 1.05) {
      g.got = true;
      scene.remove(g.mesh);
      scene.remove(g.shadow);
      scene.remove(g.beam);
      burst(g.base, GEM_COLS[g.i % GEM_COLS.length]);
      gotCount += 1;
      S.gems = gotCount;
      sfx.gem(gotCount);
      S.gotFlash = 1;
      player.hp = Math.min(player.maxHp, player.hp + 2); // a freed soul mends you a little
      player.hero.anim.cheer();
      if (player.grounded) {
        player.vel.y = Math.max(player.vel.y, 3.2);
      }
      if (gotCount === gems.length) {
        startFinale();
      }
    }
  }
  for (let i = bits.length - 1; i >= 0; i -= 1) {
    const b = bits[i];
    b.userData.life -= dt;
    b.userData.v.y -= b.userData.grav * dt;
    b.position.addScaledVector(b.userData.v, dt);
    b.rotation.y += dt * 9;
    b.scale.setScalar(
      b.userData.size * Math.max(0, b.userData.life / b.userData.life0)
    );
    if (b.userData.life <= 0) {
      scene.remove(b);
      bits.splice(i, 1);
    }
  }

  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const r = rings[i];
    r.t += dt;
    if (r.t < 0) {
      continue;
    }
    r.m.visible = true;
    const k = r.t / 1.3;
    r.m.scale.setScalar(0.25 + k * r.size);
    r.m.position.y = waveY(r.m.position.x, r.m.position.z, S.t) + 0.02;
    r.m.material.setColor("#a8d8f0", Math.max(0, 1 - k) * 0.8);
    if (k >= 1) {
      scene.remove(r.m);
      r.m.material.dispose();
      rings.splice(i, 1);
    }
  }

  bloom.update(dt, S.t);

  // villagers
  for (const n of npcs) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const p = n.p,
      dx = player.pos.x - p.root.position.x,
      dz = player.pos.z - p.root.position.z,
      d = Math.hypot(dx, dz);
    const speed = n.walk && !n.hidden ? walkNpc(n, dt, d) : 0;
    p.wave =
      n.face && speed === 0 && d > 3 && d < 9 && !S.dialog && S.mode === "play";
    if (n.face && speed === 0 && (d < 6 || !n.walk || n.walk.face !== null)) {
      // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
      const want = d < 6 ? Math.atan2(dx, dz) : n.walk ? n.walk.face : n.home;
      p.root.rotation.y +=
        Math.atan2(
          Math.sin(want - p.root.rotation.y),
          Math.cos(want - p.root.rotation.y)
        ) *
        (1 - Math.exp(-dt * 4));
    }
    animatePerson(p, speed, dt, S.t);
    if (n.wizard) {
      // Osric: casting, staff high, the other hand weaving; at rest when you come near
      const busy = d < 3.6 || S.dialog?.npc === n,
        k = busy ? 0 : 1;
      p.fixed.arm0 = [
        -0.35 - 1.75 * k + 0.15 * k * Math.sin(S.t * 1.3),
        -0.5 + 0.2 * k,
      ];
      p.fixed.arm1 = [
        -0.4 - 1.0 * k + 0.35 * k * Math.sin(S.t * 2.1 + 1),
        -0.6 - 0.5 * k * (0.5 + 0.5 * Math.sin(S.t * 1.7)),
      ];
      n.staff.rotation.x = -(p.fixed.arm0[0] + p.fixed.arm0[1]) - 0.45 * k; // the staff stays upright in his hand (raised a little forward as he casts)
    }
    if (n.rod) {
      // Old Tam: the rod nods, and now and then he tugs it
      const q = (S.t * 0.13 + 0.3) % 1,
        tug = q < 0.08 ? Math.sin((q / 0.08) * Math.PI) : 0,
        R = n.rod;
      R.rod.rotation.x = 0.95 - 0.28 * tug + Math.sin(S.t * 0.9) * 0.04;
      p.fixed.arm0 = [-1.0 - 0.45 * tug, -0.5 - 0.2 * tug];
      p.fixed.arm1 = p.fixed.arm0;
      R.p.root.updateMatrixWorld(true);
      const tip = R.p.root.localToWorld(
          new THREE.Vector3(
            0,
            2.0 + Math.cos(R.rod.rotation.x) * 1.3,
            1.6 + Math.sin(R.rod.rotation.x) * 1.3
          )
        ),
        a = R.lg.attributes.position;
      a.setXYZ(0, tip.x, tip.y, tip.z);
      a.setXYZ(1, tip.x + 0.3, WATER_Y + Math.sin(S.t * 1.3) * 0.03, tip.z);
      a.needsUpdate = true;
    }
    // once the bells have rung, each villager calls out to you the first time you come near
    if (
      F.t > 1e8 &&
      n.cheer &&
      !n.cheered &&
      d < 8 &&
      Math.abs(player.pos.y - p.root.position.y) < 3 &&
      !S.dialog &&
      !S.bark &&
      S.mode === "play"
    ) {
      n.cheered = true;
      S.bark = { name: n.name, text: n.cheer, t: 3.5 };
      sfx.blip();
    }
    if (!n.face && d < 4) {
      p.head.rotation.y = Math.max(
        -1.2,
        Math.min(1.2, Math.atan2(dx, dz) - p.root.rotation.y)
      );
    }
  }

  // the world moving
  level.sails.rotation.z -= dt * 0.35;
  updateNight(dt, S.t);
  if (dawnT >= 0 && dawnK < 1) {
    dawnT += dt;
    dawnK = Math.min(1, dawnT / 3);
    applyDawn(dawnK);
  }
  if (beam.visible && F.t > 50) {
    beam.material.setColor("#ffe8a8", 0.3 + 0.06 * Math.sin(S.t * 2));
  }
  level.fireMat.setColor(
    "#ffffff",
    0.78 +
      0.14 * Math.sin(S.t * 17.3) * Math.sin(S.t * 6.1) +
      0.08 * Math.sin(S.t * 31)
  );
  if (S.area) {
    S.area.t -= dt;
    if (S.area.t <= 0) {
      S.area = null;
    }
  }
  U.uTime.value = S.t;
  sfx.sea(Math.max(0, Math.min(1, (player.pos.z - 2) / 16)), S.t);
  sfx.tick(
    dt,
    S.t,
    Math.hypot(player.pos.x - level.keepTop.x, player.pos.z - level.keepTop.z)
  );
  S.flash = Math.max(0, S.flash - dt * 2.2);
  S.toastT -= dt;
  S.allDone = Math.max(0, S.allDone - dt);
  if (S.bark) {
    S.bark.t -= dt;
    if (S.bark.t <= 0) {
      S.bark = null;
    }
  }
  // life embers bob and turn. Come within 4.5 m and one pops up, curls round in an arc toward you, gathers speed and
  // shrinks into you with a burst of sparks and a chime (taken at full health too)
  const chest = new THREE.Vector3(
    player.pos.x,
    player.pos.y + 1.0,
    player.pos.z
  );
  for (let i = embers.length - 1; i >= 0; i -= 1) {
    const em = embers[i];
    em.t += dt;
    if (!em.pull) {
      em.g.position.set(
        em.base.x,
        em.base.y + Math.sin(S.t * 3 + i) * 0.12,
        em.base.z
      );
      em.g.rotation.y += dt * 2.4;
      em.g.visible = em.t < 26 || Math.floor(em.t * 8) % 2 === 0;
      if (
        em.t > 0.5 &&
        player.down <= 0 &&
        S.mode === "play" &&
        em.g.position.distanceTo(chest) < 4.5
      ) {
        const to = chest.clone().sub(em.g.position).setY(0).normalize(),
          side = new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(
            Math.random() < 0.5 ? -3.2 : 3.2
          );
        em.pull = {
          t: 0,
          p: em.g.position.clone(),
          v: side.add(new THREE.Vector3(0, 4.8, 0)).addScaledVector(to, -1.2),
        };
        sfx.emberPull();
      } else if (em.t > 30) {
        scene.remove(em.g);
        embers.splice(i, 1);
      }
      continue;
    }
    const P = em.pull;
    P.t += dt;
    const to = chest.clone().sub(P.p),
      d = to.length();
    P.v.addScaledVector(
      to.multiplyScalar(1 / Math.max(d, 0.01)),
      (26 + P.t * 110) * dt
    ); // pulled harder and harder
    P.v.multiplyScalar(Math.exp(-1.6 * dt));
    P.p.addScaledVector(P.v, dt);
    em.g.position.copy(P.p);
    em.g.rotation.y += dt * 16;
    em.g.visible = true;
    em.g.scale.setScalar(Math.max(0.3, Math.min(1, d / 1.6)));
    if (Math.random() < 0.7) {
      fx(P.p.clone(), Math.random() < 0.5 ? "#ff7a90" : "#ffd070", 1, {
        speed: 0.4,
        up: 0.4,
        size: 0.07,
        life: 0.35,
        grav: -1,
      });
    }
    if (d < 0.5 || P.t > 2.2) {
      player.hp = Math.min(player.maxHp, player.hp + 3);
      S.lifeFlash = 1;
      S.hurtFlash = 0;
      sfx.heal();
      fx(chest.clone(), "#ff6a80", 14, {
        speed: 2.6,
        up: 1.6,
        size: 0.1,
        life: 0.5,
        grav: 0,
      });
      fx(chest.clone(), "#ffe090", 10, {
        speed: 1.6,
        up: 2.8,
        size: 0.08,
        life: 0.7,
        grav: -2,
      });
      scene.remove(em.g);
      embers.splice(i, 1);
    }
  }
  // falling: the knight sinks to one knee, the picture goes dark red, and he rises again in the square (revive())
  if (S.dying === null && player.down > 0) {
    S.dying = 0;
    sfx.fall();
  }
  if (S.dying === null) {
    S.downFade = Math.max(0, S.downFade - dt * 1.4);
  } else {
    S.dying += dt;
    S.downFade = Math.min(1, Math.max(0, (S.dying - 1.1) / 0.9));
    if (S.dying > 2.5) {
      revive();
    }
  }
  S.hurtFlash = Math.max(0, S.hurtFlash - dt * 1.6);
  S.lifeFlash = Math.max(0, (S.lifeFlash ?? 0) - dt * 1.8);
  S.hp = player.hp;
  S.maxHp = player.maxHp;
  // a brute you're fighting puts its name up
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  let boss = null;
  for (const f of enemies.list) {
    if (
      f.kind === "brute" &&
      f.alive &&
      !["idle", "return", "buried"].includes(f.state) &&
      f.pos.distanceTo(player.pos) < 18
    ) {
      boss = f;
    }
  }
  S.boss =
    boss && S.mode === "play"
      ? { name: "BARROW BRUTE", hp: Math.max(0, boss.hp), max: boss.K.hp }
      : null;
}

// the condition screen's backdrop: dark leather with faint swirls (behind the knight, who is on layer 1)
const backdrop = (() => {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 192;
  const g = c.getContext("2d");
  for (let y = 0; y < 192; y += 1) {
    for (let x = 0; x < 256; x += 1) {
      const n =
          Math.sin(x * 0.9 + y * 0.31) * Math.sin(x * 0.23 - y * 0.8) +
          Math.random() * 0.6,
        v = 1 - 0.35 * Math.hypot((x - 170) / 200, (y - 96) / 140);
      g.fillStyle = `rgb(${
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        ((70 + n * 12) * v) | 0
      },${
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        ((38 + n * 8) * v) | 0
      },${
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        ((44 + n * 9) * v) | 0
      })`;
      g.fillRect(x, y, 1, 1);
    }
  }
  g.strokeStyle = "rgba(150,100,110,0.28)";
  g.lineWidth = 1;
  for (const [cx, cy, r0] of [
    [40, 30, 60],
    [200, 160, 70],
    [230, 20, 40],
    [90, 170, 45],
  ]) {
    for (let k = 0; k < 4; k += 1) {
      g.beginPath();
      g.arc(cx, cy, r0 - k * 9, k * 0.8, k * 0.8 + 4.2);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.NoColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    mat({ map: tex, mode: "unlit", fog: false, depthWrite: false })
  );
  m.renderOrder = -20;
  m.frustumCulled = false;
  m.layers.set(1);
  scene.add(m);
  return m;
})();
{
  const h = player.hero;
  h.root.traverse((o) => o.layers.enable(1));
  for (const tl of h.tails) {
    tl.mesh.layers.enable(1);
  }
  h.cloak.mesh.layers.enable(1);
  player.shadow.layers.enable(1);
}
function pauseView() {
  const P = player.pos,
    a = player.facing + 0.45 + Math.sin(S.t * 0.35) * 0.4;
  const dx = Math.sin(a),
    dz = Math.cos(a),
    right = new THREE.Vector3(dz, 0, -dx);
  camera.position.set(P.x + dx * 4.2, P.y + 1.25, P.z + dz * 4.2);
  camera.fov = 40;
  camera.updateProjectionMatrix();
  camera.lookAt(P.x - right.x * 1.25, P.y + 0.98, P.z - right.z * 1.25);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  backdrop.position.copy(camera.position).addScaledVector(fwd, 12);
  backdrop.quaternion.copy(camera.quaternion);
  const hh = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(vfov(40) / 2)) * 1.05;
  backdrop.scale.set(hh * camera.aspect, hh, 1);
}

let under = false;
let boot = document.querySelector<HTMLElement>("#boot"); // NOW LOADING (index.html), until the first frame is drawn
function render() {
  camera.aspect = frame.aspect;
  const paused = S.mode === "paused",
    keep = paused && {
      pos: camera.position.clone(),
      q: camera.quaternion.clone(),
      fov: camera.fov,
    };
  if (paused) {
    pauseView();
    camera.layers.set(1);
  }
  level.sky.position.copy(camera.position);
  // under water: blue-green tint, a wavy picture, close murky fog, muffled sound
  const u =
    !paused &&
    camera.position.y < waveY(camera.position.x, camera.position.z, S.t);
  if (u !== under) {
    under = u;
    if (u) {
      setFog("#1e5a74", 1.5, 18);
    } else {
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      setFog(...(FOG as [any, any, any, any]));
    }
    sfx.underwater(u);
  }
  frame.under = u ? 1 : 0;
  frame.time = S.t;
  S.toggles = toggleList();
  hud.draw(S);
  hud.tex.needsUpdate = true;
  frame.hud = hud.tex;
  const f = camera.fov;
  camera.fov = vfov(f);
  camera.updateProjectionMatrix();
  frame.render(scene, camera);
  camera.fov = f;
  camera.updateProjectionMatrix();
  if (boot) {
    boot.style.opacity = "0";
    const b = boot;
    setTimeout(() => b.remove(), 400);
    boot = null;
  } // the first frame is up: NOW LOADING fades
  if (paused) {
    camera.layers.set(0);
    camera.position.copy(keep.pos);
    camera.quaternion.copy(keep.q);
    camera.fov = keep.fov;
    camera.updateProjectionMatrix();
  }
}

// ---------- the loop: logic at 60 Hz, picture at 30 fps (like most PS1 3D games) ----------
const DT = 1 / 60;
let last = performance.now(),
  acc = DT,
  racc = 1; // acc starts at one step, so the first frame drawn has had an update (the title camera in place)
const fixedT = Q.has("t") ? Number(Q.get("t")) : null;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  if (fixedT !== null) {
    S.t = fixedT;
    render();
    return;
  }
  acc += dt;
  racc += dt;
  let n = 0;
  while (acc >= DT && n < 6) {
    step(DT);
    acc -= DT;
    n += 1;
  }
  if (n === 6) {
    acc = 0;
  }
  const every = fps30 ? 1 / 30 - 0.004 : 0;
  if (racc >= every) {
    racc = fps30 ? Math.min(racc - 1 / 30, 1 / 30) : 0;
    if (racc < 0) {
      racc = 0;
    }
    render();
  }
}
requestAnimationFrame(loop);

// for poking at it from the console
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
(window as any).game = {
  S,
  player,
  cam,
  camera,
  frame,
  level,
  U,
  W,
  gems,
  npcs,
  sfx,
  toggle,
  phys,
  boat,
  THREE,
  enemies,
  far,
  banners,
  spawnEmber,
  trees,
  fish,
  step(n = 1) {
    for (let i = 0; i < n; i += 1) {
      step(DT);
    }
    render();
  },
  render,
  start: startGame,
  view(x, y, z, tx, ty, tz) {
    S.mode = "shot";
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    render();
  },
  go(x, z, yaw) {
    S.dying = null;
    player.respawn(
      new THREE.Vector3(x, W.ground(x, z, 99).y, z),
      yaw === null ? null : (yaw * Math.PI) / 180
    );
    cam.snap(player);
    S.mode = "play";
    render();
  },
};
