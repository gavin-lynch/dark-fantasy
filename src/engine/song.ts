// The two constructs a score needs, once you notice they were hiding in the
// scheduling code: a struck bell defined by its PARTIALS (a "cracked" bell is
// just inharmonic ratios), and a SONG — a scale of notes, a melody of indices
// over a rhythm — that a SongPlayer walks, striking one note per step.
// The game's music is data here (see game/sfx.ts); this file is the grammar.
import type { Audio } from "./audio.ts";

// one partial of a bell: a ratio of the fundamental and how loud it rings
export interface BellPartial {
  ratio: number;
  gain: number;
}

export interface BellVoice {
  dur: number;
  ratio: number; // the FM modulator's ratio
  index: number; // its depth
}

// strike a bell of `partials` at frequency f
export function strikeBell(
  a: Audio,
  f: number,
  partials: BellPartial[],
  voice: BellVoice,
  vol = 0.06
) {
  for (const p of partials) {
    a.bell(f * p.ratio, vol * p.gain, voice.dur, voice.ratio, voice.index);
  }
}

// a sustained drone: detuned sawtooths through one dark low-pass; the game
// owns the returned nodes and moves them as its weather asks
export function startDrone(
  a: Audio,
  freqs: [number, number][],
  cutoff: number
) {
  if (!(a.ctx && a.music)) {
    return { filter: null, gain: null };
  }
  const filter = a.ctx.createBiquadFilter(),
    gain = a.ctx.createGain();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  filter.Q.value = 2;
  gain.gain.value = 0;
  filter.connect(gain);
  gain.connect(a.music);
  for (const [f, det] of freqs) {
    const o = a.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.detune.value = det;
    o.connect(filter);
    o.start();
  }
  return { filter, gain };
}

export interface Song {
  notes: number[]; // the scale, in Hz
  melody: number[]; // indices into notes, played in order
  rhythm: number[]; // seconds between steps, cycled
  voice: BellVoice & { vol: number };
  echo?: { every: number; div: number; vol: number }; // a low answer every N steps
}

// walks a Song: counts down, strikes the next note, waits again
export class SongPlayer {
  phase = 0;
  timer = 0;

  song: Song;
  private readonly audio: Audio;

  constructor(audio: Audio, song: Song) {
    this.audio = audio;
    this.song = song;
    this.timer = 1.5;
  }

  tick(dt: number) {
    if (!this.audio.ctx) {
      return;
    }
    this.timer -= dt;
    if (this.timer > 0) {
      return;
    }
    const s = this.song,
      f = s.notes[s.melody[this.phase % s.melody.length]];
    this.audio.bell(f, s.voice.vol, s.voice.dur, s.voice.ratio, s.voice.index);
    if (s.echo && this.phase % s.echo.every === 0) {
      this.audio.bell(
        f / s.echo.div,
        s.echo.vol,
        s.voice.dur,
        s.voice.ratio,
        s.voice.index,
        0.02
      );
    }
    this.phase += 1;
    this.timer = s.rhythm[this.phase % s.rhythm.length];
  }
}
