/**
 * Procedural Web Audio Engine for Hearthplow
 * - Relaxing 72 BPM winter lofi Rhodes/electric-piano loop with warm vinyl crackle & celesta sparkles
 * - Velocity- & snow-depth-scaled snow crunching noise loop
 * - Tactile synth chimes for combos, heavy drifts, wildlife friendships, upgrades, boosts, and victories
 */

const CHORD_PROG: number[][] = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [146.83, 220.0, 261.63, 329.63], // Dm9-ish
  [233.08, 293.66, 349.23, 440.0], // Bbmaj7
  [196.0, 261.63, 293.66, 349.23], // C9sus4 / Gm7 feel
];

const BASS_NOTES = [87.31, 73.42, 116.54, 130.81];

const PENTATONIC = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51,
];

export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private crunchGain: GainNode | null = null;
  private crunchFilter: BiquadFilterNode | null = null;
  private vinylGain: GainNode | null = null;
  private muted = false;
  private musicVol = 0.55;
  private sfxVol = 0.72;
  private started = false;
  private sequencerTimer = 0;
  private stepIndex = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private lastChimeTime = 0;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.started) this.startAmbience();
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.85;
    this.masterGain.connect(this.ctx.destination);

    // Warm master lowpass tilt for cozy lofi vibe
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVol * 0.48;
    const musicLP = this.ctx.createBiquadFilter();
    musicLP.type = 'lowpass';
    musicLP.frequency.value = 2150;
    musicLP.Q.value = 0.5;
    this.musicGain.connect(musicLP);
    musicLP.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol * 0.7;
    this.sfxGain.connect(this.masterGain);

    // Shared soft white/pink-ish noise buffer (2 seconds)
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.12) * 1.4));
    }

    this.startAmbience();
  }

  private startAmbience(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || !this.musicGain || this.started) return;
    this.started = true;

    // 1. Continuous modulated snow crunch bed
    const crunchSrc = this.ctx.createBufferSource();
    crunchSrc.buffer = this.noiseBuffer;
    crunchSrc.loop = true;

    this.crunchFilter = this.ctx.createBiquadFilter();
    this.crunchFilter.type = 'bandpass';
    this.crunchFilter.frequency.value = 950;
    this.crunchFilter.Q.value = 0.85;

    this.crunchGain = this.ctx.createGain();
    this.crunchGain.gain.value = 0;

    crunchSrc.connect(this.crunchFilter);
    this.crunchFilter.connect(this.crunchGain);
    this.crunchGain.connect(this.sfxGain);
    crunchSrc.start();

    // 2. Cozy faint vinyl crackle bed
    const vinylSrc = this.ctx.createBufferSource();
    const vLen = this.ctx.sampleRate * 3;
    const vBuf = this.ctx.createBuffer(1, vLen, this.ctx.sampleRate);
    const vData = vBuf.getChannelData(0);
    for (let i = 0; i < vLen; i++) {
      const r = Math.random();
      vData[i] = r > 0.9987 ? (Math.random() * 2 - 1) * 0.45 : (Math.random() * 2 - 1) * 0.012;
    }
    vinylSrc.buffer = vBuf;
    vinylSrc.loop = true;

    const vFilter = this.ctx.createBiquadFilter();
    vFilter.type = 'highpass';
    vFilter.frequency.value = 1400;

    this.vinylGain = this.ctx.createGain();
    this.vinylGain.gain.value = 0.08;

    vinylSrc.connect(vFilter);
    vFilter.connect(this.vinylGain);
    this.vinylGain.connect(this.musicGain);
    vinylSrc.start();

    // 3. Start relaxed 72 BPM lofi beat (each 8th note ~416ms)
    this.sequencerTimer = window.setInterval(() => this.tickMusic(), 416);
    this.tickMusic();
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.02;
    const step = this.stepIndex % 32;
    const bar = Math.floor(step / 8);
    const beat = step % 8;
    this.stepIndex++;

    // Soft electric piano Rhodes chord on beat 0 and gentle syncopation on beat 5
    if (beat === 0 || beat === 5) {
      const chord = CHORD_PROG[bar];
      const dur = beat === 0 ? 2.4 : 1.1;
      const vol = beat === 0 ? 0.14 : 0.07;
      chord.forEach((freq, idx) => {
        this.playRhodesNote(freq, t + idx * 0.028, dur, vol);
      });
    }

    // Warm sub/upright bass
    if (beat === 0 || beat === 4) {
      const freq = BASS_NOTES[bar];
      this.playBassNote(beat === 0 ? freq : freq * 1.498, t, beat === 0 ? 1.5 : 0.85, beat === 0 ? 0.18 : 0.11);
    }

    // Gentle lofi pocket kick on 0 and 3/6
    if (beat === 0 || beat === 6) {
      this.playKick(t, 0.16);
    }
    // Brushed soft snare on 2 and 6? Keep cozy: 4 & 2 with very low level
    if (beat === 4) {
      this.playBrushSnare(t, 0.055);
    }
    // Soft hi-hat whisper
    if (beat % 2 === 1 && Math.random() > 0.25) {
      this.playHat(t, 0.022);
    }

    // Twinkling winter celesta melody
    if ((beat === 2 || beat === 3 || beat === 7) && Math.random() > 0.42) {
      const note = PENTATONIC[Math.floor(Math.random() * 6)];
      this.playCelesta(note, t, 1.3, 0.045);
    }
  }

  private playRhodesNote(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    // Subtle cozy tape pitch drift
    osc.frequency.setValueAtTime(freq * (1 + (Math.random() - 0.5) * 0.002), time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);

    const gain = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  private playBassNote(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private playKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.22);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private playBrushSnare(time: number, vol: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.musicGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.16);
  }

  private playHat(time: number, vol: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.musicGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.055);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.06);
  }

  private playCelesta(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
  }

  public setVolumes(musicVol: number, sfxVol: number): void {
    this.musicVol = musicVol;
    this.sfxVol = sfxVol;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(musicVol * 0.48, this.ctx.currentTime, 0.04);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(sfxVol * 0.7, this.ctx.currentTime, 0.04);
    }
  }

  /**
   * Modulate continuous snow scraping/crunching sound based on speed & snow depth cleared
   */
  public updatePlowCrunch(intensity: number, speedNorm: number): void {
    if (!this.ctx || !this.crunchGain || !this.crunchFilter || this.muted) return;
    const targetGain = Math.min(0.32, intensity * 0.24 + speedNorm * 0.025);
    const targetFreq = 650 + speedNorm * 720 + intensity * 450;
    this.crunchGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.05);
    this.crunchFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
  }

  public playSnowChime(combo: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.09) return;
    this.lastChimeTime = now;

    const idx = Math.min(PENTATONIC.length - 1, Math.floor(combo / 1.5));
    const freq = PENTATONIC[idx] * (0.98 + Math.random() * 0.04);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0006, now + 0.28);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playDriftBurst(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Cozy low muffled thump
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(145, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    thump.connect(tg);
    tg.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.2);

    // Shimmer chord burst
    [659.25, 880, 1174.66].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, now + i * 0.045);
      g.gain.linearRampToValueAtTime(0.09, now + i * 0.045 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, now + i * 0.045 + 0.42);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.44);
    });
  }

  public playWildlifeChirp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [784, 1046.5, 1318.5].forEach((f, i) => {
      const t = now + i * 0.065;
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.92, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.05, t + 0.08);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playBoost(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(320, now);
    f.frequency.exponentialRampToValueAtTime(1400, now + 0.18);
    f.frequency.exponentialRampToValueAtTime(480, now + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.4);
  }

  public playUpgrade(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.32);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playVictory(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
      const t = now + i * 0.095;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.85);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.88);
    });
  }

  public playPrecisionCarve(progress01: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freq = 660 * Math.pow(2, progress01 * 0.75);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);

    // Subtle icy harmonic overtone
    const over = this.ctx.createOscillator();
    over.type = 'triangle';
    over.frequency.setValueAtTime(freq * 2, now + 0.01);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now + 0.01);
    og.gain.linearRampToValueAtTime(0.045, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0004, now + 0.24);
    over.connect(og);
    og.connect(this.sfxGain);
    over.start(now + 0.01);
    over.stop(now + 0.26);
  }

  public playSculptureReveal(perfect: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = perfect
      ? [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98]
      : [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = this.ctx!.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(perfect ? 0.13 : 0.1, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.95);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  public dispose(): void {
    if (this.sequencerTimer) {
      window.clearInterval(this.sequencerTimer);
      this.sequencerTimer = 0;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
