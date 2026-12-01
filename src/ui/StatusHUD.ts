import type { EventBus } from '../core/EventBus';
import type { HudStatusState } from '../core/types';

export interface StatusHUDOptions {
  bus: EventBus;
  onOpenManual: () => void;
  onToggleAudio?: () => boolean;
  initialMuted?: boolean;
  onToggleFullscreen?: () => void;
  initialFullscreen?: boolean;
  fullscreenSupported?: boolean;
  onExitGame?: () => void;
  onZoomChange?: (action: 'in' | 'out' | 'reset') => void;
  onZoomSet?: (scale: number) => void;
}

/**
 * Barra superior minimalista: status vital da célula e acesso ao Manual de Bancada.
 */
export class StatusHUD {
  private readonly root: HTMLElement;
  private readonly dotEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly healthFillEl: HTMLElement;
  private readonly healthValueEl: HTMLElement;
  private readonly glucoseGaugeEl: HTMLElement;
  private readonly glucoseFillEl: HTMLElement;
  private readonly glucoseValueEl: HTMLElement;
  private readonly liveScorePillEl: HTMLElement;
  private readonly liveShieldEl: HTMLElement;
  private readonly liveShieldValEl: HTMLElement;
  private readonly liveLivesEl: HTMLElement;
  private readonly liveLifePips: HTMLElement[];
  private readonly liveScoreValEl: HTMLElement;
  private readonly zoomControlEl: HTMLElement;
  private readonly zoomTriggerBtnEl: HTMLButtonElement;
  private readonly zoomValueEl: HTMLElement;
  private readonly zoomPopoverEl: HTMLElement;
  private readonly zoomSliderEl: HTMLInputElement;
  private readonly zoomResetBtnEl: HTMLButtonElement;
  private readonly audioBtnEl: HTMLButtonElement;
  private readonly fullscreenBtnEl: HTMLButtonElement;
  private readonly manualBtnEl: HTMLButtonElement;
  private readonly manualBadgeEl: HTMLElement;
  private readonly exitBtnEl: HTMLButtonElement;
  private readonly unsubscribers: Array<() => void> = [];
  private currentZoom = 1;
  private prevShield: number | null = null;
  private prevLives: number | null = null;
  private prevScore: number | null = null;
  private prevAttempt: number | null = null;
  private readonly outsideClickHandler: (e: PointerEvent) => void;

