import {
  getActiveCueAtTime,
  isInSilenceWindow,
  NARRATION_CUES,
  type NarrationCue,
} from '../film/timeline';

export interface AudioStatusSnapshot {
  soundEnabled: boolean;
  unlocked: boolean;
  activeCueId: string | null;
  narrationSource: 'mp3' | 'speech-fallback' | 'muted' | 'idle';
  loadedCueCount: number;
  failedCueCount: number;
  inSilenceWindow: boolean;
}

// Sparse 1958–1961 period educational chamber chords (frequencies in Hz):
// woodwind (clarinet-like), muted horn, pizzicato upright bass, subtle vibraphone shimmer.
const CHAMBER_MOTIFS: Array<{
  minSec: number;
  maxSec: number;
  notes: number[];
  intervalSec: number;
}> = [
  { minSec: 2.8, maxSec: 28.5, notes: [196.0, 293.66, 349.23, 246.94], intervalSec: 2.2 }, // Opening solemn fifth/seventh
  { minSec: 30.0, maxSec: 54.0, notes: [174.61, 261.63, 311.13, 220.0], intervalSec: 2.4 }, // Inventory minor-sixth
  { minSec: 56.0, maxSec: 90.0, notes: [146.83, 220.0, 261.63, 196.0], intervalSec: 1.9 }, // Industrial pulse
  { minSec: 92.5, maxSec: 126.0, notes: [164.81, 246.94, 329.63, 293.66], intervalSec: 1.75 }, // Ascent woodwind
  { minSec: 128.5, maxSec: 150.5, notes: [146.83, 207.65, 293.66, 261.63], intervalSec: 2.1 }, // Closing convergence (fades cleanly before 151.62s silence)
  { minSec: 156.5, maxSec: 196.5, notes: [196.0, 293.66, 392.0, 311.13], intervalSec: 2.4 }, // Post-closure specimen
  { minSec: 198.5, maxSec: 223.0, notes: [155.56, 233.08, 277.18, 207.65], intervalSec: 2.2 }, // Forensic analysis
  { minSec: 224.5, maxSec: 252.8, notes: [130.81, 196.0, 246.94, 174.61], intervalSec: 2.5 }, // Conclusion gravity
];

