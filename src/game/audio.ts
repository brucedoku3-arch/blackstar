import { AERadioTrackManager } from './saRadioTracks';

export type VehicleAudioKind = 'car' | 'heli' | 'plane' | 'bmx';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sirenBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;

  // AEVehicleAudioEntity nodes (dual oscillator RPM + filter + LFO rotor chop + NOS hiss)
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private rotorLfoGain: GainNode | null = null;
  private nosSource: AudioBufferSourceNode | null = null;
  private nosGain: GainNode | null = null;
  private engineAudioKind: VehicleAudioKind = 'car';

  // Distance-attenuated Police Siren loop
  private sirenOsc: OscillatorNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private sirenLfoGain: GainNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;

  // AEAmbienceTrackManager (city hum / ocean waves / underwater muffle)
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceGain: GainNode | null = null;
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanFilter: BiquadFilterNode | null = null;
  private oceanGain: GainNode | null = null;
  private scannerStaticSource: AudioBufferSourceNode | null = null;
  private explosionDuckTimer: number | null = null;
  private explosionDuckGeneration = 0;
  private explosionDucked = false;
  private voiceDucked = false;
  private paused = false;
  private readonly voiceCadenceSources = new Set<OscillatorNode>();

  // AERadioTrackManager
  private radio = new AERadioTrackManager();
  private activeRadio = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('kestrel_muted');
      if (saved === '1') this.muted = true;
    } catch {
      // ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    try {
      localStorage.setItem('kestrel_muted', m ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.48, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // AEAudioHardware: master limiter/compressor prevents clipping under heavy combat + sirens
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.48;

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 18000;
      this.filterNode.Q.value = 0.7;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.value = 0.55;

      this.sirenBus = this.ctx.createGain();
      this.sirenBus.gain.value = 0.42;

      this.sfxBus.connect(this.filterNode);
      this.filterNode.connect(this.compressor);
      this.sirenBus.connect(this.compressor);
      this.ambienceBus.connect(this.compressor);
      this.radio.attachBus(this.ctx, this.compressor);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-build 1.5s white noise buffer for shots, footsteps, crashes, static
      const length = Math.floor(this.ctx.sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      // Pre-build 2s pink-ish noise buffer for ocean surf & warm city ambience
      const pLen = Math.floor(this.ctx.sampleRate * 2.0);
      const pBuf = this.ctx.createBuffer(1, pLen, this.ctx.sampleRate);
      const pData = pBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < pLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        pData[i] = (b0 + b1 + b2 + white * 0.018) * 1.4;
      }
      this.pinkNoiseBuffer = pBuf;

      this.unlocked = true;
    } catch {
      // audio unavailable
    }
  }

  public setSlowMo(active: boolean): void {
    if (!this.ctx || !this.filterNode) return;
    const now = this.ctx.currentTime;
    const targetFreq = active ? 1350 : 18000;
    this.filterNode.frequency.cancelScheduledValues(now);
    this.filterNode.frequency.setTargetAtTime(targetFreq, now, active ? 0.06 : 0.14);
    this.radio.setMuffled(this.ctx, active);
  }

  private syncRadioDucking(): void {
    if (!this.ctx) return;
    this.radio.setDucked(this.ctx, this.paused || this.voiceDucked || this.explosionDucked);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.explosionDucked = false;
      // Invalidate even a callback that was already queued before clearTimeout.
      this.explosionDuckGeneration += 1;
      if (this.explosionDuckTimer !== null) {
        window.clearTimeout(this.explosionDuckTimer);
        this.explosionDuckTimer = null;
      }
    }
    if (!this.ctx) return;
    this.syncRadioDucking();
    this.radio.setMuffled(this.ctx, paused);
    if (this.sirenGain) {
      this.sirenGain.gain.setTargetAtTime(paused ? 0 : this.sirenGain.gain.value, this.ctx.currentTime, 0.08);
    }
    if (this.ambienceGain && paused) {
      this.ambienceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    if (this.oceanGain && paused) {
      this.oceanGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  /** Smoothly ducks radio, siren & ambience whenever a character or police scanner speaks */
  public setVoiceDucking(active: boolean): void {
    this.voiceDucked = active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.syncRadioDucking();
    if (this.sirenBus) {
      this.sirenBus.gain.setTargetAtTime(active ? 0.14 : 0.42, now, active ? 0.05 : 0.25);
    }
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(active ? 0.22 : 0.55, now, active ? 0.05 : 0.25);
    }
  }

  /**
   * Guaranteed-audible Web Audio vocal formant cadence fallback.
   * Plays expressive syllable-timed speech bursts when browser speechSynthesis
   * has no OS voice installed or is muted inside a sandboxed iframe.
   */
  public playVoiceCadence(text: string, pitch = 1.0, isRadio = false): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const words = text.split(/\s+/).filter(Boolean).slice(0, 7);
    const baseHz = Math.max(105, Math.min(280, (isRadio ? 132 : 168) * pitch));
    let t = now + 0.02;

    for (let i = 0; i < words.length; i++) {
      const wLen = Math.min(7, words[i].length);
      const dur = 0.085 + wLen * 0.024;
      const osc = this.ctx.createOscillator();
      const formant1 = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = isRadio ? 'sawtooth' : 'triangle';
      const intonation = i === words.length - 1 && text.endsWith('?') ? 1.18 : 1.0 + (Math.sin(i * 1.9) * 0.11);
      osc.frequency.setValueAtTime(baseHz * intonation, t);
      osc.frequency.exponentialRampToValueAtTime(baseHz * intonation * (0.86 + (i % 2) * 0.2), t + dur);

      formant1.type = 'bandpass';
      const vowels = [580, 740, 920, 480, 680];
      formant1.frequency.setValueAtTime(isRadio ? 1350 : vowels[(wLen + i) % vowels.length], t);
      formant1.Q.value = isRadio ? 2.4 : 2.1;

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isRadio ? 0.13 : 0.2, t + 0.022);
      g.gain.setValueAtTime(isRadio ? 0.11 : 0.17, t + dur * 0.65);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(formant1);
      formant1.connect(g);
      g.connect(out);
      this.voiceCadenceSources.add(osc);
      osc.onended = () => this.voiceCadenceSources.delete(osc);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      t += dur + (/[.,!?]$/.test(words[i]) ? 0.095 : 0.04);
    }
  }

  private getOutput(): AudioNode | null {
    if (this.muted || !this.ctx || !this.filterNode || this.ctx.state !== 'running') return null;
    return this.sfxBus ?? this.filterNode;
  }

  public playShot(slowMo: boolean): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pitchScale = slowMo ? 0.58 : 1.0;

    // Punchy low body thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pitchScale, now + 0.11 / pitchScale);
    oscGain.gain.setValueAtTime(0.55, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13 / pitchScale);
    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15 / pitchScale);

    // Rail crack transient
    const crack = this.ctx.createOscillator();
    const crackGain = this.ctx.createGain();
    crack.type = 'sawtooth';
    crack.frequency.setValueAtTime((920 + Math.random() * 140) * pitchScale, now);
    crack.frequency.exponentialRampToValueAtTime(160 * pitchScale, now + 0.06 / pitchScale);
    crackGain.gain.setValueAtTime(0.18, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07 / pitchScale);
    crack.connect(crackGain);
    crackGain.connect(out);
    crack.start(now);
    crack.stop(now + 0.08 / pitchScale);

    // Filtered noise burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900 * pitchScale;
    band.Q.value = 0.9;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12 / pitchScale);
    noise.connect(band);
    band.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.14 / pitchScale);
  }

  public playShotgun(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    sg.gain.setValueAtTime(0.68, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.26);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.28);
  }

  public playWeaponSwitch(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.055);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCrateBreak(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(160, now + 0.18);
    bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(bp);
    bp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  public playReload(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.24, 0.42].forEach((offset, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      const f = i === 0 ? 320 : i === 1 ? 520 : 760;
      osc.frequency.setValueAtTime(f, now + offset);
      osc.frequency.exponentialRampToValueAtTime(f * 0.7, now + offset + 0.05);
      g.gain.setValueAtTime(0.1, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(g);
      g.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  public playSmg(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340 + Math.random() * 55, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.065);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.075);
  }

  public playSniper(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(280, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.34);
    sg.gain.setValueAtTime(0.7, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.4);
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.32);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.62, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.38);
  }

  public playRocketLaunch(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.55);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.58, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.6);
  }

  public playExplosion(distanceMeters = 12): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const proximity = Math.max(0.18, Math.min(1.0, 1 - distanceMeters / 115));
    const cutoffStart = 460 + proximity * proximity * 2400;

    // Deep concussive sub-drop
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.65);
    sg.gain.setValueAtTime(0.84 * proximity, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sub.connect(sg);
    sg.connect(this.masterGain ?? out);
    sub.start(now);
    sub.stop(now + 0.74);

    // Distance-filtered blast wave
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoffStart, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.7);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.7 * proximity, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.76);

    // Brief San Andreas-style mixer ducking & pressure-wave muffle on close blasts
    if (proximity > 0.35 && this.filterNode) {
      const muffleHz = 1400 + (1 - proximity) * 3200;
      this.filterNode.frequency.cancelScheduledValues(now);
      this.filterNode.frequency.setValueAtTime(muffleHz, now);
      this.filterNode.frequency.setTargetAtTime(18000, now + 0.14, 0.32);
      if (this.explosionDuckTimer !== null) window.clearTimeout(this.explosionDuckTimer);
      const generation = ++this.explosionDuckGeneration;
      this.explosionDucked = true;
      this.syncRadioDucking();
      const timer = window.setTimeout(() => {
        if (generation !== this.explosionDuckGeneration) return;
        this.explosionDuckTimer = null;
        this.explosionDucked = false;
        this.syncRadioDucking();
      }, 820);
      this.explosionDuckTimer = timer;
    }
  }

  /** Stop speech-adjacent audio when leaving gameplay or shutting down. */
  public stopVoiceAudio(): void {
    if (this.scannerStaticSource) {
      try { this.scannerStaticSource.stop(); } catch { /* already stopped */ }
      this.scannerStaticSource = null;
    }
    for (const source of this.voiceCadenceSources) {
      try { source.stop(); } catch { /* already stopped */ }
    }
    this.voiceCadenceSources.clear();
    this.setVoiceDucking(false);
  }

  /** Plays a soft filtered police radio static crackle bed behind stitched scanner callouts */
  public playScannerStaticBed(durationSec = 4.2): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    if (this.scannerStaticSource) {
      try { this.scannerStaticSource.stop(); } catch { /* already stopped */ }
      this.scannerStaticSource = null;
    }
    this.playPoliceRadioSquelch();
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    this.scannerStaticSource = n;
    n.onended = () => {
      if (this.scannerStaticSource === n) this.scannerStaticSource = null;
    };
    n.buffer = this.noiseBuffer;
    n.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1950;
    bp.Q.value = 1.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.08);
    g.gain.setValueAtTime(0.03, now + Math.max(0.2, durationSec - 0.18));
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    n.connect(bp);
    bp.connect(g);
    g.connect(out);
    n.start(now);
    n.stop(now + durationSec + 0.05);
  }

  public playGrenadePin(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.08);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBatSwing(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.19);
  }

  public playTirePop(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.18);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.36, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  public playDryFire(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1800, now);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playHit(kill: boolean, flipKill: boolean): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Crisp metallic tick
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kill ? (flipKill ? 1480 : 1120) : 760, now);
    osc.frequency.exponentialRampToValueAtTime(kill ? 420 : 280, now + (kill ? 0.16 : 0.06));
    g.gain.setValueAtTime(kill ? 0.34 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (kill ? 0.18 : 0.07));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.2);

    if (kill) {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(flipKill ? 180 : 140, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.26);
      sg.gain.setValueAtTime(0.45, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      sub.connect(sg);
      sg.connect(out);
      sub.start(now);
      sub.stop(now + 0.3);
    }
  }

  public playJump(isDouble: boolean): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isDouble ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isDouble ? 240 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(isDouble ? 620 : 340, now + 0.16);
    g.gain.setValueAtTime(isDouble ? 0.15 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.2);

    if (isDouble) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.2);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      noise.start(now);
      noise.stop(now + 0.24);
    }
  }

  public playLand(intensity: number): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.4, Math.max(0.08, intensity * 0.28));

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    noise.connect(lp);
    lp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.12);
  }

  public playFootstep(sprint = false, surface: string = 'asphalt'): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    let baseFreq = 420;
    let q = 1.25;
    let vol = sprint ? 0.13 : 0.08;
    let dur = sprint ? 0.07 : 0.055;
    if (surface === 'sand') {
      baseFreq = 780;
      q = 0.65;
      vol = sprint ? 0.15 : 0.095;
      dur = 0.1;
    } else if (surface === 'grass' || surface === 'dirt') {
      baseFreq = 610;
      q = 0.85;
      vol = sprint ? 0.12 : 0.075;
      dur = 0.085;
    } else if (surface === 'water') {
      baseFreq = 1150;
      q = 0.9;
      vol = sprint ? 0.2 : 0.13;
      dur = 0.13;
    }
    bp.frequency.value = baseFreq + (sprint ? 110 : 0) + Math.random() * 140;
    bp.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + dur + 0.01);
  }

  public playWaterSplash(intensity = 0.6): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.36);
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.42, 0.18 + intensity * 0.24), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    n.connect(bp);
    bp.connect(g);
    g.connect(out);
    n.start(now);
    n.stop(now + 0.45);
  }

  public playCarDoor(entering: boolean): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Heavy door latch clunk
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(entering ? 150 : 120, now + (entering ? 0.09 : 0.04));
    thud.frequency.exponentialRampToValueAtTime(42, now + (entering ? 0.19 : 0.14));
    tg.gain.setValueAtTime(0.28, now + (entering ? 0.09 : 0.04));
    tg.gain.exponentialRampToValueAtTime(0.001, now + (entering ? 0.21 : 0.16));
    thud.connect(tg);
    tg.connect(out);
    thud.start(now + (entering ? 0.09 : 0.04));
    thud.stop(now + (entering ? 0.22 : 0.18));

    // Metallic latch click
    const latch = this.ctx.createBufferSource();
    latch.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = entering ? 1600 : 1200;
    bp.Q.value = 2.0;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.14, now);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    latch.connect(bp);
    bp.connect(lg);
    lg.connect(out);
    latch.start(now);
    latch.stop(now + 0.055);
  }

  public playPoliceRadioSquelch(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const beep = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    beep.type = 'sine';
    beep.frequency.setValueAtTime(1480, now);
    beep.frequency.setValueAtTime(1820, now + 0.045);
    bg.gain.setValueAtTime(0.075, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    beep.connect(bg);
    bg.connect(out);
    beep.start(now);
    beep.stop(now + 0.1);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 2.6;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.09, now + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    n.start(now + 0.06);
    n.stop(now + 0.18);
  }

  public playWantedStar(stars: number): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 392 + Math.min(6, stars) * 58;
    [base, base * 1.25].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playWantedCleared(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playSkid(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(bp);
    bp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.18);
  }

  public playRoll(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.24);
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    noise.connect(bp);
    bp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.28);
  }

  public playDive(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.28);
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain ?? out);
    noise.start(now);
    noise.stop(now + 0.32);
  }

  public playVault(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.12);
    og.gain.setValueAtTime(0.18, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og);
    og.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 580;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.11);
  }

  public playJumpPad(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.28);
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playFlipWhoosh(enter: boolean): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    if (enter) {
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.32);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    } else {
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.18);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    }
    osc.connect(g);
    g.connect(this.masterGain ?? out); // bypass lowpass so bass drop hits cleanly
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playPowerDown(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Deep city-grid power drop hum
    const drop = this.ctx.createOscillator();
    const dg = this.ctx.createGain();
    drop.type = 'sawtooth';
    drop.frequency.setValueAtTime(140, now);
    drop.frequency.exponentialRampToValueAtTime(28, now + 0.95);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.95);
    dg.gain.setValueAtTime(0.42, now);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    drop.connect(lp);
    lp.connect(dg);
    dg.connect(this.masterGain ?? out);
    drop.start(now);
    drop.stop(now + 1.1);

    // Transformer pop / spark burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.32);
    bp.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.38);
  }

  public playEnemyTelegraph(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(1080, now + 0.22);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playEnemyShot(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playPlayerHurt(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.18);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playRagdollThud(intensity = 0.5): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.2, 0.06 + intensity * 0.12), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    noise.connect(lp);
    lp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.1);
  }

  public playWaveClear(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public setEngineLoop(
    active: boolean,
    speedRatio: number,
    isHeliOrKind: boolean | VehicleAudioKind = false,
    boosting = false
  ): void {
    const out = this.getOutput();
    if (!active || !out || !this.ctx) {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      if (this.nosGain && this.ctx) {
        this.nosGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }

    const kind: VehicleAudioKind =
      typeof isHeliOrKind === 'string' ? isHeliOrKind : isHeliOrKind ? 'heli' : 'car';
    this.engineAudioKind = kind;

    if (!this.engineOsc || !this.engineGain || !this.engineSubOsc || !this.engineFilter) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineSubOsc = this.ctx.createOscillator();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineGain = this.ctx.createGain();
      this.rotorLfo = this.ctx.createOscillator();
      this.rotorLfoGain = this.ctx.createGain();

      this.engineOsc.type = 'sawtooth';
      this.engineSubOsc.type = 'triangle';
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineFilter.Q.value = 1.4;
      this.engineGain.gain.value = 0;

      // Subtle rotor chop amplitude modulation for helicopters
      this.rotorLfo.frequency.value = 11.5;
      this.rotorLfoGain.gain.value = 0;
      this.rotorLfo.connect(this.rotorLfoGain);
      this.rotorLfoGain.connect(this.engineGain.gain);

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(out);
      this.engineOsc.start();
      this.engineSubOsc.start();
      this.rotorLfo.start();
    }

    if (!this.nosSource && this.noiseBuffer) {
      this.nosSource = this.ctx.createBufferSource();
      this.nosSource.buffer = this.noiseBuffer;
      this.nosSource.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 0.7;
      this.nosGain = this.ctx.createGain();
      this.nosGain.gain.value = 0;
      this.nosSource.connect(bp);
      bp.connect(this.nosGain);
      this.nosGain.connect(out);
      this.nosSource.start();
    }

    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.2, speedRatio));
    let baseFreq = 54;
    let subFreq = 27;
    let cutoff = 280;
    let targetGain = 0.08;
    let chop = 0;

    if (kind === 'heli') {
      baseFreq = 28 + clamped * 22;
      subFreq = baseFreq * 0.5;
      cutoff = 190 + clamped * 160;
      targetGain = 0.14 + clamped * 0.07;
      chop = 0.055;
    } else if (kind === 'plane') {
      baseFreq = 68 + clamped * 62;
      subFreq = baseFreq * 0.5;
      cutoff = 380 + clamped * 520;
      targetGain = 0.11 + clamped * 0.08;
      chop = 0.015;
    } else if (kind === 'bmx') {
      // Quiet bicycle freewheel click/hum
      baseFreq = 110 + clamped * 120;
      subFreq = baseFreq * 0.5;
      cutoff = 620;
      targetGain = clamped > 0.05 ? 0.02 + clamped * 0.025 : 0;
    } else {
      // Simulated 5-speed automatic transmission RPM sawtooth (San Andreas feel!)
      const gearScaled = Math.min(4.99, clamped * 4.99);
      const gearFrac = gearScaled - Math.floor(gearScaled);
      const rpm = clamped < 0.04 ? 0.05 : 0.35 + gearFrac * 0.65;
      baseFreq = 52 + rpm * 105 + (boosting ? 32 : 0);
      subFreq = baseFreq * 0.5;
      cutoff = 240 + rpm * 460 + (boosting ? 340 : 0);
      targetGain = 0.075 + rpm * 0.075 + (boosting ? 0.04 : 0);
    }

    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.055);
    this.engineSubOsc.frequency.setTargetAtTime(subFreq, now, 0.055);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.07);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.07);
    if (this.rotorLfoGain) {
      this.rotorLfoGain.gain.setTargetAtTime(chop, now, 0.08);
    }
    if (this.nosGain) {
      this.nosGain.gain.setTargetAtTime(boosting && kind === 'car' ? 0.18 : 0, now, 0.06);
    }
  }

  /** Distance-attenuated Police Siren (wail/yelp alternating) */
  public updatePoliceSiren(nearestDist: number, wantedLevel: number, paused: boolean): void {
    if (!this.ctx || !this.sirenBus || this.muted || paused || this.ctx.state !== 'running') {
      if (this.sirenGain && this.ctx) {
        this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const maxRange = 95;
    if (!Number.isFinite(nearestDist) || nearestDist > maxRange) {
      if (this.sirenGain) {
        this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }

    if (!this.sirenOsc || !this.sirenGain || !this.sirenLfo || !this.sirenLfoGain || !this.sirenFilter) {
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      this.sirenOsc.frequency.value = 780;

      this.sirenLfo = this.ctx.createOscillator();
      this.sirenLfo.type = 'sine';
      this.sirenLfo.frequency.value = 0.65;
      this.sirenLfoGain = this.ctx.createGain();
      this.sirenLfoGain.gain.value = 260;

      this.sirenFilter = this.ctx.createBiquadFilter();
      this.sirenFilter.type = 'bandpass';
      this.sirenFilter.frequency.value = 1150;
      this.sirenFilter.Q.value = 1.6;

      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;

      this.sirenLfo.connect(this.sirenLfoGain);
      this.sirenLfoGain.connect(this.sirenOsc.frequency);
      this.sirenOsc.connect(this.sirenFilter);
      this.sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.sirenBus);

      this.sirenOsc.start();
      this.sirenLfo.start();
    }

    const now = this.ctx.currentTime;
    const prox = Math.max(0, 1 - nearestDist / maxRange);
    const vol = prox * prox * 0.075;
    // Escalate from slow wail (1-2★) to faster yelp (3-6★) like GTA SA!
    this.sirenLfo.frequency.setTargetAtTime(wantedLevel >= 3 ? 2.1 : 0.72, now, 0.15);
    this.sirenGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  /** Dynamic city hum, Jamestown Beach waves, night warmth & underwater muffle */
  public updateAmbience(
    beachFactor: number,
    isNight: boolean,
    isDiving: boolean,
    paused: boolean
  ): void {
    if (!this.ctx || !this.ambienceBus || !this.pinkNoiseBuffer || this.muted || paused || this.ctx.state !== 'running') {
      if (this.ambienceGain && this.ctx) this.ambienceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      if (this.oceanGain && this.ctx) this.oceanGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      return;
    }

    if (!this.ambienceSource || !this.ambienceFilter || !this.ambienceGain) {
      this.ambienceSource = this.ctx.createBufferSource();
      this.ambienceSource.buffer = this.pinkNoiseBuffer;
      this.ambienceSource.loop = true;
      this.ambienceFilter = this.ctx.createBiquadFilter();
      this.ambienceFilter.type = 'lowpass';
      this.ambienceFilter.frequency.value = 320;
      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0;
      this.ambienceSource.connect(this.ambienceFilter);
      this.ambienceFilter.connect(this.ambienceGain);
      this.ambienceGain.connect(this.ambienceBus);
      this.ambienceSource.start();
    }

    if (!this.oceanSource || !this.oceanFilter || !this.oceanGain) {
      this.oceanSource = this.ctx.createBufferSource();
      this.oceanSource.buffer = this.pinkNoiseBuffer;
      this.oceanSource.loop = true;
      this.oceanFilter = this.ctx.createBiquadFilter();
      this.oceanFilter.type = 'bandpass';
      this.oceanFilter.frequency.value = 420;
      this.oceanFilter.Q.value = 0.6;
      this.oceanGain = this.ctx.createGain();
      this.oceanGain.gain.value = 0;
      this.oceanSource.connect(this.oceanFilter);
      this.oceanFilter.connect(this.oceanGain);
      this.oceanGain.connect(this.ambienceBus);
      this.oceanSource.start();
    }

    const now = this.ctx.currentTime;
    const wavePulse = 0.65 + 0.35 * Math.sin(now * 0.85);
    this.ambienceFilter.frequency.setTargetAtTime(isDiving ? 140 : isNight ? 240 : 380, now, 0.2);
    this.ambienceGain.gain.setTargetAtTime(isDiving ? 0.22 : isNight ? 0.065 : 0.095, now, 0.2);
    this.oceanFilter.frequency.setTargetAtTime(isDiving ? 180 : 360 + wavePulse * 260, now, 0.25);
    this.oceanGain.gain.setTargetAtTime(isDiving ? 0.06 : beachFactor * wavePulse * 0.24, now, 0.25);
  }

  public playHorn(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const f of [392, 493.88]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      g.gain.setValueAtTime(0.11, now);
      g.gain.setValueAtTime(0.11, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  public playCarCrash(intensity = 0.6): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.45, Math.max(0.1, intensity * 0.38));
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    noise.connect(lp);
    lp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.3);
  }

  public playTireScreech(): void {
    const out = this.getOutput();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650 + Math.random() * 250, now);
    bp.Q.value = 5.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(bp);
    bp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.15);
  }

  public setRadioStation(stationIdx: number, playStatic = true): void {
    this.activeRadio = stationIdx;
    this.radio.retune(
      stationIdx,
      () => this.ctx,
      () => this.noiseBuffer,
      () => !this.muted && this.ctx !== null && this.ctx.state === 'running',
      playStatic
    );
  }

  public dispose(): void {
    this.stopVoiceAudio();
    this.explosionDuckGeneration += 1;
    if (this.explosionDuckTimer !== null) {
      window.clearTimeout(this.explosionDuckTimer);
      this.explosionDuckTimer = null;
    }
    this.paused = true;
    this.explosionDucked = false;
    this.voiceDucked = false;
    this.radio.dispose();
    const stopNode = (n: { stop: () => void } | null) => {
      if (!n) return;
      try {
        n.stop();
      } catch {
        // ignore
      }
    };
    stopNode(this.engineOsc);
    stopNode(this.engineSubOsc);
    stopNode(this.rotorLfo);
    stopNode(this.nosSource);
    stopNode(this.sirenOsc);
    stopNode(this.sirenLfo);
    stopNode(this.ambienceSource);
    stopNode(this.oceanSource);
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.rotorLfo = null;
    this.nosSource = null;
    this.sirenOsc = null;
    this.sirenLfo = null;
    this.ambienceSource = null;
    this.oceanSource = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
