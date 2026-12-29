/**
 * Original GTA: San Andreas–inspired multi-layer radio sequencer
 * Modeled on the documented AERadioTrackManager architecture:
 * - Separate radio bus with smooth retune static burst
 * - Beat-synced drums (kick/snare/hat), bassline, chord stabs, and lead hook
 * - 100% original Web Audio synthesis (no copyrighted audio assets)
 */

export interface RadioStationSpec {
  id: number;
  name: string;
  tagline: string;
  bpm: number;
  swing: number; // 0..0.18
  bassWave: OscillatorType;
  bassFilterHz: number;
  chordWave: OscillatorType;
  chordFilterHz: number;
  leadWave: OscillatorType;
  leadFilterHz: number;
  kickFreq: number;
  kickGain: number;
  snareGain: number;
  hatGain: number;
  /** 16-step patterns (1 = hit, 0 = rest) */
  kick: number[];
  snare: number[];
  hat: number[];
  /** Hz values (0 = rest) over 16 steps */
  bass: number[];
  lead: number[];
  /** Chord root/3rd/5th sets cycling every 4 steps */
  chords: number[][];
  chordHitSteps: number[];
  radioTalkBurst?: boolean;
}

export const SA_RADIO_STATIONS: RadioStationSpec[] = [
  {
    id: 0,
    name: 'Radio Off',
    tagline: 'Silent Cabin',
    bpm: 120,
    swing: 0,
    bassWave: 'sine',
    bassFilterHz: 200,
    chordWave: 'triangle',
    chordFilterHz: 600,
    leadWave: 'sine',
    leadFilterHz: 900,
    kickFreq: 120,
    kickGain: 0,
    snareGain: 0,
    hatGain: 0,
    kick: [],
    snare: [],
    hat: [],
    bass: [],
    lead: [],
    chords: [],
    chordHitSteps: [],
  },
  {
    id: 1,
    name: 'Highlife Groove',
    tagline: 'Classic Gold Coast Horns & Guitar',
    bpm: 112,
    swing: 0.08,
    bassWave: 'triangle',
    bassFilterHz: 420,
    chordWave: 'triangle',
    chordFilterHz: 1850,
    leadWave: 'sine',
    leadFilterHz: 2400,
    kickFreq: 135,
    kickGain: 0.16,
    snareGain: 0.08,
    hatGain: 0.04,
    kick:  [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1],
    snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
    hat:   [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
    bass:  [130.8, 0, 164.8, 0, 196.0, 0, 146.8, 0, 174.6, 0, 220.0, 0, 196.0, 0, 164.8, 146.8],
    lead:  [523.3, 0, 659.3, 587.3, 0, 523.3, 440.0, 0, 392.0, 0, 523.3, 0, 587.3, 659.3, 523.3, 0],
    chords: [
      [261.6, 329.6, 392.0],
      [293.7, 349.2, 440.0],
      [349.2, 440.0, 523.3],
      [392.0, 493.9, 587.3],
    ],
    chordHitSteps: [2, 6, 10, 14],
  },
  {
    id: 2,
    name: 'Accra Night Bass',
    tagline: 'West Coast G-Funk & Sub Bounce',
    bpm: 94,
    swing: 0.14,
    bassWave: 'sawtooth',
    bassFilterHz: 340,
    chordWave: 'triangle',
    chordFilterHz: 1100,
    leadWave: 'sine',
    leadFilterHz: 2800,
    kickFreq: 115,
    kickGain: 0.24,
    snareGain: 0.11,
    hatGain: 0.045,
    kick:  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    hat:   [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0],
    bass:  [73.4, 0, 0, 73.4, 87.3, 0, 98.0, 0, 65.4, 0, 0, 65.4, 73.4, 0, 82.4, 0],
    lead:  [880.0, 0, 0, 784.0, 698.5, 0, 0, 0, 659.3, 0, 784.0, 0, 880.0, 0, 1046.5, 0],
    chords: [
      [146.8, 174.6, 220.0],
      [146.8, 174.6, 220.0],
      [130.8, 164.8, 196.0],
      [116.5, 146.8, 174.6],
    ],
    chordHitSteps: [0, 8],
  },
  {
    id: 3,
    name: 'Black Star FM',
    tagline: 'Midnight Highway Rock',
    bpm: 126,
    swing: 0.02,
    bassWave: 'sawtooth',
    bassFilterHz: 460,
    chordWave: 'sawtooth',
    chordFilterHz: 1450,
    leadWave: 'sawtooth',
    leadFilterHz: 1900,
    kickFreq: 145,
    kickGain: 0.19,
    snareGain: 0.12,
    hatGain: 0.05,
    kick:  [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    bass:  [110.0, 110.0, 110.0, 0, 130.8, 130.8, 0, 146.8, 146.8, 146.8, 0, 130.8, 98.0, 98.0, 110.0, 0],
    lead:  [440.0, 0, 523.3, 0, 587.3, 0, 523.3, 440.0, 392.0, 0, 440.0, 0, 523.3, 587.3, 659.3, 0],
    chords: [
      [220.0, 329.6, 440.0],
      [261.6, 392.0, 523.3],
      [293.7, 440.0, 587.3],
      [196.0, 293.7, 392.0],
    ],
    chordHitSteps: [0, 4, 8, 12],
  },
  {
    id: 4,
    name: 'Gold Coast Bounce',
    tagline: 'Late-Night House & Funk',
    bpm: 122,
    swing: 0.06,
    bassWave: 'sawtooth',
    bassFilterHz: 390,
    chordWave: 'triangle',
    chordFilterHz: 1700,
    leadWave: 'triangle',
    leadFilterHz: 2500,
    kickFreq: 128,
    kickGain: 0.22,
    snareGain: 0.09,
    hatGain: 0.05,
    kick:  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat:   [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1],
    bass:  [110.0, 0, 110.0, 130.8, 0, 98.0, 110.0, 0, 146.8, 0, 130.8, 0, 98.0, 0, 110.0, 0],
    lead:  [0, 0, 659.3, 0, 0, 587.3, 0, 523.3, 0, 0, 440.0, 0, 523.3, 0, 587.3, 659.3],
    chords: [
      [220.0, 261.6, 329.6, 392.0],
      [174.6, 220.0, 261.6, 329.6],
      [196.0, 246.9, 293.7, 349.2],
      [164.8, 196.0, 246.9, 293.7],
    ],
    chordHitSteps: [2, 6, 10, 14],
  },
  {
    id: 5,
    name: 'Jamestown Drift',
    tagline: 'Midnight Coastal Lounge',
    bpm: 84,
    swing: 0.04,
    bassWave: 'sine',
    bassFilterHz: 260,
    chordWave: 'sine',
    chordFilterHz: 950,
    leadWave: 'triangle',
    leadFilterHz: 1400,
    kickFreq: 105,
    kickGain: 0.12,
    snareGain: 0.05,
    hatGain: 0.025,
    kick:  [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat:   [1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0],
    bass:  [82.4, 0, 0, 0, 98.0, 0, 0, 0, 73.4, 0, 0, 0, 65.4, 0, 73.4, 0],
    lead:  [329.6, 0, 0, 392.0, 0, 0, 440.0, 0, 392.0, 0, 0, 329.6, 0, 293.7, 0, 0],
    chords: [
      [164.8, 196.0, 246.9],
      [196.0, 246.9, 293.7],
      [146.8, 174.6, 220.0],
      [130.8, 164.8, 196.0],
    ],
    chordHitSteps: [0, 8],
    radioTalkBurst: true,
  },
];

export const RADIO_STATION_NAMES: string[] = SA_RADIO_STATIONS.map((s) => s.name);

export class AERadioTrackManager {
  private timer: number | null = null;
  private step = 0;
  private activeStationId = 0;
  private radioGainNode: GainNode | null = null;
  private radioFilterNode: BiquadFilterNode | null = null;

  public attachBus(ctx: AudioContext, dest: AudioNode): void {
    this.radioFilterNode = ctx.createBiquadFilter();
    this.radioFilterNode.type = 'lowpass';
    this.radioFilterNode.frequency.value = 16000;
    this.radioFilterNode.Q.value = 0.6;

    this.radioGainNode = ctx.createGain();
    this.radioGainNode.gain.value = 0.72;

    this.radioFilterNode.connect(this.radioGainNode);
    this.radioGainNode.connect(dest);
  }

  public setMuffled(ctx: AudioContext | null, muffled: boolean): void {
    if (!ctx || !this.radioFilterNode) return;
    this.radioFilterNode.frequency.setTargetAtTime(muffled ? 980 : 16000, ctx.currentTime, 0.08);
  }

  public setDucked(ctx: AudioContext | null, ducked: boolean): void {
    if (!ctx || !this.radioGainNode) return;
    this.radioGainNode.gain.setTargetAtTime(ducked ? 0.28 : 0.72, ctx.currentTime, 0.12);
  }

  public retune(
    stationId: number,
    getCtx: () => AudioContext | null,
    getNoise: () => AudioBuffer | null,
    isAllowed: () => boolean,
    playStatic = true
  ): void {
    const prev = this.activeStationId;
    this.activeStationId = Math.max(0, Math.min(SA_RADIO_STATIONS.length - 1, stationId));
    this.stopTimer();

    const ctx = getCtx();
    const out = this.radioFilterNode;
    if (playStatic && prev !== this.activeStationId && ctx && out && isAllowed()) {
      this.playRetuneStatic(ctx, out, getNoise(), this.activeStationId === 0);
    }

    if (this.activeStationId === 0) return;

    const spec = SA_RADIO_STATIONS[this.activeStationId];
    const stepMs = (60 / spec.bpm / 4) * 1000;

    // Slight smooth fade-in reminiscent of AESmoothFadeThread
    if (ctx && this.radioGainNode) {
      this.radioGainNode.gain.cancelScheduledValues(ctx.currentTime);
      this.radioGainNode.gain.setValueAtTime(0.05, ctx.currentTime);
      this.radioGainNode.gain.setTargetAtTime(0.72, ctx.currentTime + 0.06, 0.16);
    }

    this.timer = window.setInterval(() => {
      const liveCtx = getCtx();
      const liveOut = this.radioFilterNode;
      if (!liveCtx || !liveOut || !isAllowed() || this.activeStationId === 0) return;
      this.scheduleStep(liveCtx, liveOut, getNoise(), spec, this.step % 16, Math.floor(this.step / 16));
      this.step++;
    }, stepMs);
  }

  private playRetuneStatic(
    ctx: AudioContext,
    out: AudioNode,
    noiseBuf: AudioBuffer | null,
    powerOff: boolean
  ): void {
    const now = ctx.currentTime;
    // Brief FM dial sweep/squelch pop
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(powerOff ? 680 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(powerOff ? 180 : 1280, now + 0.09);
    og.gain.setValueAtTime(0.06, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og);
    og.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);

    if (noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(powerOff ? 1800 : 2800, now);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (powerOff ? 0.1 : 0.2));
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(now);
      n.stop(now + (powerOff ? 0.12 : 0.22));
    }
  }

  private scheduleStep(
    ctx: AudioContext,
    out: AudioNode,
    noiseBuf: AudioBuffer | null,
    spec: RadioStationSpec,
    idx: number,
    bar: number
  ): void {
    const swingOffset = idx % 2 === 1 ? spec.swing * 0.08 : 0;
    const t = ctx.currentTime + swingOffset;

    // 1. Kick drum
    if (spec.kick[idx] && spec.kickGain > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(spec.kickFreq, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.12);
      g.gain.setValueAtTime(spec.kickGain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    // 2. Snare / clap
    if (spec.snare[idx] && spec.snareGain > 0 && noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1850;
      hp.Q.value = 0.85;
      const g = ctx.createGain();
      g.gain.setValueAtTime(spec.snareGain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      n.connect(hp);
      hp.connect(g);
      g.connect(out);
      n.start(t);
      n.stop(t + 0.11);
    }

    // 3. Hi-hat
    if (spec.hat[idx] && spec.hatGain > 0 && noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(spec.hatGain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      n.connect(hp);
      hp.connect(g);
      g.connect(out);
      n.start(t);
      n.stop(t + 0.05);
    }

    // 4. Bass synth
    const bassFreq = spec.bass[idx];
    if (bassFreq > 0) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = spec.bassWave;
      osc.frequency.setValueAtTime(bassFreq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(spec.bassFilterHz * 1.4, t);
      lp.frequency.exponentialRampToValueAtTime(spec.bassFilterHz * 0.7, t + 0.16);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    }

    // 5. Chord stabs
    if (spec.chords.length > 0 && spec.chordHitSteps.includes(idx)) {
      const chordIdx = (Math.floor(idx / 4) + bar) % spec.chords.length;
      const chord = spec.chords[chordIdx];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = spec.chordFilterHz;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.032, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      lp.connect(g);
      g.connect(out);
      for (const note of chord) {
        const osc = ctx.createOscillator();
        osc.type = spec.chordWave;
        osc.frequency.setValueAtTime(note, t);
        osc.connect(lp);
        osc.start(t);
        osc.stop(t + 0.3);
      }
    }

    // 6. Lead hook (plays on alternate bars for natural song phrasing)
    const leadFreq = spec.lead[idx];
    if (leadFreq > 0 && bar % 2 === 1) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = spec.leadWave;
      osc.frequency.setValueAtTime(leadFreq, t);
      // subtle G-funk glide on Night Bass
      if (spec.id === 2) {
        osc.frequency.exponentialRampToValueAtTime(leadFreq * 1.015, t + 0.14);
      }
      lp.type = 'lowpass';
      lp.frequency.value = spec.leadFilterHz;
      g.gain.setValueAtTime(0.045, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    }

    // 7. Occasional subtle FM radio crackle on late-night station
    if (spec.radioTalkBurst && idx === 0 && bar % 4 === 3 && noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.03, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      n.connect(bp);
      bp.connect(g);
      g.connect(out);
      n.start(t);
      n.stop(t + 0.24);
    }
  }

  public stopTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public dispose(): void {
    this.stopTimer();
    this.radioGainNode = null;
    this.radioFilterNode = null;
  }
}