export class ProjectorSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private chamberGain: GainNode | null = null;
  private projectorGain: GainNode | null = null;
  private projectorLoopStarted = false;
  private projectorSource: AudioBufferSourceNode | null = null;

  private audioElements = new Map<string, HTMLAudioElement>();
  private failedCueIds = new Set<string>();
  private loadedCueIds = new Set<string>();
  private currentCueId: string | null = null;
  private speechFallbackUsed = false;

  private soundEnabled = true;
  private volume = 0.85;
  private lastChamberTriggerTime = -10;
  private chamberNoteCursor = 0;
  private lastBoundaryStamp = -1;

  public preloadAllCues(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    for (const cue of NARRATION_CUES) {
      if (this.audioElements.has(cue.id)) continue;
      const el = new Audio(cue.audioPath);
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      el.addEventListener('canplaythrough', () => {
        this.loadedCueIds.add(cue.id);
      });
      el.addEventListener('error', () => {
        this.failedCueIds.add(cue.id);
      });
      this.audioElements.set(cue.id, el);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    this.preloadAllCues();

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.soundEnabled ? this.volume : 0;
        this.masterGain.connect(this.ctx.destination);

        this.chamberGain = this.ctx.createGain();
        this.chamberGain.gain.value = 0.16;
        this.chamberGain.connect(this.masterGain);

        this.projectorGain = this.ctx.createGain();
        this.projectorGain.gain.value = 0.0;
        this.projectorGain.connect(this.masterGain);
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (this.ctx && !this.projectorLoopStarted) {
      this.startProjectorMechanicalLoop();
    }
  }

  private startProjectorMechanicalLoop(): void {
    if (!this.ctx || !this.projectorGain || this.projectorLoopStarted) return;
    this.projectorLoopStarted = true;

    // Synthesize authentic 1-second 24fps 16mm shutter-claw mechanical chatter + warm motor hum
    const sr = this.ctx.sampleRate;
    const len = sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      // 24 Hz intermittent claw pulse
      const framePhase = (t * 24) % 1;
      const clawClick = framePhase < 0.07 ? Math.exp(-framePhase * 65) * 0.45 : 0;
      // 60 Hz motor resonance + 120 Hz harmonic
      const motor = Math.sin(t * Math.PI * 2 * 60) * 0.08 + Math.sin(t * Math.PI * 2 * 120) * 0.04;
      // Subtle film transport hiss
      const pseudoNoise = Math.sin(i * 12.9898) * 43758.5453;
      const white = (pseudoNoise - Math.floor(pseudoNoise)) * 2 - 1;
      data[i] = clawClick * (0.6 + 0.4 * white) + motor + white * 0.035;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const band = this.ctx.createBiquadFilter();
    band.type = 'lowpass';
    band.frequency.value = 1350;

    src.connect(band);
    band.connect(this.projectorGain);
    src.start();
    this.projectorSource = src;
  }

  public setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.05);
    }
    if (!enabled) {
      this.pauseAllNarration();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.min(1, Math.max(0, vol));
    if (this.masterGain && this.ctx && this.soundEnabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
    this.audioElements.forEach((el) => {
      el.volume = this.volume;
    });
  }

  public pauseAllNarration(): void {
    this.audioElements.forEach((el) => {
      if (!el.paused) {
        el.pause();
      }
    });
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.currentCueId = null;
    if (this.projectorGain && this.ctx) {
      this.projectorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
  }

  public playSpliceClick(): void {
    if (!this.soundEnabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.045);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playProjectorStopClunk(): void {
    if (!this.soundEnabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  private triggerChamberNote(freq: number, mode: 'pizz' | 'woodwind' | 'vibe'): void {
    if (!this.ctx || !this.chamberGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    if (mode === 'pizz') {
      osc.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      osc.frequency.setValueAtTime(freq * 0.5, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.chamberGain);
      osc.start(now);
      osc.stop(now + 0.7);
    } else if (mode === 'vibe') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 2, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(g);
      g.connect(this.chamberGain);
      osc.start(now);
      osc.stop(now + 1.55);
    } else {
      // Muted educational clarinet/woodwind tone
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.14);
      g.gain.setValueAtTime(0.1, now + 0.9);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.chamberGain);
      osc.start(now);
      osc.stop(now + 1.8);
    }
  }

  public syncPlayback(
    filmTimeSec: number,
    isPlaying: boolean,
    inInspectionMode: boolean,
    cleanMode: boolean
  ): void {
    const silentClosure = isInSilenceWindow(filmTimeSec);

    if (!isPlaying || inInspectionMode || !this.soundEnabled) {
      this.pauseAllNarration();
      return;
    }

    // Mechanical 16mm projector loop level (suppressed to near-zero during dead-air closure silence)
    if (this.projectorGain && this.ctx) {
      const targetProj = silentClosure ? 0.0 : cleanMode ? 0.035 : 0.12;
      this.projectorGain.gain.setTargetAtTime(targetProj, this.ctx.currentTime, 0.08);
    }

    // Splice click when crossing chapter transitions
    const chapterMarks = [2.5, 9.5, 29.5, 55.5, 92.0, 128.0, 166.0, 198.0, 224.0, 236.0, 250.6];
    for (const m of chapterMarks) {
      if (Math.abs(filmTimeSec - m) < 0.09 && Math.abs(this.lastBoundaryStamp - m) > 0.25) {
        this.lastBoundaryStamp = m;
        if (!cleanMode) this.playSpliceClick();
      }
    }

    // Restrained chamber underscore (completely muted during Lesson 4 silence window!)
    if (!silentClosure && this.ctx) {
      const motif = CHAMBER_MOTIFS.find(
        (m) => filmTimeSec >= m.minSec && filmTimeSec <= m.maxSec
      );
      if (motif && Math.abs(filmTimeSec - this.lastChamberTriggerTime) >= motif.intervalSec) {
        this.lastChamberTriggerTime = filmTimeSec;
        const note = motif.notes[this.chamberNoteCursor % motif.notes.length];
        const modeCycle: Array<'woodwind' | 'pizz' | 'vibe'> = [
          'woodwind',
          'pizz',
          'woodwind',
          'vibe',
        ];
        const mode = modeCycle[this.chamberNoteCursor % modeCycle.length];
        this.chamberNoteCursor += 1;
        this.triggerChamberNote(note, mode);
      }
    }

    // Narration Cue Sync
    const cue: NarrationCue | null = silentClosure ? null : getActiveCueAtTime(filmTimeSec);

    if (!cue) {
      if (this.currentCueId) {
        const prevEl = this.audioElements.get(this.currentCueId);
        if (prevEl && !prevEl.paused) prevEl.pause();
        this.currentCueId = null;
      }
      return;
    }

    const cueOffset = Math.max(0, filmTimeSec - cue.startSec);

    if (this.currentCueId !== cue.id) {
      // Stop any other active narration element
      this.audioElements.forEach((el, id) => {
        if (id !== cue.id && !el.paused) el.pause();
      });
      this.currentCueId = cue.id;
      this.speechFallbackUsed = false;

      const el = this.audioElements.get(cue.id);
      if (el && !this.failedCueIds.has(cue.id)) {
        el.volume = this.volume;
        try {
          el.currentTime = Math.min(cueOffset, Math.max(0, cue.durationSec - 0.1));
        } catch {
          // ignore if metadata not loaded yet
        }
        el.play().catch(() => {
          // Autoplay or decoding fallback -> speech synthesis if permitted
          this.triggerSpeechFallback(cue);
        });
      } else {
        this.triggerSpeechFallback(cue);
      }
    } else {
      // Drift correction (> 0.45s out of sync on scrub)
      const el = this.audioElements.get(cue.id);
      if (el && !this.failedCueIds.has(cue.id) && el.readyState >= 2) {
        if (Math.abs(el.currentTime - cueOffset) > 0.45 && cueOffset < cue.durationSec - 0.15) {
          el.currentTime = cueOffset;
        }
        if (el.paused && cueOffset < cue.durationSec - 0.15) {
          el.play().catch(() => {});
        }
      }
    }
  }

  private triggerSpeechFallback(cue: NarrationCue): void {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      this.speechFallbackUsed
    ) {
      return;
    }
    this.speechFallbackUsed = true;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(cue.transcript);
    utt.rate = 0.94;
    utt.pitch = 0.88;
    utt.volume = this.volume;
    window.speechSynthesis.speak(utt);
  }

  public getStatus(filmTimeSec: number): AudioStatusSnapshot {
    return {
      soundEnabled: this.soundEnabled,
      unlocked: Boolean(this.ctx && this.ctx.state === 'running'),
      activeCueId: this.currentCueId,
      narrationSource: !this.soundEnabled
        ? 'muted'
        : this.speechFallbackUsed
          ? 'speech-fallback'
          : this.currentCueId
            ? 'mp3'
            : 'idle',
      loadedCueCount: this.loadedCueIds.size,
      failedCueCount: this.failedCueIds.size,
      inSilenceWindow: isInSilenceWindow(filmTimeSec),
    };
  }

  public dispose(): void {
    this.pauseAllNarration();
    try {
      this.projectorSource?.stop();
    } catch {
      // ignore
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }
  }
}