  constructor(container: HTMLElement, options: StatusHUDOptions) {
    this.root = document.createElement('header');
    this.root.className = 'status-hud';

    this.root.innerHTML = `
      <div class="status-hud__brand">
        <span class="status-hud__dot" data-severity="ok" aria-hidden="true"></span>
        <div class="status-hud__titles">
          <span class="status-hud__status">Nível 1 · Operon lac</span>
        </div>
      </div>
      <div class="status-hud__metrics">
        <div class="glucose-gauge glucose-gauge--hero" aria-label="Nível de glicose intracelular" data-zone="ideal" hidden>
          <span class="glucose-gauge__label">
            <span class="glucose-gauge__dot" aria-hidden="true"></span>
            GLICOSE
          </span>
          <div class="glucose-gauge__track">
            <span class="glucose-gauge__ideal-band" style="left: 35%; width: 40%" title="Faixa ideal de glicose (35%–75%)"></span>
            <span class="glucose-gauge__mark glucose-gauge__mark--low" style="left: 35%" title="Limiar baixo (35%) — reativa AC e libera LacY"></span>
            <span class="glucose-gauge__mark glucose-gauge__mark--high" style="left: 75%" title="Limiar alto (75%) — inibe AC"></span>
            <div class="glucose-gauge__fill" style="width: 0%"></div>
          </div>
          <span class="glucose-gauge__value">0%</span>
        </div>
        <div class="live-score-pill" hidden title="Escudo protege os 2 primeiros erros · 3 vidas após o escudo · Score até 80 pts na célula + 20 pts bônus no Teste Final" aria-label="Escudo, vidas e score ao vivo">
          <span class="live-shield" data-depleted="false" aria-label="Escudo de exploração">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
              <path d="M12 2L4 5.5v6.2c0 5.1 3.4 9.7 8 10.9 4.6-1.2 8-5.8 8-10.9V5.5L12 2z" />
            </svg>
            <span class="live-shield__value">2/2</span>
          </span>
          <span class="live-lives" aria-label="Vidas restantes">
            <span class="live-life-pip" data-alive="true" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg></span>
            <span class="live-life-pip" data-alive="true" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg></span>
            <span class="live-life-pip" data-alive="true" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg></span>
          </span>
          <span class="live-score__value">30 pts</span>
        </div>
        <div class="health-gauge health-gauge--secondary" aria-label="Homeostase energética">
          <span class="health-gauge__label">ATP</span>
          <div class="health-gauge__track">
            <div class="health-gauge__fill" style="width: 100%"></div>
          </div>
          <span class="health-gauge__value">100%</span>
        </div>
      </div>
      <div class="status-hud__actions">
        <div class="hud-zoom-control" data-open="false">
          <button type="button" class="hud-zoom-trigger" aria-label="Controle de zoom (clique para slider ou arraste para ajustar)" title="Zoom: clique ou arraste">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <span class="hud-zoom-trigger__val">1&times;</span>
          </button>
          <div class="hud-zoom-popover" role="group" aria-label="Ajuste de zoom">
            <input type="range" class="hud-zoom-slider" min="1" max="2.4" step="0.05" value="1" aria-label="Nível de zoom" />
            <button type="button" class="hud-zoom-reset" aria-label="Resetar zoom">1&times;</button>
          </div>
        </div>
        <button type="button" class="hud-audio-btn" aria-label="Alternar som" title="Som / Mudo">
          <svg class="hud-audio-btn__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path class="audio-wave" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path class="audio-wave" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        </button>
        <button type="button" class="hud-fullscreen-btn" data-fullscreen="false" aria-label="Tela cheia (F)" title="Tela cheia (F)">
          <svg class="hud-fs-icon hud-fs-icon--enter" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 3 21 3 21 9" />
            <polyline points="9 21 3 21 3 15" />
            <line x1="21" y1="3" x2="14" y2="10" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
          <svg class="hud-fs-icon hud-fs-icon--exit" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="4 14 10 14 10 20" />
            <polyline points="20 10 14 10 14 4" />
            <line x1="14" y1="10" x2="21" y2="3" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
        </button>
        <button type="button" class="hud-manual-btn" data-open="false" aria-haspopup="dialog" aria-label="Abrir Lab Notes">
          <svg class="hud-notebook-icon hud-notebook-icon--closed" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
          </svg>
          <svg class="hud-notebook-icon hud-notebook-icon--open" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
          </svg>
          <span class="hud-manual-btn__label">Lab Notes</span>
          <span class="hud-manual-btn__badge">0</span>
        </button>
        <button type="button" class="hud-exit-btn" aria-label="Opções de saída (tela cheia / menu inicial)" title="Opções de saída (tela cheia / menu inicial)">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    `;

    this.dotEl = this.root.querySelector('.status-hud__dot') as HTMLElement;
    this.statusEl = this.root.querySelector('.status-hud__status') as HTMLElement;
    this.healthFillEl = this.root.querySelector('.health-gauge__fill') as HTMLElement;
    this.healthValueEl = this.root.querySelector('.health-gauge__value') as HTMLElement;
    this.glucoseGaugeEl = this.root.querySelector('.glucose-gauge') as HTMLElement;
    this.glucoseFillEl = this.root.querySelector('.glucose-gauge__fill') as HTMLElement;
    this.glucoseValueEl = this.root.querySelector('.glucose-gauge__value') as HTMLElement;
    this.liveScorePillEl = this.root.querySelector('.live-score-pill') as HTMLElement;
    this.liveShieldEl = this.root.querySelector('.live-shield') as HTMLElement;
    this.liveShieldValEl = this.root.querySelector('.live-shield__value') as HTMLElement;
    this.liveLivesEl = this.root.querySelector('.live-lives') as HTMLElement;
    this.liveLifePips = [...this.root.querySelectorAll<HTMLElement>('.live-life-pip')];
    this.liveScoreValEl = this.root.querySelector('.live-score__value') as HTMLElement;
    this.zoomControlEl = this.root.querySelector('.hud-zoom-control') as HTMLElement;
    this.zoomTriggerBtnEl = this.root.querySelector('.hud-zoom-trigger') as HTMLButtonElement;
    this.zoomValueEl = this.root.querySelector('.hud-zoom-trigger__val') as HTMLElement;
    this.zoomPopoverEl = this.root.querySelector('.hud-zoom-popover') as HTMLElement;
    this.zoomSliderEl = this.root.querySelector('.hud-zoom-slider') as HTMLInputElement;
    this.zoomResetBtnEl = this.root.querySelector('.hud-zoom-reset') as HTMLButtonElement;
    this.audioBtnEl = this.root.querySelector('.hud-audio-btn') as HTMLButtonElement;
    this.fullscreenBtnEl = this.root.querySelector('.hud-fullscreen-btn') as HTMLButtonElement;
    this.manualBtnEl = this.root.querySelector('.hud-manual-btn') as HTMLButtonElement;
    this.manualBadgeEl = this.root.querySelector('.hud-manual-btn__badge') as HTMLElement;
    this.exitBtnEl = this.root.querySelector('.hud-exit-btn') as HTMLButtonElement;

    const applyZoom = (nextScale: number): void => {
      const clamped = Math.max(1, Math.min(2.4, nextScale));
      if (options.onZoomSet) {
        options.onZoomSet(clamped);
      } else if (options.onZoomChange) {
        options.onZoomChange(clamped <= 1.01 ? 'reset' : clamped > this.currentZoom ? 'in' : 'out');
      }
    };

    // Segurar e arrastar no botão de zoom ajusta diretamente; clique simples abre/fecha o slider
    let dragStartX = 0;
    let dragStartZoom = 1;
    let didDragZoom = false;
    let pointerActive = false;

    this.zoomTriggerBtnEl.addEventListener('pointerdown', (e) => {
      pointerActive = true;
      didDragZoom = false;
      dragStartX = e.clientX;
      dragStartZoom = this.currentZoom;
      this.zoomTriggerBtnEl.setPointerCapture(e.pointerId);
    });

    this.zoomTriggerBtnEl.addEventListener('pointermove', (e) => {
      if (!pointerActive) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 6) {
        didDragZoom = true;
        applyZoom(dragStartZoom + dx * 0.012);
      }
    });

