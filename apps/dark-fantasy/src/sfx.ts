// Hollowmere's sound, as data and effects. The score is two Songs (DUSK in
// D minor, DAWN the same melody transposed to D major) over a drone of
// detuned sawtooths; the keep's cracked bell is a set of inharmonic partials;
// the fanfare is a note list. The effects — steps, shards, sword, bones,
// spells — compose the engine's primitives (see @df/runtime/audio/audio.ts).
import { Audio } from "@df/runtime/audio/audio.ts";
import { Timer } from "@df/core/time/timer.ts";
import type { BellPartial, BellVoice, Song } from "@df/runtime/audio/song.ts";
import { SongPlayer, startDrone, strikeBell } from "@df/runtime/audio/song.ts";

// the dusk's phrase: mostly steps of the scale, a fall to the low A now and then
const DUSK_SONG: Song = {
  notes: [293.7, 349.2, 392.0, 440.0, 523.3, 587.3, 466.2, 220.0],
  melody: [0, 2, 3, 1, 0, 4, 3, 6, 5, 3, 2, 7],
  rhythm: [2.4, 2.4, 3.6, 4.8],
  voice: { dur: 3.6, ratio: 3.5, index: 2.5, vol: 0.032 },
  echo: { every: 3, div: 2, vol: 0.02 },
};
// after the finale the same phrase comes back in D major
const DAWN_SONG: Song = {
  ...DUSK_SONG,
  notes: [293.7, 370.0, 392.0, 440.0, 554.4, 587.3, 493.9, 220.0],
};

// the cracked bell: inharmonic partials, long and low
const KEEP_BELL: BellPartial[] = [
  { ratio: 1, gain: 1 },
  { ratio: 2.02, gain: 0.5 },
  { ratio: 2.74, gain: 0.45 },
  { ratio: 3.93, gain: 0.3 },
  { ratio: 5.38, gain: 0.2 },
];
const BELL_VOICE: BellVoice = { dur: 7, ratio: 1.41, index: 0.6 };

// the score's drone: D and A, detuned
const DRONE: [number, number][] = [
  [73.4, -6],
  [73.4, 5],
  [110, 3],
  [146.8, -4],
];

// every shard found
const FANFARE: [number, number][] = [
  [293.7, 0],
  [370, 1],
  [440, 2],
  [587.3, 3],
  [740, 4],
  [880, 5],
];

export class Sfx extends Audio {
  dawn: boolean;
  droneFilter: BiquadFilterNode | null;
  droneGain: GainNode | null;
  seaGain: GainNode | null;
  windFilter: BiquadFilterNode | null;
  windGain: GainNode | null;
  tollTimer = new Timer([24, 34], 6);
  cawTimer = new Timer([4, 13], 3);
  songPlayer: SongPlayer | null;

  constructor() {
    super();
    this.dawn = false;
    this.droneFilter = null;
    this.droneGain = null;
    this.seaGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.songPlayer = null;
  }

  start() {
    const fresh = !this.ctx;
    super.start();
    if (!(fresh && this.ctx && this.masterGain)) {
      return;
    }
    // the beds: the mere, the wind, the score's drone
    // the sea: noise through two low-passes (a steep slope: a soft rumble that swells and falls, not a hiss)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 420;
    const lowpass2 = this.ctx.createBiquadFilter();
    lowpass2.type = "lowpass";
    lowpass2.frequency.value = 420;
    this.seaGain = this.ctx.createGain();
    this.seaGain.gain.value = 0;
    src.connect(lowpass);
    lowpass.connect(lowpass2);
    lowpass2.connect(this.seaGain);
    this.seaGain.connect(this.masterGain);
    src.start();
    // wind: noise through a moving band-pass, swelling and dying
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuf;
    windSrc.loop = true;
    windSrc.playbackRate.value = 0.7;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.Q.value = 1.4;
    this.windFilter.frequency.value = 420;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();
    // the score's drone: D and A, detuned, through a dark low-pass
    const drone = startDrone(this, DRONE, 260);
    this.droneFilter = drone.filter;
    this.droneGain = drone.gain;
    this.songPlayer = new SongPlayer(this, DUSK_SONG);
  }

