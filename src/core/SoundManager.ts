import type { EventBus } from './EventBus';
import type { StorageAdapter } from './types';

const MUTE_STORAGE_KEY = 'locus-zero:audio-muted';

export interface SoundManagerOptions {
  bus: EventBus;
  storage: StorageAdapter;
}

/**
 * Gerenciador de áudio desacoplado das Engines:
 * - Tenta carregar trilha MP3 específica da fase em ./audio/ambient-<levelId>.mp3
 * - Fallback procedural: ambientação fluida/amniótica calma via Web Audio API
 * - Efeitos procedurais orgânicos (síntese subtrativa com filtros e envelopes suaves)
 */
export class SoundManager {
  private readonly storage: StorageAdapter;
  private readonly unsubscribers: Array<() => void> = [];

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private unlocked = false;
  private backgroundPaused = false;
  private currentLevelId: string | null = null;
  private loadingAmbientLevelId: string | null = null;
  private currentMood: 'normal' | 'surge' | 'stabilized' = 'normal';
  private activeAmbientCleanup: (() => void) | null = null;
  private ambientRequestId = 0;
  private readonly mp3BufferCache = new Map<string, AudioBuffer | null>();
  private readonly unlockListeners = new Set<() => void>();

  constructor(options: SoundManagerOptions) {
    this.storage = options.storage;
    this.muted = this.storage.getItem(MUTE_STORAGE_KEY) === 'true';

    this.unsubscribers.push(
      options.bus.on('interaction:scan', () => {
        this.playScan();
      }),
      options.bus.on('interaction:discover', () => {
        this.playScan();
      }),
      options.bus.on('interaction:drop-hover', ({ zoneId, compatible }) => {
        if (zoneId) {
          this.playHoverTick(compatible !== false);
        }
      }),
      options.bus.on('interaction:selection-changed', ({ moleculeId }) => {
        if (moleculeId) {
          this.playSoftSelect();
        }
      }),
      options.bus.on('feedback:action', (feedback) => {
        this.playForFeedbackCode(feedback.eventCode, feedback.valid);
      }),
      options.bus.on('audio:mood', ({ mood }) => {
        this.setMood(mood);
      }),
      options.bus.on('audio:countdown', ({ kind, step }) => {
        if (kind === 'go') {
          this.playCountdownGo();
        } else {
          this.playCountdownTick(step);
        }
      }),
      options.bus.on('audio:stage-clear', () => {
        this.playStageClear();
      }),
      options.bus.on('audio:boss-alert', () => {
        this.playBossAlert();
      }),
      options.bus.on('audio:spawn-ping', () => {
        this.playSpawnPing();
      }),
      options.bus.on('audio:shield-absorb', () => {
        this.playShieldAbsorb();
      }),
      options.bus.on('audio:life-lost', () => {
        this.playLifeLost();
      }),
      options.bus.on('audio:game-over', () => {
        this.playGameOver();
      }),
      options.bus.on('level:completed', () => {
        this.playSuccess();
      }),
    );
  }

  isMuted(): boolean {
    return this.muted;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  onUnlocked(listener: () => void): () => void {
    if (this.unlocked) {
      listener();
      return () => {};
    }
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.storage.setItem(MUTE_STORAGE_KEY, this.muted ? 'true' : 'false');
    this.syncMasterGain();
    if (!this.muted && !this.unlocked) {
      void this.unlock();
    }
    return this.muted;
  }

  async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.ambientFilter = this.ctx.createBiquadFilter();
      this.sfxGain = this.ctx.createGain();

      this.ambientGain.gain.value = 0.22;
      this.ambientFilter.type = 'lowpass';
      this.ambientFilter.frequency.value = 18000;
      this.ambientFilter.Q.value = 0.8;
      this.sfxGain.gain.value = 0.55;

      this.ambientGain.connect(this.ambientFilter);
      this.ambientFilter.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.syncMasterGain(true);
      this.setMood(this.currentMood);
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }

    if ((this.ctx.state as string) !== 'running') {
      return false;
    }

