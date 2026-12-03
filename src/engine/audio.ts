// Sound plumbing, not sound design: the WebAudio context, the buses (master,
// an underwater muffle, a music bus), the noise buffer, and the synthesis
// primitives — an FM bell, a swept tone, a swept noise burst, UI blips — plus
// the two constructs games keep growing by hand: a struck-bell voice defined
// by its partials, and a SongPlayer that walks a melody of notes over a
// rhythm. WHAT anything sounds like — the score, the world's wind and sea,
// every effect — is content (see game/sfx.ts).
export class Audio {
  ctx: AudioContext | null;
  muffle: BiquadFilterNode | null;
  music: GainNode | null;
  musicOn: boolean;
  noiseBuf: AudioBuffer | null;
  on: boolean;
  masterGain: GainNode | null;
  ambientGain: number;

  constructor() {
    this.ctx = null;
    this.on = true;
    this.music = null;
    this.musicOn = true;
    this.ambientGain = 1;
    this.muffle = null;
    this.noiseBuf = null;
    this.masterGain = null;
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
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.9;
    this.muffle = this.ctx.createBiquadFilter();
    this.muffle.type = "lowpass";
    this.muffle.frequency.value = 20_000;
    this.masterGain.connect(this.muffle);
    this.muffle.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2,
      buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      d[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    // the music bus, on top of the master
    this.music = this.ctx.createGain();
    this.music.gain.value = this.musicOn ? 1 : 0;
    this.music.connect(this.masterGain);
  }
  // a phone suspends a page's sound when another app takes over (a call, switching apps, the screen locking), and only
  // lets it start again inside a touch or a key press: main.js calls this on every one
  wake() {
    if (this.ctx && this.ctx.state !== "running") {
      this.ctx.resume().catch(() => {
        /* no-op */
      });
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
  tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType = "square",
    vol = 0.1,
    when = 0
  ) {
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
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  noise(
    dur: number,
    vol: number,
    f0: number,
    f1: number,
    type: BiquadFilterType = "lowpass",
    when = 0,
    q = 1
  ) {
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
    g.connect(this.masterGain);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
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
  blip() {
    this.tone(820, 820, 0.025, "square", 0.025);
  }
  select() {
    this.tone(660, 990, 0.07, "square", 0.05);
    this.tone(990, 1320, 0.08, "square", 0.04, 0.07);
  }
}
