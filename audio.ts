// Sound: short synthesised effects (jump, land, steps, shards, splash, text blips, fanfare), wind and water,
// crows near the keep, and the score: all made here with WebAudio. The score is a slow minor drone with a bell
// melody over it and, every so often, a cracked bell tolling somewhere up at the keep.
export class Sfx {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  ambK: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cawT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  ctx: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dawn: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  droneF: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  droneG: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  muffle: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  music: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  musicOn: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  noiseBuf: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  noteT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  on: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  out: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  seaGain: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  step8: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  tollT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  windF: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  windGain: any;

  // ambK: how loud the sea and wind beds are. main.js lowers it on a touch screen: a phone's small speaker can't play the
  // low drone, so the noise beds were the loudest thing it played (they came across as static)
  constructor() {
    this.ctx = null;
    this.on = true;
    this.music = null;
    this.musicOn = true;
    this.ambK = 1;
  }
  start() {
    if (this.ctx) {
      return this.wake();
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) {
      return;
    }
    // iPhones count a page's WebAudio as "ambient" sound, which the ring/silent switch mutes; a game's sound is playback
    // (Safari 16.4 and later; older ones keep the default)
    try {
      if (navigator.audioSession) {
        navigator.audioSession.type = "playback";
      }
    } catch {
      /* not supported */
    }
    this.ctx = new C();
    this.wake();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.9;
    this.muffle = this.ctx.createBiquadFilter();
    this.muffle.type = "lowpass";
    this.muffle.frequency.value = 20_000;
    this.out.connect(this.muffle);
    this.muffle.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2,
      buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      d[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    // the sea: noise through two low-passes (a steep slope: a soft rumble that swells and falls, not a hiss)
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    const lp2 = this.ctx.createBiquadFilter();
    lp2.type = "lowpass";
    lp2.frequency.value = 420;
    this.seaGain = this.ctx.createGain();
    this.seaGain.gain.value = 0;
    src.connect(lp);
    lp.connect(lp2);
    lp2.connect(this.seaGain);
    this.seaGain.connect(this.out);
    src.start();
    // wind: noise through a moving band-pass, swelling and dying
    const ws = this.ctx.createBufferSource();
    ws.buffer = buf;
    ws.loop = true;
    ws.playbackRate.value = 0.7;
    this.windF = this.ctx.createBiquadFilter();
    this.windF.type = "bandpass";
    this.windF.Q.value = 1.4;
    this.windF.frequency.value = 420;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    ws.connect(this.windF);
    this.windF.connect(this.windGain);
    this.windGain.connect(this.out);
    ws.start();
    // the score's bus, and its drone: D and A, detuned, through a dark low-pass
    this.music = this.ctx.createGain();
    this.music.gain.value = this.musicOn ? 1 : 0;
    this.music.connect(this.out);
    this.droneF = this.ctx.createBiquadFilter();
    this.droneF.type = "lowpass";
    this.droneF.frequency.value = 260;
    this.droneF.Q.value = 2;
    this.droneG = this.ctx.createGain();
    this.droneG.gain.value = 0.0;
    this.droneF.connect(this.droneG);
    this.droneG.connect(this.music);
    // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
    for (const [f, d] of [
      [73.4, -6],
      [73.4, 5],
      [110, 3],
      [146.8, -4],
    ]) {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      o.detune.value = d;
      o.connect(this.droneF);
      o.start();
    }
    this.noteT = 1.5;
    this.tollT = 6;
    this.cawT = 3;
    this.step8 = 0;
  }
  // a phone suspends a page's sound when another app takes over (a call, switching apps, the screen locking), and only
  // lets it start again inside a touch or a key press: main.js calls this on every one
  wake() {
    if (this.ctx && this.ctx.state !== "running") {
      // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
      this.ctx.resume().catch(() => {});
    }
  }
  toggleMusic() {
    this.musicOn = !this.musicOn;
    if (this.music) {
      this.music.gain.setTargetAtTime(
        this.musicOn ? 1 : 0,
        this.ctx.currentTime,
        0.3
      );
    }
    return this.musicOn;
  }
  // an FM bell: a sine carrier with a decaying modulator (bright at the strike, then pure)
  bell(
    f,
    vol = 0.05,
    dur = 3,
    ratio = 3.5,
    index = 2.5,
    when = 0,
    bus = this.music
  ) {
    if (!this.ctx) {
      return;
    }
    const t = this.ctx.currentTime + when,
      c = this.ctx.createOscillator(),
      m = this.ctx.createOscillator(),
      mg = this.ctx.createGain(),
      g = this.ctx.createGain();
    c.frequency.value = f;
    m.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * index, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    m.connect(mg);
    mg.connect(c.frequency);
    c.connect(g);
    g.connect(bus);
    c.start(t);
    m.start(t);
    c.stop(t + dur + 0.05);
    m.stop(t + dur + 0.05);
  }
  // the cracked bell at the keep: inharmonic partials, long and low
  toll(vol = 0.06) {
    for (const [k, v] of [
      [1, 1],
      [2.02, 0.5],
      [2.74, 0.45],
      [3.93, 0.3],
      [5.38, 0.2],
    ]) {
      this.bell(98 * k, vol * v, 7, 1.41, 0.6);
    }
  }
  caw() {
    for (let i = 0; i < 2; i += 1) {
      this.noise(0.16, 0.05, 1500, 700, "bandpass", i * 0.24, 6);
      this.tone(620, 380, 0.15, "sawtooth", 0.012, i * 0.24);
    }
  }
  // called every step: schedule the score, move the wind, the odd crow near the keep
  tick(dt, t, keepDist = 99) {
    if (!this.ctx) {
      return;
    }
    if (this.droneG) {
      this.droneG.gain.value = 0.022 + 0.01 * Math.sin(t * 0.21);
    }
    if (this.droneF) {
      this.droneF.frequency.value = 220 + 90 * (0.5 + 0.5 * Math.sin(t * 0.13));
    }
    if (this.windGain) {
      this.windGain.gain.value =
        this.ambK *
        (0.024 +
          0.022 * Math.max(0, Math.sin(t * 0.31) * Math.sin(t * 0.11 + 2)));
      this.windF.frequency.value = 300 + 220 * (0.5 + 0.5 * Math.sin(t * 0.23));
    }
    this.noteT -= dt;
    if (this.noteT < 0) {
      // a slow phrase in D minor: mostly steps, a fall to the low A now and then
      // after the finale the same phrase comes back in D major
      const scale = this.dawn
          ? [293.7, 370.0, 392.0, 440.0, 554.4, 587.3, 493.9, 220.0]
          : [293.7, 349.2, 392.0, 440.0, 523.3, 587.3, 466.2, 220.0],
        phrase = [0, 2, 3, 1, 0, 4, 3, 6, 5, 3, 2, 7];
      // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
      const f = scale[phrase[((this.step8 += 1) - 1) % phrase.length]];
      this.bell(f, 0.032, 3.6);
      if (this.step8 % 3 === 0) {
        this.bell(f / 2, 0.02, 4.5, 2.0, 1.2, 0.02);
      }
      this.noteT = [2.4, 2.4, 3.6, 4.8][this.step8 % 4];
    }
    this.tollT -= dt;
    if (this.tollT < 0) {
      this.tollT = 24 + Math.random() * 10;
      this.toll(keepDist < 50 ? 0.08 : 0.045);
    }
    this.cawT -= dt;
    if (this.cawT < 0) {
      this.cawT = 4 + Math.random() * 9;
      if (keepDist < 60) {
        this.caw();
      }
    }
  }
  sea(near, t) {
    if (this.seaGain) {
      this.seaGain.gain.value =
        this.ambK *
        (0.008 + 0.036 * near) *
        (0.65 + 0.35 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1));
    }
  }
  tone(f0, f1, dur, type = "square", vol = 0.1, when = 0) {
    if (!this.ctx) {
      return;
    }
    const t = this.ctx.currentTime + when,
      o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g);
    g.connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  noise(dur, vol, f0, f1, type = "lowpass", when = 0, q = 1) {
    if (!this.ctx) {
      return;
    }
    const t = this.ctx.currentTime + when,
      s = this.ctx.createBufferSource(),
      f = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain();
    s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.5 + Math.random();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }
  jump() {
    this.tone(300, 620, 0.13, "square", 0.06);
    this.tone(150, 310, 0.1, "triangle", 0.08);
  }
  land(k = 0.5) {
    this.noise(0.09, 0.22 * k, 900, 220);
    this.tone(110, 60, 0.08, "sine", 0.18 * k);
  }
  step(kind) {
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
  gem(n = 0) {
    // a soul shard: a falling minor arpeggio of glassy bells
    const base = [587.3, 523.3, 698.5, 659.3][n % 4];
    // biome-ignore lint/suspicious/useIterableCallbackReturn: pre-existing game code; clean up incrementally
    [2, 1.5, 1.2, 1].forEach((m, i) =>
      this.bell(base * m, 0.05, 1.4, 3.01, 1.2, i * 0.07, this.out)
    );
    this.tone(base * 4, base * 4, 0.2, "triangle", 0.02, 0.02);
  }
  splash(k = 1) {
    this.noise(0.6, 0.32 * k, 3000, 300, "bandpass", 0, 0.8);
    this.noise(0.25, 0.25 * k, 900, 120);
  }
  underwater(on) {
    if (this.muffle) {
      this.muffle.frequency.setTargetAtTime(
        on ? 520 : 20_000,
        this.ctx.currentTime,
        0.08
      );
    }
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
  thud(k = 0.5, kind = "crate") {
    // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
    const f = kind === "barrel" ? 140 : kind === "hit" ? 200 : 110;
    this.tone(f, f * 0.5, 0.12, "sine", 0.22 * k);
    this.noise(0.08, 0.16 * k, kind === "barrel" ? 600 : 1200, 200);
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
  plop(k = 0.5) {
    this.noise(0.25, 0.18 * k, 1800, 300, "bandpass", 0, 1.2);
    this.tone(500, 180, 0.12, "sine", 0.1 * k);
  }
  dash() {
    this.noise(0.18, 0.14, 600, 2400, "bandpass", 0, 0.8);
    this.tone(180, 360, 0.15, "triangle", 0.08);
  }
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
  slashHit(kind, broke) {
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
    // biome-ignore lint/suspicious/useIterableCallbackReturn: pre-existing game code; clean up incrementally
    [1720, 2580, 3460].forEach((f, i) =>
      this.tone(f, f * 0.98, 0.35 - i * 0.08, "triangle", 0.045 - i * 0.01)
    );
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
  rattle(k = 1) {
    for (let i = 0; i < 6; i += 1) {
      this.noise(
        0.025,
        0.09 * k,
        3200 - i * 150,
        1800,
        "bandpass",
        i * 0.045 + Math.random() * 0.02,
        7
      );
    }
    this.tone(420, 300, 0.05, "square", 0.02 * k, 0.05);
  }
  hiss() {
    this.noise(0.45, 0.11, 5200, 2600, "highpass", 0, 0.7);
    this.rattle(0.6);
  }
  growl(k = 1) {
    this.tone(72, 48, 0.75 * k, "sawtooth", 0.11);
    this.tone(108, 70, 0.6 * k, "square", 0.04);
    this.noise(0.6 * k, 0.12, 380, 120, "lowpass", 0, 2);
  }
  screech(k = 1) {
    for (let i = 0; i < 2; i += 1) {
      this.tone(2600, 1500, 0.16, "sawtooth", 0.035 * k, i * 0.13);
      this.noise(0.12, 0.05 * k, 4200, 2400, "bandpass", i * 0.13, 4);
    }
  }
  foeSwing(heavy) {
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
  boneHit(broke) {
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
  hurt(heavy) {
    this.tone(heavy ? 160 : 230, heavy ? 80 : 120, 0.2, "sawtooth", 0.09);
    // biome-ignore lint/suspicious/useIterableCallbackReturn: pre-existing game code; clean up incrementally
    [1300, 1900].forEach((f, i) =>
      this.tone(f, f * 0.97, 0.22, "triangle", 0.03, i * 0.02)
    );
    this.noise(0.14, 0.2, 1600, 300, "bandpass", 0, 1);
  }
  fall() {
    this.toll(0.07);
    this.tone(180, 60, 1.4, "triangle", 0.06);
  }
  spell() {
    // biome-ignore lint/suspicious/useIterableCallbackReturn: pre-existing game code; clean up incrementally
    [880, 1174.7, 1568, 2093, 2637].forEach((f, i) =>
      this.bell(f, 0.03, 1.6, 2.4, 1.4, i * 0.05, this.out)
    );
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
  cloth(k = 1) {
    this.noise(0.22 * (0.6 + k * 0.4), 0.16 * k, 700, 160, "lowpass", 0, 1.2);
    this.noise(0.12, 0.06 * k, 1800, 600, "bandpass", 0.04, 1);
  }
  emberPull() {
    this.tone(520, 1560, 0.35, "triangle", 0.035);
    this.noise(0.3, 0.05, 1200, 4800, "bandpass", 0, 2);
  }
  heal() {
    // biome-ignore lint/suspicious/useIterableCallbackReturn: pre-existing game code; clean up incrementally
    [523.3, 659.3, 784, 1046.5].forEach((f, i) =>
      this.bell(f, 0.04, 1.2, 2.01, 0.8, i * 0.06, this.out)
    );
  }
  blip() {
    this.tone(820, 820, 0.025, "square", 0.025);
  }
  select() {
    this.tone(660, 990, 0.07, "square", 0.05);
    this.tone(990, 1320, 0.08, "square", 0.04, 0.07);
  }
  fanfare() {
    // every shard found: the bells ring again, in D major for once
    // biome-ignore lint/suspicious/useIterableCallbackReturn: pre-existing game code; clean up incrementally
    [293.7, 370, 440, 587.3, 740, 880].forEach((f, i) =>
      this.bell(f, 0.06, 3, 3.5, 2, i * 0.18, this.out)
    );
    for (let i = 0; i < 4; i += 1) {
      setTimeout(() => this.toll(0.09), 1200 + i * 1400);
    }
  }
}