    const newlyUnlocked = !this.unlocked;
    this.unlocked = true;
    if (newlyUnlocked) {
      for (const listener of this.unlockListeners) {
        listener();
      }
      this.unlockListeners.clear();
    }
    if (this.currentLevelId && !this.activeAmbientCleanup && this.loadingAmbientLevelId !== this.currentLevelId) {
      void this.startAmbientForLevel(this.currentLevelId);
    }
    return true;
  }

  setLevel(levelId: string): void {
    if (
      this.currentLevelId === levelId &&
      (this.activeAmbientCleanup || this.loadingAmbientLevelId === levelId)
    ) {
      return;
    }
    this.currentLevelId = levelId;
    if (this.unlocked) {
      void this.startAmbientForLevel(levelId);
    }
  }

  stopLevelAmbient(): void {
    this.ambientRequestId += 1;
    this.currentLevelId = null;
    this.stopAmbient();
  }

  setBackgroundPaused(paused: boolean): void {
    this.backgroundPaused = paused;
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    } else if (!paused && this.unlocked && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setDucking(ducked: boolean): void {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const target = ducked ? 0.09 : this.currentMood === 'surge' ? 0.19 : 0.22;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(target, now, 0.25);
  }

  setMood(mood: 'normal' | 'surge' | 'stabilized'): void {
    this.currentMood = mood;
    if (!this.ctx || !this.ambientFilter || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    if (mood === 'surge') {
      this.ambientFilter.frequency.cancelScheduledValues(now);
      this.ambientFilter.frequency.setTargetAtTime(950, now, 0.35);
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.19, now, 0.35);
    } else {
      this.ambientFilter.frequency.cancelScheduledValues(now);
      this.ambientFilter.frequency.setTargetAtTime(18000, now, 0.4);
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.22, now, 0.4);
    }
  }

  playForFeedbackCode(eventCode: string, valid: boolean): void {
    switch (eventCode) {
      case 'LACTOSE_INFLUX':
      case 'GLUCOSE_DROP':
        this.playChannelOpen();
        break;
      case 'LACTOSE_CLOSED':
      case 'GLUCOSE_CLOSED':
      case 'ALLOLACTOSE_CLEARED':
        this.playChannelClose();
        break;
      case 'ALLOSTERIC_SHIFT':
      case 'AUTONOMOUS_STARTED':
      case 'PDE_CLEAVED':
      case 'DIAUXIC_SHIFT':
      case 'METABOLIC_RESET':
        this.playUnlock();
        break;
      case 'COMPLEX_FORMED':
      case 'RNAP_SIGMA_FORMED':
        this.playCraft();
        break;
      case 'CAP_CAMP_BOUND':
      case 'INDUCER_EXCLUSION':
        this.playLock();
        break;
      case 'TRANSCRIPTION_BASAL':
        this.playLock();
        break;
      case 'TRANSCRIPTION_HIGH':
      case 'HOMEOSTASIS_STABILIZED':
        this.playSuccess();
        break;
      case 'HOMEOSTASIS_SURGE':
        this.playSurgeAlert();
        break;
      case 'BUMP_REPRESSOR':
      case 'RNAP_SIGMA_BUMPED':
        this.playBump();
        break;
      default:
        if (!valid) {
          this.playSoftReject();
        }
        break;
    }
  }

  playScan(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 587.33 * p, endFreq: 587.33 * p, duration: 0.22, gain: 0.14, type: 'sine', start: now });
    this.playTone(ctx, { freq: 880 * p, endFreq: 880 * p, duration: 0.28, gain: 0.1, type: 'sine', start: now + 0.05 });
  }

  playSoftSelect(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 440 * p, endFreq: 520 * p, duration: 0.09, gain: 0.08, type: 'sine', start: now });
  }

  playHoverTick(compatible = true): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    if (compatible) {
      this.playTone(ctx, { freq: 640 * p, endFreq: 820 * p, duration: 0.055, gain: 0.045, type: 'sine', start: now });
    } else {
      this.playTone(ctx, { freq: 430 * p, endFreq: 470 * p, duration: 0.048, gain: 0.028, type: 'sine', start: now });
    }
  }

  playLock(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    // Transiente tátil curto + pulso grave de encaixe chave-fechadura
    this.playFilteredNoise(ctx, { freq: 920 * p, q: 3.2, duration: 0.045, gain: 0.18, start: now });
    this.playTone(ctx, { freq: 190 * p, endFreq: 92 * p, duration: 0.11, gain: 0.24, type: 'triangle', start: now });
    this.playTone(ctx, { freq: 523.25 * p, endFreq: 523.25 * p, duration: 0.18, gain: 0.08, type: 'sine', start: now + 0.03 });
  }

  playUnlock(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playFilteredNoise(ctx, { freq: 650 * p, endFreq: 1400 * p, q: 1.8, duration: 0.18, gain: 0.1, start: now });
    this.playTone(ctx, { freq: 392 * p, endFreq: 440 * p, duration: 0.16, gain: 0.13, type: 'sine', start: now });
    this.playTone(ctx, { freq: 587.33 * p, endFreq: 659.25 * p, duration: 0.22, gain: 0.12, type: 'sine', start: now + 0.07 });
  }

  playChannelOpen(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playFilteredNoise(ctx, { freq: 340 * p, endFreq: 1180 * p, q: 2.0, duration: 0.28, gain: 0.16, start: now });
    this.playTone(ctx, { freq: 260 * p, endFreq: 480 * p, duration: 0.22, gain: 0.11, type: 'sine', start: now + 0.02 });
  }

  playChannelClose(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playFilteredNoise(ctx, { freq: 980 * p, endFreq: 260 * p, q: 2.2, duration: 0.22, gain: 0.14, start: now });
    this.playTone(ctx, { freq: 220 * p, endFreq: 110 * p, duration: 0.14, gain: 0.16, type: 'triangle', start: now + 0.05 });
  }

  playCraft(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 440 * p, endFreq: 440 * p, duration: 0.34, gain: 0.11, type: 'sine', start: now });
    this.playTone(ctx, { freq: 554.37 * p, endFreq: 554.37 * p, duration: 0.34, gain: 0.1, type: 'sine', start: now + 0.04 });
    this.playTone(ctx, { freq: 659.25 * p, endFreq: 659.25 * p, duration: 0.42, gain: 0.11, type: 'sine', start: now + 0.08 });
  }

  playBump(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 110 * p, endFreq: 48 * p, duration: 0.16, gain: 0.28, type: 'sine', start: now });
    this.playFilteredNoise(ctx, { freq: 280 * p, q: 1.2, duration: 0.09, gain: 0.14, start: now });
  }

  playSoftReject(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 220 * p, endFreq: 170 * p, duration: 0.16, gain: 0.12, type: 'triangle', start: now });
  }

  playSpawnPing(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playWarmBell(ctx, { freq: 880 * p, start: now, duration: 0.28, gain: 0.075, shimmer: 0.16 });
    this.playWarmBell(ctx, { freq: 1318.5 * p, start: now + 0.055, duration: 0.36, gain: 0.065, shimmer: 0.14 });
  }

  playShieldAbsorb(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 540 * p, endFreq: 390 * p, duration: 0.19, gain: 0.11, type: 'sine', start: now });
    this.playFilteredNoise(ctx, { freq: 1200 * p, endFreq: 680 * p, q: 2.5, duration: 0.11, gain: 0.07, start: now });
  }

  playLifeLost(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const p = this.jitterPitch(0.04);
    this.playTone(ctx, { freq: 260 * p, endFreq: 218 * p, duration: 0.24, gain: 0.13, type: 'triangle', start: now });
    this.playTone(ctx, { freq: 130 * p, endFreq: 95 * p, duration: 0.2, gain: 0.11, type: 'sine', start: now + 0.04 });
  }

  playGameOver(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.playWarmBell(ctx, { freq: 392.0, start: now, duration: 0.34, gain: 0.11, shimmer: 0.1 });
    this.playWarmBell(ctx, { freq: 329.63, start: now + 0.2, duration: 0.38, gain: 0.11, shimmer: 0.1 });
    this.playWarmBell(ctx, { freq: 261.63, start: now + 0.42, duration: 0.72, gain: 0.13, shimmer: 0.1 });
  }

  playSurgeAlert(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.playTone(ctx, { freq: 523.25, endFreq: 440, duration: 0.22, gain: 0.12, type: 'triangle', start: now });
    this.playTone(ctx, { freq: 440, endFreq: 392, duration: 0.28, gain: 0.11, type: 'sine', start: now + 0.14 });
  }

  playSuccess(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // Acorde Major-9th cristalino em timbre quente de marimba/vidro (sutil e orgânico)
    this.playWarmBell(ctx, { freq: 587.33, start: now, duration: 0.45, gain: 0.085 });
    this.playWarmBell(ctx, { freq: 880.0, start: now + 0.09, duration: 0.52, gain: 0.09 });
    this.playWarmBell(ctx, { freq: 1318.51, start: now + 0.18, duration: 0.85, gain: 0.08 });
    this.playTone(ctx, {
      freq: 293.66,
      endFreq: 293.66,
      duration: 0.8,
      gain: 0.08,
      type: 'sine',
      start: now + 0.18,
    });
  }

  playCountdownTick(step = 3): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const freq = step === 1 ? 587.33 : step === 2 ? 493.88 : 440;
    this.playTone(ctx, {
      freq,
      endFreq: freq * 1.02,
      duration: 0.18,
      gain: 0.13,
      type: 'sine',
      start: now,
    });
  }

  playCountdownGo(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.playTone(ctx, { freq: 587.33, endFreq: 587.33, duration: 0.34, gain: 0.14, type: 'sine', start: now });
    this.playTone(ctx, { freq: 880, endFreq: 880, duration: 0.44, gain: 0.13, type: 'sine', start: now + 0.05 });
  }

  playStageClear(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // Impacto grave suave + motivo de 4 notas em marimba de vidro + shimmer Dmaj9
    this.playTone(ctx, { freq: 135, endFreq: 54, duration: 0.18, gain: 0.19, type: 'sine', start: now });
    this.playWarmBell(ctx, { freq: 587.33, start: now + 0.04, duration: 0.24, gain: 0.11 });
    this.playWarmBell(ctx, { freq: 739.99, start: now + 0.15, duration: 0.24, gain: 0.11 });
    this.playWarmBell(ctx, { freq: 880.0, start: now + 0.26, duration: 0.28, gain: 0.12 });
    this.playWarmBell(ctx, { freq: 1174.66, start: now + 0.4, duration: 1.05, gain: 0.13 });
    // Cama harmônica Dmaj9
    this.playTone(ctx, { freq: 146.83, endFreq: 146.83, duration: 1.05, gain: 0.14, type: 'sine', start: now + 0.4 });
    this.playWarmBell(ctx, { freq: 440.0, start: now + 0.4, duration: 1.05, gain: 0.06 });
    this.playWarmBell(ctx, { freq: 659.25, start: now + 0.4, duration: 1.05, gain: 0.075 });
    this.playWarmBell(ctx, { freq: 739.99, start: now + 0.4, duration: 1.05, gain: 0.065 });
  }

  playBossAlert(): void {
    const ctx = this.readyCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // Duplo pulso sonar grave + acorde cinematográfico menor-9 (sem sirene estridente)
    this.playTone(ctx, { freq: 92, endFreq: 55, duration: 0.26, gain: 0.18, type: 'sine', start: now });
    this.playWarmBell(ctx, { freq: 587.33, start: now, duration: 0.28, gain: 0.09, shimmer: 0.15 });
    this.playTone(ctx, { freq: 622.25, endFreq: 587.33, duration: 0.22, gain: 0.06, type: 'triangle', start: now });

    this.playTone(ctx, { freq: 92, endFreq: 55, duration: 0.24, gain: 0.18, type: 'sine', start: now + 0.42 });
    this.playWarmBell(ctx, { freq: 587.33, start: now + 0.42, duration: 0.24, gain: 0.09, shimmer: 0.15 });
    this.playTone(ctx, { freq: 622.25, endFreq: 587.33, duration: 0.2, gain: 0.06, type: 'triangle', start: now + 0.42 });

    // Acorde tenso final (D menor 9)
    this.playTone(ctx, { freq: 73.42, endFreq: 73.42, duration: 1.1, gain: 0.17, type: 'triangle', start: now + 0.88 });
    this.playTone(ctx, { freq: 146.83, endFreq: 146.83, duration: 1.1, gain: 0.11, type: 'sine', start: now + 0.88 });
    this.playWarmBell(ctx, { freq: 349.23, start: now + 0.88, duration: 1.05, gain: 0.075, shimmer: 0.12 });
    this.playWarmBell(ctx, { freq: 440.0, start: now + 0.88, duration: 1.05, gain: 0.075, shimmer: 0.12 });
    this.playWarmBell(ctx, { freq: 659.25, start: now + 0.88, duration: 1.05, gain: 0.075, shimmer: 0.12 });
  }

  destroy(): void {
    this.stopAmbient();
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private jitterPitch(spread = 0.04): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  private readyCtx(): AudioContext | null {
    if (this.muted || !this.unlocked || !this.ctx || this.backgroundPaused) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private syncMasterGain(immediate = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : 1;
    this.masterGain.gain.cancelScheduledValues(now);
    if (immediate) {
      this.masterGain.gain.setValueAtTime(target, now);
    } else {
      this.masterGain.gain.setTargetAtTime(target, now, 0.08);
    }
  }

  private stopAmbient(): void {
    this.loadingAmbientLevelId = null;
    if (this.activeAmbientCleanup) {
      this.activeAmbientCleanup();
      this.activeAmbientCleanup = null;
    }
  }

  private async startAmbientForLevel(levelId: string): Promise<void> {
    const requestId = ++this.ambientRequestId;
    this.stopAmbient();
    const ctx = this.ctx;
    if (!ctx || !this.ambientGain) return;

    this.loadingAmbientLevelId = levelId;
    const url = `./audio/ambient-${levelId}.mp3`;
    const buffer = await this.loadMp3Buffer(ctx, url);

    // Garante que esta ainda é a requisição mais recente e estamos na mesma fase após o fetch assíncrono
    if (requestId !== this.ambientRequestId || this.currentLevelId !== levelId || !this.ctx || !this.ambientGain) {
      if (requestId === this.ambientRequestId) {
        this.loadingAmbientLevelId = null;
      }
      return;
    }

    this.stopAmbient();
    this.loadingAmbientLevelId = null;
    if (buffer) {
      this.startMp3Loop(ctx, buffer);
    } else {
      this.startProceduralFluidAmbient(ctx);
    }
  }

  private async loadMp3Buffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    if (this.mp3BufferCache.has(url)) {
      return this.mp3BufferCache.get(url) ?? null;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        this.mp3BufferCache.set(url, null);
        return null;
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) {
        this.mp3BufferCache.set(url, null);
        return null;
      }
      const arrayBuffer = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      this.mp3BufferCache.set(url, decoded);
      return decoded;
    } catch {
      this.mp3BufferCache.set(url, null);
      return null;
    }
  }

  private startMp3Loop(ctx: AudioContext, buffer: AudioBuffer): void {
    if (!this.ambientGain) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const fade = ctx.createGain();
    const now = ctx.currentTime;
    fade.gain.setValueAtTime(0.0001, now);
    fade.gain.exponentialRampToValueAtTime(1, now + 1.5);

    source.connect(fade);
    fade.connect(this.ambientGain);
    source.start(now);

    this.activeAmbientCleanup = () => {
      try {
        source.stop();
        source.disconnect();
        fade.disconnect();
      } catch {
        // Ignora se já parado
      }
    };
  }

  /**
   * Fallback procedural: simula ambiente líquido/amniótico tranquilo do citoplasma
   * usando ruído rosa filtrado com LFO lento (~11s) + drone sub-harmônico muito suave.
   */
  private startProceduralFluidAmbient(ctx: AudioContext): void {
    if (!this.ambientGain) return;
    const now = ctx.currentTime;

    const fluidGain = ctx.createGain();
    fluidGain.gain.setValueAtTime(0.0001, now);
    fluidGain.gain.exponentialRampToValueAtTime(1, now + 1.8);
    fluidGain.connect(this.ambientGain);

    // 1. Camada líquida: ruído filtrado por passa-baixa com LFO lento simulando corrente calma
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = this.getPinkNoiseBuffer(ctx);
    noiseSource.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(210, now);
    lowpass.Q.setValueAtTime(1.4, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.09, now); // Ciclo calmo de ~11 segundos

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(85, now);

    const noiseLevel = ctx.createGain();
    noiseLevel.gain.setValueAtTime(0.24, now);

    lfo.connect(lfoDepth);
    lfoDepth.connect(lowpass.frequency);
    noiseSource.connect(lowpass);
    lowpass.connect(noiseLevel);
    noiseLevel.connect(fluidGain);

    // 2. Camada sub-harmônica abafada (sensação orgânica de imersão celular)
    const droneA = ctx.createOscillator();
    droneA.type = 'sine';
    droneA.frequency.setValueAtTime(65.41, now); // C2 suave

    const droneB = ctx.createOscillator();
    droneB.type = 'sine';
    droneB.frequency.setValueAtTime(98.0, now); // G2 suave

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.06, now);

    droneA.connect(droneGain);
    droneB.connect(droneGain);
    droneGain.connect(fluidGain);

    noiseSource.start(now);
    lfo.start(now);
    droneA.start(now);
    droneB.start(now);

    this.activeAmbientCleanup = () => {
      try {
        noiseSource.stop();
        lfo.stop();
        droneA.stop();
        droneB.stop();
        fluidGain.disconnect();
      } catch {
        // Ignora se já parado
      }
    };
  }

  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }

    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Filtro simples de Paul Kellet para ruído rosa suave (sem chiado agudo)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(
    ctx: AudioContext,
    opts: {
      freq: number;
      endFreq: number;
      duration: number;
      gain: number;
      type: OscillatorType;
      start: number;
    },
  ): void {
    if (!this.sfxGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, opts.start);
    if (opts.endFreq !== opts.freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), opts.start + opts.duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, opts.start);

    env.gain.setValueAtTime(0.0001, opts.start);
    env.gain.linearRampToValueAtTime(opts.gain, opts.start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    osc.start(opts.start);
    osc.stop(opts.start + opts.duration + 0.02);
  }

  private playWarmBell(
    ctx: AudioContext,
    opts: {
      freq: number;
      start: number;
      duration: number;
      gain: number;
      shimmer?: number;
    },
  ): void {
    if (!this.sfxGain) return;
    const fundamental = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(opts.freq, opts.start);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(opts.freq * 2, opts.start);
    overtoneGain.gain.setValueAtTime(opts.shimmer ?? 0.2, opts.start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3600, opts.freq * 5), opts.start);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(700, opts.freq * 1.5),
      opts.start + opts.duration,
    );

    env.gain.setValueAtTime(0.0001, opts.start);
    env.gain.linearRampToValueAtTime(opts.gain, opts.start + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

    fundamental.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    fundamental.start(opts.start);
    overtone.start(opts.start);
    fundamental.stop(opts.start + opts.duration + 0.02);
    overtone.stop(opts.start + opts.duration + 0.02);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    opts: {
      freq: number;
      endFreq?: number;
      q: number;
      duration: number;
      gain: number;
      start: number;
    },
  ): void {
    if (!this.sfxGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getPinkNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opts.freq, opts.start);
    if (opts.endFreq && opts.endFreq !== opts.freq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), opts.start + opts.duration);
    }
    filter.Q.setValueAtTime(opts.q, opts.start);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, opts.start);
    env.gain.linearRampToValueAtTime(opts.gain, opts.start + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    src.start(opts.start);
    src.stop(opts.start + opts.duration + 0.02);
  }
}
