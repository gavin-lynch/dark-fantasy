// The two constructs a score needs, once you notice they were hiding in the
// scheduling code: a struck bell defined by its PARTIALS (a "cracked" bell is
// just inharmonic ratios), and a SONG — a scale of notes, a melody of indices
// over a rhythm — that a SongPlayer walks, striking one note per step.
// The game's music is data here (see apps/dark-fantasy/src/presentation/score.ts); this file is the grammar.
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
  audio: Audio,
  freq: number,
  partials: BellPartial[],
  voice: BellVoice,
  vol = 0.06,
  when = 0
) {
  for (const partial of partials) {
    audio.bell(
      freq * partial.ratio,
      vol * partial.gain,
      voice.dur,
      voice.ratio,
      voice.index,
      when
    );
  }
}

export interface NoiseFilter {
  type: BiquadFilterType;
  freq: number;
  Q?: number;
}

// a bed of looped noise through a chain of filters, silent until the game
// moves its gain (a sea, a wind); the game owns the returned nodes
export function startNoiseBed(
  audio: Audio,
  filters: NoiseFilter[],
  rate?: number
) {
  const { ctx, masterGain } = audio;
  if (!(ctx && masterGain)) {
    return null;
  }
  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuf;
  src.loop = true;
  if (rate !== undefined) {
    src.playbackRate.value = rate;
  }
  const chain = filters.map(({ type, freq, Q }) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    if (Q !== undefined) {
      filter.Q.value = Q;
    }
    filter.frequency.value = freq;
    return filter;
  });
  const gain = ctx.createGain();
  gain.gain.value = 0;
  let tail: AudioNode = src;
  for (const node of [...chain, gain]) {
    tail.connect(node);
    tail = node;
  }
  gain.connect(masterGain);
  src.start();
  return { src, filters: chain, gain };
}

// a sustained drone: detuned sawtooths through one dark low-pass; the game
// owns the returned nodes and moves them as its weather asks
export function startDrone(
  audio: Audio,
  freqs: [number, number][],
  cutoff: number
) {
  if (!(audio.ctx && audio.music)) {
    return { filter: null, gain: null };
  }
  const filter = audio.ctx.createBiquadFilter(),
    gain = audio.ctx.createGain();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  filter.Q.value = 2;
  gain.gain.value = 0;
  filter.connect(gain);
  gain.connect(audio.music);
  for (const [freq, det] of freqs) {
    const osc = audio.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    osc.detune.value = det;
    osc.connect(filter);
    osc.start();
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
    const { song } = this,
      freq = song.notes[song.melody[this.phase % song.melody.length]];
    this.audio.bell(
      freq,
      song.voice.vol,
      song.voice.dur,
      song.voice.ratio,
      song.voice.index
    );
    if (song.echo && this.phase % song.echo.every === 0) {
      this.audio.bell(
        freq / song.echo.div,
        song.echo.vol,
        song.voice.dur,
        song.voice.ratio,
        song.voice.index,
        0.02
      );
    }
    this.phase += 1;
    this.timer = song.rhythm[this.phase % song.rhythm.length];
  }
}