    const endZoomDrag = (): void => {
      pointerActive = false;
    };
    this.zoomTriggerBtnEl.addEventListener('pointerup', endZoomDrag);
    this.zoomTriggerBtnEl.addEventListener('pointercancel', endZoomDrag);

    this.zoomTriggerBtnEl.addEventListener('click', () => {
      if (didDragZoom) {
        didDragZoom = false;
        return;
      }
      const isOpen = this.zoomControlEl.dataset.open === 'true';
      this.zoomControlEl.dataset.open = isOpen ? 'false' : 'true';
    });

    this.zoomTriggerBtnEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        applyZoom(this.currentZoom + (e.deltaY < 0 ? 0.15 : -0.15));
      },
      { passive: false },
    );

    this.zoomSliderEl.addEventListener('input', () => {
      applyZoom(Number.parseFloat(this.zoomSliderEl.value));
    });

    this.zoomResetBtnEl.addEventListener('click', () => {
      applyZoom(1);
    });

    this.outsideClickHandler = (e: PointerEvent) => {
      if (!this.zoomControlEl.contains(e.target as Node)) {
        this.zoomControlEl.dataset.open = 'false';
      }
    };
    document.addEventListener('pointerdown', this.outsideClickHandler);

    this.setAudioMuted(Boolean(options.initialMuted));
    this.audioBtnEl.addEventListener('click', () => {
      if (options.onToggleAudio) {
        const muted = options.onToggleAudio();
        this.setAudioMuted(muted);
      }
    });

    if (options.fullscreenSupported === false) {
      this.fullscreenBtnEl.hidden = true;
    }
    this.setFullscreen(Boolean(options.initialFullscreen));
    this.fullscreenBtnEl.addEventListener('click', () => {
      options.onToggleFullscreen?.();
    });

    this.manualBtnEl.addEventListener('click', () => {
      this.setManualHint(false);
      options.onOpenManual();
    });

    this.exitBtnEl.addEventListener('click', () => {
      options.onExitGame?.();
    });

    this.unsubscribers.push(
      options.bus.on('hud:update', (state) => this.update(state)),
      options.bus.on('manual:hint', () => this.setManualHint(true)),
      options.bus.on('manual:opened', () => this.setManualOpen(true)),
      options.bus.on('manual:closed', () => this.setManualOpen(false)),
      options.bus.on('notebook:count', ({ count }) => {
        this.setManualCount(count);
      }),
    );

    container.appendChild(this.root);
  }

  update(state: HudStatusState): void {
    const clampedHealth = Math.max(0, Math.min(100, Math.round(state.cellHealth)));
    const phase = state.phase ?? 'crisis';
    this.statusEl.textContent = state.levelLabel;
    this.dotEl.dataset.severity = state.severity;
    this.root.dataset.phase = phase;
    this.healthFillEl.style.width = `${clampedHealth}%`;
    this.healthFillEl.dataset.low = clampedHealth < 45 ? 'true' : 'false';
    this.healthFillEl.dataset.phase = phase;
    this.healthValueEl.textContent = `${clampedHealth}%`;

    if (state.glucoseLevel !== undefined) {
      const clampedGlucose = Math.max(0, Math.min(100, Math.round(state.glucoseLevel)));
      const zone = clampedGlucose > 75 ? 'high' : clampedGlucose < 35 ? 'low' : 'ideal';
      this.glucoseGaugeEl.hidden = false;
      this.glucoseGaugeEl.dataset.zone = zone;
      this.glucoseGaugeEl.dataset.phase = phase;
      this.glucoseFillEl.style.width = `${clampedGlucose}%`;
      this.glucoseValueEl.textContent = `${clampedGlucose}%`;
      this.root.dataset.critical =
        (clampedGlucose <= 20 || clampedHealth <= 20) && phase === 'crisis' ? 'true' : 'false';
    } else {
      this.glucoseGaugeEl.hidden = true;
      this.root.dataset.critical = clampedHealth <= 20 && phase === 'crisis' ? 'true' : 'false';
    }

    if (state.liveScore) {
      const ls = state.liveScore;
      this.liveScorePillEl.hidden = false;
      this.liveShieldEl.dataset.depleted = ls.shieldRemaining <= 0 ? 'true' : 'false';
      this.liveShieldValEl.textContent = `${ls.shieldRemaining}/${ls.shieldMax}`;
      this.liveScoreValEl.textContent = `${ls.score} pts`;
      this.liveScorePillEl.dataset.danger = ls.livesRemaining <= 1 ? 'true' : 'false';

      for (let i = 0; i < this.liveLifePips.length; i++) {
        const pip = this.liveLifePips[i];
        const alive = i < ls.livesRemaining;
        pip.dataset.alive = alive ? 'true' : 'false';
      }

      const sameAttempt = this.prevAttempt === ls.attempts;
      if (sameAttempt) {
        if (this.prevShield !== null && ls.shieldRemaining < this.prevShield) {
          this.pulseClass(this.liveShieldEl, 'is-shield-hit', 480);
        }
        if (this.prevLives !== null && ls.livesRemaining < this.prevLives) {
          this.pulseClass(this.liveScorePillEl, 'is-life-lost', 520);
        }
        if (this.prevScore !== null && ls.score > this.prevScore) {
          this.pulseClass(this.liveScoreValEl, 'is-score-pop', 420);
        } else if (this.prevScore !== null && ls.score < this.prevScore) {
          this.pulseClass(this.liveScoreValEl, 'is-score-drop', 420);
        }
      }

      this.prevAttempt = ls.attempts;
      this.prevShield = ls.shieldRemaining;
      this.prevLives = ls.livesRemaining;
      this.prevScore = ls.score;
    } else {
      this.liveScorePillEl.hidden = true;
      this.prevAttempt = null;
      this.prevShield = null;
      this.prevLives = null;
      this.prevScore = null;
    }
  }

  private pulseClass(el: HTMLElement, className: string, durationMs: number): void {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    window.setTimeout(() => {
      el.classList.remove(className);
    }, durationMs);
  }

  setManualCount(count: number): void {
    this.manualBadgeEl.textContent = String(Math.max(0, count));
  }

  setManualHint(active: boolean): void {
    this.manualBtnEl.classList.toggle('is-hint-pulsing', active);
  }

  setManualOpen(open: boolean): void {
    this.manualBtnEl.dataset.open = open ? 'true' : 'false';
  }

  setAudioMuted(muted: boolean): void {
    this.audioBtnEl.dataset.muted = muted ? 'true' : 'false';
    this.audioBtnEl.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.audioBtnEl.title = muted ? 'Ativar som' : 'Silenciar som';
  }

  setFullscreen(active: boolean): void {
    const label = active ? 'Sair da tela cheia (F)' : 'Tela cheia (F)';
    this.fullscreenBtnEl.dataset.fullscreen = active ? 'true' : 'false';
    this.fullscreenBtnEl.setAttribute('aria-pressed', active ? 'true' : 'false');
    this.fullscreenBtnEl.setAttribute('aria-label', label);
    this.fullscreenBtnEl.title = label;
  }

  setZoomScale(scale: number): void {
    this.currentZoom = scale;
    this.zoomValueEl.textContent = `${scale.toFixed(1).replace('.0', '')}×`;
    this.zoomSliderEl.value = scale.toFixed(2);
    this.zoomPopoverEl.dataset.zoomed = scale > 1.02 ? 'true' : 'false';
  }

  getLiveScoreAnchors(): {
    pillEl: HTMLElement;
    scoreEl: HTMLElement;
    shieldEl: HTMLElement;
    livesEl: HTMLElement;
    manualBtnEl: HTMLElement;
    getLifePipEl: (index: number) => HTMLElement | null;
  } {
    return {
      pillEl: this.liveScorePillEl,
      scoreEl: this.liveScoreValEl,
      shieldEl: this.liveShieldEl,
      livesEl: this.liveLivesEl,
      manualBtnEl: this.manualBtnEl,
      getLifePipEl: (index: number) => this.liveLifePips[index] ?? null,
    };
  }

  destroy(): void {
    document.removeEventListener('pointerdown', this.outsideClickHandler);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
    this.root.remove();
  }
}