  // the cracked bell at the keep: its partials are data, its voice is a bell
  toll(vol = 0.06) {
    strikeBell(this, 98, KEEP_BELL, BELL_VOICE, vol);
  }
  // called every step: the score plays itself, the beds breathe, the odd crow
  tick(dt: number, time: number, keepDist = 99) {
    if (!(this.ctx && this.songPlayer)) {
      return;
    }
    if (this.droneGain) {
      this.droneGain.gain.value = 0.022 + 0.01 * Math.sin(time * 0.21);
    }
    if (this.droneFilter) {
      this.droneFilter.frequency.value =
        220 + 90 * (0.5 + 0.5 * Math.sin(time * 0.13));
    }
    if (this.windGain && this.windFilter) {
      this.windGain.gain.value =
        this.ambientGain *
        (0.024 +
          0.022 *
            Math.max(0, Math.sin(time * 0.31) * Math.sin(time * 0.11 + 2)));
      this.windFilter.frequency.value =
        300 + 220 * (0.5 + 0.5 * Math.sin(time * 0.23));
    }
    this.songPlayer.song = this.dawn ? DAWN_SONG : DUSK_SONG;
    this.songPlayer.tick(dt);
    if (this.tollTimer.tick(dt)) {
      this.toll(keepDist < 50 ? 0.08 : 0.045);
    }
    if (this.cawTimer.tick(dt) && keepDist < 60) {
      this.caw();
    }
  }
  caw() {
    for (let i = 0; i < 2; i += 1) {
      this.noise(0.16, 0.05, 1500, 700, "bandpass", i * 0.24, 6);
      this.tone(620, 380, 0.15, "sawtooth", 0.012, i * 0.24);
    }
  }
  // called every step: schedule the score, move the wind, the odd crow near the keep
  sea(near: number, time: number) {
    if (this.seaGain) {
      this.seaGain.gain.value =
        this.ambientGain *
        (0.008 + 0.036 * near) *
        (0.65 + 0.35 * Math.sin(time * 0.7) * Math.sin(time * 0.23 + 1));
    }
  }
  jump() {
    this.tone(300, 620, 0.13, "square", 0.06);
    this.tone(150, 310, 0.1, "triangle", 0.08);
  }
  land(intensity = 0.5) {
    this.noise(0.09, 0.22 * intensity, 900, 220);
    this.tone(110, 60, 0.08, "sine", 0.18 * intensity);
  }
  step(kind: string) {
    if (kind === "water") {
      this.noise(0.12, 0.08, 2200, 700, "bandpass", 0, 2);
    } else if (kind === "hard") {
      this.noise(0.04, 0.07, 2600, 1400, "bandpass", 0, 1.5);
    } else if (kind === "wood") {
      this.noise(0.05, 0.08, 1100, 600, "bandpass", 0, 2);
      this.tone(180, 140, 0.05, "sine", 0.05);
    } else {
      this.noise(0.05, 0.06, 700, 300);
    }
  }
  gem(count = 0) {
    // a soul shard: a falling minor arpeggio of glassy bells
    const base = [587.3, 523.3, 698.5, 659.3][count % 4];
    for (const [mult, i] of [
      [2, 0],
      [1.5, 1],
      [1.2, 2],
      [1, 3],
    ]) {
      this.bell(base * mult, 0.05, 1.4, 3.01, 1.2, i * 0.07, this.masterGain);
    }
    this.tone(base * 4, base * 4, 0.2, "triangle", 0.02, 0.02);
  }
  splash(intensity = 1) {
    this.noise(0.6, 0.32 * intensity, 3000, 300, "bandpass", 0, 0.8);
    this.noise(0.25, 0.25 * intensity, 900, 120);
  }
  climb() {
    this.noise(0.14, 0.09, 900, 400);
    this.tone(190, 300, 0.12, "triangle", 0.06);
  }
  skid() {
    this.noise(0.32, 0.12, 2600, 800, "bandpass", 0, 1.4);
  }
  stroke() {
    this.noise(0.28, 0.07, 1500, 450, "bandpass", 0, 1);
  }
  thud(intensity = 0.5, kind = "crate") {
    let freq = 110;
    if (kind === "barrel") {
      freq = 140;
    } else if (kind === "hit") {
      freq = 200;
    }
    this.tone(freq, freq * 0.5, 0.12, "sine", 0.22 * intensity);
    this.noise(0.08, 0.16 * intensity, kind === "barrel" ? 600 : 1200, 200);
  }
  crash() {
    this.noise(0.35, 0.3, 4000, 900, "bandpass", 0, 0.7);
    for (let i = 0; i < 5; i += 1) {
      this.tone(
        1800 + Math.random() * 2400,
        900,
        0.07,
        "triangle",
        0.05,
        0.02 + i * 0.035
      );
    }
    this.tone(220, 90, 0.12, "sine", 0.18);
  }
  plop(intensity = 0.5) {
    this.noise(0.25, 0.18 * intensity, 1800, 300, "bandpass", 0, 1.2);
    this.tone(500, 180, 0.12, "sine", 0.1 * intensity);
  }
  dash() {
    this.noise(0.18, 0.14, 600, 2400, "bandpass", 0, 0.8);
    this.tone(180, 360, 0.15, "triangle", 0.08);
  }
  // the sword: a whoosh that rises with the swing (the third, the chop, deeper), a thwack or a crack on a hit,
  // a ring off stone, the snick of sheathing
  // the sword: a whoosh that rises with the swing (the third, the chop, deeper), a thwack or a crack on a hit,
  // a ring off stone, the snick of sheathing
  swing(step = 0) {
    const lo = step === 2 ? 300 : 520,
      hi = step === 2 ? 1600 : 2600;
    this.noise(0.2, 0.16, lo, hi, "bandpass", 0, 1.6);
    this.noise(0.12, 0.08, hi, lo * 1.5, "bandpass", 0.12, 2);
    this.tone(
      step === 2 ? 140 : 220,
      step === 2 ? 90 : 160,
      0.14,
      "triangle",
      0.05
    );
  }
  slashHit(kind: string, broke: boolean) {
    if (kind === "tree") {
      return; // trees.js chops its own
    }
    if (kind === "thrall" || kind === "bat" || kind === "brute") {
      this.boneHit(broke);
      if (kind === "brute") {
        this.tone(140, 70, 0.15, "sine", 0.2);
      }
      return;
    }
    if (kind === "pot" || kind === "urn") {
      this.crash();
      return;
    }
    if (kind === "pumpkin") {
      this.squelch();
      return;
    }
    this.noise(0.1, 0.22, 1800, 400, "bandpass", 0, 1.2);
    this.tone(160, 70, 0.12, "sine", 0.22);
    if (broke) {
      this.splinter();
    }
  }
  clang() {
    for (const [freq, i] of [
      [1720, 0],
      [2580, 1],
      [3460, 2],
    ]) {
      this.tone(
        freq,
        freq * 0.98,
        0.35 - i * 0.08,
        "triangle",
        0.045 - i * 0.01
      );
    }
    this.noise(0.06, 0.12, 5000, 2000, "bandpass", 0, 2);
  }
  splinter() {
    for (let i = 0; i < 4; i += 1) {
      this.noise(0.07, 0.16, 2400 - i * 300, 600, "bandpass", i * 0.035, 3);
    }
    this.tone(110, 60, 0.15, "sine", 0.15);
  }
  squelch() {
    this.noise(0.18, 0.25, 900, 200, "lowpass", 0, 1);
    this.tone(180, 60, 0.18, "sine", 0.18);
    this.noise(0.1, 0.12, 3000, 1200, "bandpass", 0.04, 2);
  }
  sheathe() {
    this.noise(0.16, 0.06, 3200, 1400, "bandpass", 0, 3);
    this.tone(900, 1300, 0.05, "square", 0.015, 0.15);
  }
  // the dead: a bone rattle, a hiss as one spots you, a brute's growl, a bat's screech, their swings, the
  // scrape of one clawing up out of a grave, bones clattering down, the knight hurt, a life ember taken
  // the dead: a bone rattle, a hiss as one spots you, a brute's growl, a bat's screech, their swings, the
  // scrape of one clawing up out of a grave, bones clattering down, the knight hurt, a life ember taken
  rattle(intensity = 1) {
    for (let i = 0; i < 6; i += 1) {
      this.noise(
        0.025,
        0.09 * intensity,
        3200 - i * 150,
        1800,
        "bandpass",
        i * 0.045 + Math.random() * 0.02,
        7
      );
    }
    this.tone(420, 300, 0.05, "square", 0.02 * intensity, 0.05);
  }
  hiss() {
    this.noise(0.45, 0.11, 5200, 2600, "highpass", 0, 0.7);
    this.rattle(0.6);
  }
  growl(intensity = 1) {
    this.tone(72, 48, 0.75 * intensity, "sawtooth", 0.11);
    this.tone(108, 70, 0.6 * intensity, "square", 0.04);
    this.noise(0.6 * intensity, 0.12, 380, 120, "lowpass", 0, 2);
  }
  screech(intensity = 1) {
    for (let i = 0; i < 2; i += 1) {
      this.tone(2600, 1500, 0.16, "sawtooth", 0.035 * intensity, i * 0.13);
      this.noise(0.12, 0.05 * intensity, 4200, 2400, "bandpass", i * 0.13, 4);
    }
  }
  foeSwing(heavy: boolean) {
    this.noise(
      heavy ? 0.32 : 0.18,
      0.12,
      heavy ? 240 : 500,
      heavy ? 1100 : 2000,
      "bandpass",
      0,
      1.4
    );
    if (heavy) {
      this.tone(90, 50, 0.3, "sine", 0.12);
    }
  }
  rise() {
    this.noise(1.1, 0.16, 500, 140, "lowpass", 0, 1.2);
    for (let i = 0; i < 5; i += 1) {
      this.noise(0.05, 0.08, 900, 400, "bandpass", 0.25 + i * 0.16, 3);
    }
    this.rattle(0.7);
  }
  clack() {
    this.noise(0.03, 0.06, 2600 + Math.random() * 1500, 1500, "bandpass", 0, 6);
  }
  boneHit(broke: boolean) {
    this.noise(0.06, 0.24, 3400, 1500, "bandpass", 0, 3);
    this.tone(380, 150, 0.08, "square", 0.05);
    if (broke) {
      for (let i = 0; i < 9; i += 1) {
        this.noise(
          0.035,
          0.1,
          2800 + Math.random() * 1600,
          1400,
          "bandpass",
          0.05 + i * 0.05 + Math.random() * 0.04,
          6
        );
      }
      this.tone(160, 60, 0.3, "sine", 0.12);
    }
  }
  slam() {
    this.tone(70, 32, 0.55, "sine", 0.36);
    this.noise(0.5, 0.32, 700, 90, "lowpass", 0, 1);
    this.noise(0.25, 0.14, 2200, 500, "bandpass", 0.03, 1);
  }
  hurt(heavy?: boolean) {
    this.tone(heavy ? 160 : 230, heavy ? 80 : 120, 0.2, "sawtooth", 0.09);
    for (const [freq, i] of [
      [1300, 0],
      [1900, 1],
    ]) {
      this.tone(freq, freq * 0.97, 0.22, "triangle", 0.03, i * 0.02);
    }
    this.noise(0.14, 0.2, 1600, 300, "bandpass", 0, 1);
  }
  fall() {
    this.toll(0.07);
    this.tone(180, 60, 1.4, "triangle", 0.06);
  }
  spell() {
    for (const [freq, i] of [
      [880, 0],
      [1174.7, 1],
      [1568, 2],
      [2093, 3],
      [2637, 4],
    ]) {
      this.bell(freq, 0.03, 1.6, 2.4, 1.4, i * 0.05, this.masterGain);
    }
    this.noise(0.6, 0.06, 800, 6000, "bandpass", 0, 1.2);
  }
  sharkCue() {
    for (let i = 0; i < 4; i += 1) {
      this.tone(62, 48, 0.32, "sawtooth", 0.07, i * 0.42);
    }
  }
  chomp() {
    this.noise(0.12, 0.3, 1200, 200, "lowpass", 0, 1);
    this.tone(140, 60, 0.18, "square", 0.1);
    this.splash(0.8);
  }
  chop() {
    this.tone(210, 120, 0.09, "square", 0.07);
    this.noise(0.08, 0.22, 900, 300, "bandpass", 0, 2);
    this.tone(90, 60, 0.12, "sine", 0.14);
  }
  timber() {
    this.tone(140, 70, 0.9, "sawtooth", 0.04);
    this.tone(105, 60, 0.7, "sawtooth", 0.03, 0.15);
    this.noise(1.0, 0.07, 500, 2200, "bandpass", 0.2, 1.5);
  }
  cloth(intensity = 1) {
    this.noise(
      0.22 * (0.6 + intensity * 0.4),
      0.16 * intensity,
      700,
      160,
      "lowpass",
      0,
      1.2
    );
    this.noise(0.12, 0.06 * intensity, 1800, 600, "bandpass", 0.04, 1);
  }
  emberPull() {
    this.tone(520, 1560, 0.35, "triangle", 0.035);
    this.noise(0.3, 0.05, 1200, 4800, "bandpass", 0, 2);
  }
  heal() {
    for (const [freq, i] of [
      [523.3, 0],
      [659.3, 1],
      [784, 2],
      [1046.5, 3],
    ]) {
      this.bell(freq, 0.04, 1.2, 2.01, 0.8, i * 0.06, this.masterGain);
    }
  }
  fanfare() {
    // every shard found: the bells ring again, in D major for once
    for (const [freq, i] of FANFARE) {
      this.bell(freq, 0.06, 3, 3.5, 2, i * 0.18, this.masterGain);
    }
    for (let i = 0; i < 4; i += 1) {
      setTimeout(() => this.toll(0.09), 1200 + i * 1400);
    }
  }
}
