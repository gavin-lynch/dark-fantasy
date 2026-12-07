// Sound plumbing, not sound design: the WebAudio context, the buses (master,
// an underwater muffle, a music bus), the noise buffer, and the synthesis
// primitives — an FM bell, a swept tone, a swept noise burst, UI blips — plus
// the two constructs games keep growing by hand: a struck-bell voice defined
// by its partials, and a SongPlayer that walks a melody of notes over a
// rhythm. WHAT anything sounds like — the score, the world's wind and sea,
// every effect — is content (see game/sfx.ts).

// start() builds the whole graph at once, so once ctx exists every node does
function started<T>(node: T | null): T {
  if (node === null) {
    throw new Error("audio graph used before start()");
  }
  return node;
}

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
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) {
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
    this.ctx = new AudioContextCtor();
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
      samples = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      samples[i] = Math.random() * 2 - 1;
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
        started(this.ctx).currentTime,
        0.3
      );
    }
    return this.musicOn;
  }
  // an FM bell: a sine carrier with a decaying modulator (bright at the strike, then pure)
  // an FM bell: a sine carrier with a decaying modulator (bright at the strike, then pure)
  bell(
    freq: number,
    vol = 0.05,
    dur = 3,
    ratio = 3.5,
    index = 2.5,
    when = 0,
    bus: AudioNode | null = this.music
  ) {
    if (!this.ctx) {
      return;
    }
    const startT = this.ctx.currentTime + when,
      carrier = this.ctx.createOscillator(),
      modulator = this.ctx.createOscillator(),
      modGain = this.ctx.createGain(),
      outGain = this.ctx.createGain();
    carrier.frequency.value = freq;
    modulator.frequency.value = freq * ratio;
    modGain.gain.setValueAtTime(freq * index, startT);
    modGain.gain.exponentialRampToValueAtTime(freq * 0.05, startT + dur * 0.6);
    outGain.gain.setValueAtTime(0.0001, startT);
    outGain.gain.exponentialRampToValueAtTime(vol, startT + 0.01);
    outGain.gain.exponentialRampToValueAtTime(0.0001, startT + dur);
    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(outGain);
    outGain.connect(started(bus));
    carrier.start(startT);
    modulator.start(startT);
    carrier.stop(startT + dur + 0.05);
    modulator.stop(startT + dur + 0.05);
  }
  // the cracked bell at the keep: inharmonic partials, long and low
  tone(
    startFreq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType = "square",
    vol = 0.1,
    when = 0
  ) {
    if (!this.ctx) {
      return;
    }
    const startT = this.ctx.currentTime + when,
      osc = this.ctx.createOscillator(),
      outGain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startT);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startT + dur
    );
    outGain.gain.setValueAtTime(vol, startT);
    outGain.gain.exponentialRampToValueAtTime(0.0005, startT + dur);
    osc.connect(outGain);
    outGain.connect(started(this.masterGain));
    osc.start(startT);
    osc.stop(startT + dur + 0.02);
  }
  noise(
    dur: number,
    vol: number,
    startFreq: number,
    endFreq: number,
    type: BiquadFilterType = "lowpass",
    when = 0,
    q = 1
  ) {
    if (!this.ctx) {
      return;
    }
    const startT = this.ctx.currentTime + when,
      source = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      outGain = this.ctx.createGain();
    source.buffer = this.noiseBuf;
    source.playbackRate.value = 0.5 + Math.random();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(startFreq, startT);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(30, endFreq),
      startT + dur
    );
    outGain.gain.setValueAtTime(vol, startT);
    outGain.gain.exponentialRampToValueAtTime(0.0005, startT + dur);
    source.connect(filter);
    filter.connect(outGain);
    outGain.connect(started(this.masterGain));
    source.start(startT, Math.random());
    source.stop(startT + dur + 0.02);
  }
  underwater(submerged: boolean) {
    if (this.muffle) {
      this.muffle.frequency.setTargetAtTime(
        submerged ? 520 : 20_000,
        started(this.ctx).currentTime,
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
