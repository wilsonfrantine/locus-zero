import type { ILevel, LevelContext, LevelMetadata } from '../LevelInterface';
import type {
  ActionFeedback,
  BiologicalNudge,
  InvestigativeClue,
  MoleculeId,
  MoleculeSpec,
} from '../../core/types';
import {
  IDEAL_GLUCOSE_MAX,
  IDEAL_GLUCOSE_MIN,
  LacEngine,
  type LacState,
} from './LacEngine';
import {
  LacBossEngine,
  type BossPlasmidId,
  type LacBossState,
} from './LacBossEngine';
import {
  LAC_BOSS_PLASMIDS,
  LAC_BRIEFING,
  LAC_CHALLENGE_BRIEFING,
  LAC_CONCEPT_BANNERS,
  LAC_EXIT_MUTATION,
  LAC_INITIAL_NOTE,
  LAC_LEVEL_ID,
  LAC_REACTION_CALLOUTS,
  LAC_STAGE_CONTEXT_INFO,
  type StageContextInfo,
} from './lacData';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CENTER_CONCEPT_BANNERS = new Set(['DIAUXIC_INTRO', 'DIAUXIC_SHIFT']);

/**
 * Palco SVG BioRender Vivo + Card de Scan + Trava de Saída do Nível 1 (Operon lac).
 */
export class LacView implements ILevel {
  readonly metadata: LevelMetadata = {
    id: LAC_LEVEL_ID,
    order: 1,
    title: 'Operon lac',
    subtitle: 'O Interruptor Bacteriano',
    environment: 'cytoplasm',
  };

  private context: LevelContext | null = null;
  private engine: LacEngine | null = null;
  private unsubscribers: Array<() => void> = [];
  private interactionCleanups: Array<() => void> = [];

  // Referências SVG reutilizáveis (criadas uma única vez em mount)
  private lactoseGateEl!: SVGGElement;
  private glucoseGateEl!: SVGGElement;
  private extLactoseEl!: SVGGElement;
  private extGlucoseEl!: SVGGElement;
  private adenylateCyclaseEl!: SVGGElement;
  private betaGalBasalEl!: SVGGElement;
  private ribosomeGroupEl!: SVGGElement;
  private lactoseDiffusionEl!: SVGGElement;
  private glucoseDiffusionEl!: SVGGElement;
  private laciEl!: SVGGElement;
  private laciPathEl!: SVGPathElement;
  private laciLigandEl!: SVGGElement;
  private capEl!: SVGGElement;
  private campEl!: SVGGElement;
  private capCampEl!: SVGGElement;
  private allolactoseEl!: SVGGElement;
  private rnapEl!: SVGGElement;
  private sigmaEl!: SVGGElement;
  private rnapSigmaEl!: SVGGElement;
  private pdeEl!: SVGGElement;
  private eiiaEl!: SVGGElement;
  private extracellularLactoseEl!: SVGGElement;
  private extracellularGlucoseEl!: SVGGElement;
  private mrnaGroupEl!: SVGGElement;
  private mrnaPathEl!: SVGPathElement;

  private zoneCapEl!: SVGGElement;
  private zonePromoterEl!: SVGGElement;
  private zoneOperatorEl!: SVGGElement;
  private dnaGroupEl!: SVGGElement;
  private capRnapBridgeEl!: SVGGElement;
  private stageRootEl!: SVGGElement;
  private nudgeGuideLayerEl!: SVGGElement;
  private nudgeGuideArcEl!: SVGPathElement;
  private nudgeGuideOriginEl!: SVGCircleElement;

  // Overlays HTML do nível
  private overlayLayer!: HTMLElement;
  private atmosphereEl!: HTMLElement;
  private briefingBackdropEl!: HTMLElement;
  private challengeBriefingBackdropEl!: HTMLElement;
  private focusPopupBackdropEl!: HTMLElement;
  private focusPopupCardEl!: HTMLElement;
  private conceptBannerEl!: HTMLElement;
  private controlNegChipEl!: HTMLElement;
  private controlPosChipEl!: HTMLElement;
  private controlOperonChipEl!: HTMLElement;
  private bottomStatusEl!: HTMLElement;
  private bottomStatusMainEl!: HTMLElement;
  private bottomStatusSepEl!: HTMLElement;
  private bottomStatusActionEl!: HTMLElement;
  private introSceneBarEl!: HTMLElement;
  private introSceneFillEl!: HTMLElement;
  private selectionInspectPillEl!: HTMLElement;
  private feedbackToastEl!: HTMLElement;
  private countdownOverlayEl!: HTMLElement;
  private challengeHudEl!: HTMLElement;
  private challengeHudBadgeEl!: HTMLElement;
  private challengeHudTimeEl!: HTMLElement;
  private challengeHudFillEl!: HTMLElement;
  private challengeHudSubEl!: HTMLElement;
  private autonomousBtnEl!: HTMLButtonElement;
  private exitLockBtnEl!: HTMLButtonElement;
  private bossBackdropEl!: HTMLElement;
  private mutationBackdropEl!: HTMLElement;
  private mutationFeedbackEl!: HTMLElement;
  private mutationFooterEl!: HTMLElement;
  private bossEngine = new LacBossEngine();
  private bossLabPreviewEl!: HTMLElement;
  private bossSvgEl!: SVGSVGElement;
  private bossStimGlucoseBtn!: HTMLButtonElement;
  private bossStimLactoseBtn!: HTMLButtonElement;
  private bossMediumChipEl!: HTMLElement;
  private bossRateChipEl!: HTMLElement;
  private bossEvRepressorEl!: HTMLElement;
  private bossEvGlucoseEl!: HTMLElement;
  private bossEvLactoseEl!: HTMLElement;
  private bossPlasmidGridEl!: HTMLElement;
  private bossLabCleanups: Array<() => void> = [];
  private mutationRetryTimer: number | null = null;
  private tickIntervalId: number | null = null;
  private lastStructuralKey = '';
  private lastAudioMood: 'normal' | 'surge' | 'stabilized' = 'normal';
  private lastNegBound: boolean | null = null;
  private lastPosBound: boolean | null = null;
  private lastTranscriptionRate: string | null = null;
  private lastPhase: LacState['phase'] | null = null;
  private bossPromptShown = false;
  private isCountdownGateActive = false;
  private introCountdownDone = false;
  private countdownTimers = new Set<number>();
  private calloutTimers = new Set<number>();
  private conceptBannerOnDismiss: (() => void) | null = null;
  private idleMs = 0;
  private activeNudgeStepId: string | null = null;
  private activeNudgeLayer: 0 | 1 | 2 = 0;
  private manualOpen = false;
  private nudgePointerResetHandler: (() => void) | null = null;
  private bumpTimer: number | null = null;
  private conceptBannerTimer: number | null = null;
  private conceptBannerHideTimer: number | null = null;
  private conceptBannerRemainingMs = 0;
  private conceptBannerStartedAt = 0;
  private conceptBannerPaused = false;
  private feedbackTimer: number | null = null;
  private feedbackHideTimer: number | null = null;
  private pendingFlySpec: MoleculeSpec | null = null;
  private isBumpingRnap = false;
  private isTravelingRnap = false;
  private hasRenderedOnce = false;
  private prevRepressorBound = true;
  private prevCapCampBound = false;
  private prevRnapBound = false;
  private prevEiiaBound = false;
  private readonly nodeAnimations = new Map<SVGGElement, Animation>();
  private readonly travelTimers = new Set<number>();

  mount(context: LevelContext): void {
    this.context = context;
    const savedDiscovered = context.assessment.getDiscoveredMolecules(LAC_LEVEL_ID);
    this.engine = new LacEngine(savedDiscovered);

    context.assessment.startLevel(LAC_LEVEL_ID);
    this.buildStageSvg(context.stageSvg);
    context.interaction.attachStage(context.stageSvg);
    this.buildOverlays();
    this.bindEvents();
    this.configurePoolCrafting();

    this.renderState(this.engine.getState());
    this.syncPoolAndManual();
    context.bus.emit('notebook:note', { ...LAC_INITIAL_NOTE });
    this.nudgePointerResetHandler = () => {
      this.resetIdleNudge();
    };
    context.stageSvg.addEventListener('pointerdown', this.nudgePointerResetHandler);
    this.startSimulationLoop();
  }

  unmount(): void {
    if (this.nudgePointerResetHandler && this.context?.stageSvg) {
      this.context.stageSvg.removeEventListener('pointerdown', this.nudgePointerResetHandler);
      this.nudgePointerResetHandler = null;
    }
    if (this.tickIntervalId !== null) {
      window.clearInterval(this.tickIntervalId);
      this.tickIntervalId = null;
    }
    if (this.bumpTimer !== null) {
      window.clearTimeout(this.bumpTimer);
      this.bumpTimer = null;
    }
    this.clearTravelTimers();
    this.clearCountdownTimers();
    this.clearReactionCallouts();
    this.cancelAllNodeAnimations();
    this.hasRenderedOnce = false;
    this.isBumpingRnap = false;
    this.isTravelingRnap = false;
    this.idleMs = 0;
    this.activeNudgeStepId = null;
    this.activeNudgeLayer = 0;
    this.manualOpen = false;
    this.lastPhase = null;
    this.lastTranscriptionRate = null;
    this.bossPromptShown = false;
    this.isCountdownGateActive = false;
    this.introCountdownDone = false;
    this.conceptBannerOnDismiss = null;
    if (this.conceptBannerTimer !== null) {
      window.clearTimeout(this.conceptBannerTimer);
      this.conceptBannerTimer = null;
    }
    if (this.conceptBannerHideTimer !== null) {
      window.clearTimeout(this.conceptBannerHideTimer);
      this.conceptBannerHideTimer = null;
    }
    if (this.feedbackTimer !== null) {
      window.clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    if (this.feedbackHideTimer !== null) {
      window.clearTimeout(this.feedbackHideTimer);
      this.feedbackHideTimer = null;
    }
    if (this.mutationRetryTimer !== null) {
      window.clearTimeout(this.mutationRetryTimer);
      this.mutationRetryTimer = null;
    }

    for (const cleanup of this.interactionCleanups) {
      cleanup();
    }
    this.interactionCleanups = [];
    this.clearBossDragCleanups();

    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];

    this.context?.pool.setCraftingZoneResolver(null);
    this.context?.interaction.clearRegistry();
    this.context?.bus.emit('audio:mood', { mood: 'normal' });
    this.atmosphereEl?.remove();
    this.overlayLayer?.remove();
    this.engine = null;
    this.context = null;
  }

  reset(): void {
    if (!this.engine || !this.context) return;
    if (this.bumpTimer !== null) {
      window.clearTimeout(this.bumpTimer);
      this.bumpTimer = null;
    }
    this.clearTravelTimers();
    this.clearCountdownTimers();
    this.clearReactionCallouts();
    this.cancelAllNodeAnimations();
    this.hasRenderedOnce = false;
    this.isBumpingRnap = false;
    this.isTravelingRnap = false;
    this.prevRepressorBound = true;
    this.prevCapCampBound = false;
    this.prevRnapBound = false;
    this.prevEiiaBound = false;
    this.idleMs = 0;
    this.activeNudgeStepId = null;
    this.activeNudgeLayer = 0;
    this.lastPhase = null;
    this.lastTranscriptionRate = null;
    this.bossPromptShown = false;
    this.isCountdownGateActive = false;
    this.introCountdownDone = false;
    this.conceptBannerOnDismiss = null;
    if (this.challengeHudEl) {
      this.challengeHudEl.hidden = true;
    }
    this.closeChallengeBriefingModal();
    this.closeBossEventModal();
    if (this.nudgeGuideLayerEl) {
      this.nudgeGuideLayerEl.setAttribute('hidden', 'true');
    }
    if (this.selectionInspectPillEl) {
      this.selectionInspectPillEl.hidden = true;
    }
    if (this.conceptBannerTimer !== null) {
      window.clearTimeout(this.conceptBannerTimer);
      this.conceptBannerTimer = null;
    }
    if (this.conceptBannerHideTimer !== null) {
      window.clearTimeout(this.conceptBannerHideTimer);
      this.conceptBannerHideTimer = null;
    }
    this.conceptBannerEl.dataset.exiting = 'false';
    this.conceptBannerEl.dataset.visible = 'false';
    this.conceptBannerEl.hidden = true;
    this.lastAudioMood = 'normal';
    this.lastNegBound = null;
    this.lastPosBound = null;
    this.context.bus.emit('audio:mood', { mood: 'normal' });
    this.context.bus.emit('clues:highlight', { clueId: null });
    this.context.interaction.clearSelection();
    const state = this.engine.reset(true);
    this.closeMutationModal();
    this.renderState(state);
    this.syncPoolAndManual();
    this.showFeedback({
      valid: true,
      eventCode: 'LEVEL_RESET',
      message: 'Estado celular reiniciado. Explore os canais e o controle positivo/negativo.',
    });
  }

  private buildStageSvg(svg: SVGSVGElement): void {
    svg.replaceChildren();

    const defs = document.createElementNS(SVG_NS, 'defs');
    defs.innerHTML = `
      <linearGradient id="lac-extracellular-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#9f4a5b" stop-opacity="0.78" />
        <stop offset="55%" stop-color="#7c3646" stop-opacity="0.64" />
        <stop offset="100%" stop-color="#582433" stop-opacity="0.5" />
      </linearGradient>
      <radialGradient id="lac-lumen-glow" cx="50%" cy="0%" r="75%">
        <stop offset="0%" stop-color="#e17c8d" stop-opacity="0.22" />
        <stop offset="60%" stop-color="#9f4a5b" stop-opacity="0.08" />
        <stop offset="100%" stop-color="#582433" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="lac-cytoplasm-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#0b1322" stop-opacity="0.54" />
        <stop offset="55%" stop-color="#0f172a" stop-opacity="0.34" />
        <stop offset="100%" stop-color="#070d18" stop-opacity="0.56" />
      </linearGradient>
      <radialGradient id="lac-cytoplasm-illumination" cx="50%" cy="62%" r="58%">
        <stop offset="0%" stop-color="#1e3a5f" stop-opacity="0.28" />
        <stop offset="52%" stop-color="#0f243d" stop-opacity="0.14" />
        <stop offset="100%" stop-color="#020617" stop-opacity="0.24" />
      </radialGradient>
      <linearGradient id="lac-membrane-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.28" />
        <stop offset="50%" stop-color="#0284c7" stop-opacity="0.16" />
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.28" />
      </linearGradient>
      <linearGradient id="lac-dna-grad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#0ea5e9" />
        <stop offset="50%" stop-color="#38bdf8" />
        <stop offset="100%" stop-color="#0284c7" />
      </linearGradient>
      <linearGradient id="lac-dna-complement-grad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#0284c7" stop-opacity="0.65" />
        <stop offset="50%" stop-color="#7dd3fc" stop-opacity="0.7" />
        <stop offset="100%" stop-color="#0369a1" stop-opacity="0.65" />
      </linearGradient>
      <filter id="lac-soft-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="lac-dna-blur-mid" x="-10%" y="-15%" width="120%" height="130%">
        <feGaussianBlur stdDeviation="1.3" />
      </filter>
      <filter id="lac-dna-blur-far" x="-10%" y="-20%" width="120%" height="140%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
      <clipPath id="lac-roaming-safe-zone">
        <rect x="-1200" y="-500" width="3600" height="490" />
      </clipPath>
      <clipPath id="lac-cytoplasm-roaming-zone">
        <path d="M -1200 390 Q 600 -150 2400 390 L 2400 1200 L -1200 1200 Z" />
      </clipPath>
      <marker id="nudge-arrow-head" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 1 1.5 L 10.5 6 L 1 10.5 z" fill="#38bdf8" />
      </marker>
    `;
    svg.appendChild(defs);

    const root = document.createElementNS(SVG_NS, 'g');
    root.setAttribute('class', 'lac-stage-root');
    this.stageRootEl = root;

    // 1. Meio Extracelular + Citoplasma + Membrana Celular arqueada para cima (de fora a fora)
    const membraneGroup = document.createElementNS(SVG_NS, 'g');
    membraneGroup.setAttribute('class', 'cell-membrane');
    membraneGroup.innerHTML = `
      <!-- Compartimento extracelular (acima da membrana, tom rosado de mucosa/luz intestinal) -->
      <path d="M -1200 -900 L 2400 -900 L 2400 352 Q 600 -188 -1200 352 Z" fill="url(#lac-extracellular-grad)" />
      <path d="M -1200 -900 L 2400 -900 L 2400 352 Q 600 -188 -1200 352 Z" fill="url(#lac-lumen-glow)" />

      <!-- Parede e pregas da mucosa intestinal (vilosidades sutis estáticas ao fundo) -->
      <g class="intestinal-mucosa-wall" aria-hidden="true">
        <path d="M -1200 -240 L 2400 -240 L 2400 -38 Q 2220 -88 2040 -42 Q 1860 6 1680 -46 Q 1500 -94 1320 -44 Q 1140 4 960 -46 Q 780 -96 600 -44 Q 420 8 240 -46 Q 60 -98 -120 -44 Q -300 6 -480 -46 Q -660 -94 -840 -44 Q -1020 4 -1200 -46 Z"
              fill="#be586b" fill-opacity="0.22" />
        <path d="M -1200 -240 L 2400 -240 L 2400 -68 Q 2260 -114 2100 -72 Q 1940 -30 1780 -76 Q 1620 -122 1460 -74 Q 1300 -26 1140 -76 Q 980 -124 820 -74 Q 660 -24 500 -76 Q 340 -126 180 -74 Q 20 -24 -140 -76 Q -300 -124 -460 -74 Q -620 -26 -780 -76 Q -940 -124 -1200 -72 Z"
              fill="#e17c8d" fill-opacity="0.16" />
        <path d="M -1200 -46 Q -1020 4 -840 -44 Q -660 -94 -480 -46 Q -300 6 -120 -44 Q 60 -98 240 -46 Q 420 8 600 -44 Q 780 -96 960 -46 Q 1140 4 1320 -44 Q 1500 -94 1680 -46 Q 1860 6 2040 -42 Q 2220 -88 2400 -38"
              fill="none" stroke="#fda4af" stroke-opacity="0.18" stroke-width="1.6" />
      </g>

      <!-- Faixas de personagens extracelulares espalhados verticalmente acima da área de moléculas (y <= -10) -->
      <g class="extracellular-silhouettes" clip-path="url(#lac-roaming-safe-zone)" aria-hidden="true">
        <g transform="translate(0, -112)">
          <g class="bg-cross-ltr ext-roaming-lane" data-lane="0" style="--cross-duration: 38s; --cross-delay: -6s;"></g>
        </g>
        <g transform="translate(0, -86)">
          <g class="bg-cross-rtl ext-roaming-lane" data-lane="1" style="--cross-duration: 44s; --cross-delay: -20s;"></g>
        </g>
        <g transform="translate(0, -60)">
          <g class="bg-cross-ltr ext-roaming-lane" data-lane="2" style="--cross-duration: 49s; --cross-delay: -34s;"></g>
        </g>
        <g transform="translate(0, -36)">
          <g class="bg-cross-rtl ext-roaming-lane" data-lane="3" style="--cross-duration: 41s; --cross-delay: -11s;"></g>
        </g>
      </g>
      <!-- Compartimento intracelular / citoplasma (abaixo da membrana, profundidade e luz orgânica) -->
      <path d="M -1200 380 Q 600 -160 2400 380 L 2400 1600 L -1200 1600 Z" fill="url(#lac-cytoplasm-grad)" />
      <path d="M -1200 380 Q 600 -160 2400 380 L 2400 1600 L -1200 1600 Z" fill="url(#lac-cytoplasm-illumination)" />

      <!-- Plasmídeos e polirribossomos dentro do palco (acompanham o zoom e ficam restritos ao citoplasma) -->
      <g class="cytoplasm-roaming-layer" clip-path="url(#lac-cytoplasm-roaming-zone)" aria-hidden="true">
        <g transform="translate(0, 265)">
          <g class="bg-cross-rtl" style="--cross-duration: 50s; --cross-delay: -22s;">
            <g class="plasmid-spin">
              <circle cx="0" cy="0" r="15" fill="none" stroke="#7dd3fc" stroke-width="2" />
              <circle cx="0" cy="0" r="11" fill="none" stroke="#38bdf8" stroke-width="1.1" stroke-dasharray="3 3" />
            </g>
          </g>
        </g>
        <g transform="translate(0, 575)">
          <g class="bg-cross-ltr" style="--cross-duration: 44s; --cross-delay: -10s;">
            <g class="plasmid-spin">
              <circle cx="0" cy="0" r="22" fill="none" stroke="#38bdf8" stroke-width="2.2" />
              <circle cx="0" cy="0" r="17" fill="none" stroke="#7dd3fc" stroke-width="1.2" stroke-dasharray="4 3" />
              <path d="M 15 -16 A 22 22 0 0 1 22 0" fill="none" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" />
            </g>
          </g>
        </g>
        <g transform="translate(0, 628)">
          <g class="bg-cross-rtl" style="--cross-duration: 47s; --cross-delay: -16s;">
            <path d="M -52 4 Q -24 -6 4 4 T 56 2" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" />
            <g fill="#64748b">
              <ellipse cx="-34" cy="2" rx="7" ry="5" />
              <ellipse cx="-34" cy="-3" rx="5" ry="3.5" />
              <ellipse cx="-8" cy="-1" rx="7" ry="5" />
              <ellipse cx="-8" cy="-6" rx="5" ry="3.5" />
              <ellipse cx="18" cy="3" rx="7" ry="5" />
              <ellipse cx="18" cy="-2" rx="5" ry="3.5" />
              <ellipse cx="42" cy="1" rx="7" ry="5" />
              <ellipse cx="42" cy="-4" rx="5" ry="3.5" />
            </g>
          </g>
        </g>
      </g>

      <!-- Moléculas de lactose externas difundindo lentamente da direita para a esquerda -->
      <g class="extracellular-lactose" aria-hidden="true">
        <g transform="translate(130, 32)">
          <g class="diffuse-rtl" style="--diffuse-duration: 14s; --diffuse-delay: -2s">
            <polygon points="0,-9 10,0 0,9 -10,0" fill="var(--small-molecule)" fill-opacity="0.82" stroke="#fef3c7" stroke-width="1.2" />
            <polygon points="14,-6 21,0 14,6 7,0" fill="var(--small-molecule)" fill-opacity="0.68" stroke="#fef3c7" stroke-width="1" />
          </g>
        </g>
        <g transform="translate(340, 24)">
          <g class="diffuse-rtl" style="--diffuse-duration: 16s; --diffuse-delay: -7s">
            <polygon points="0,-8 9,0 0,8 -9,0" fill="var(--small-molecule)" fill-opacity="0.78" stroke="#fef3c7" stroke-width="1.2" />
            <polygon points="13,-6 19,0 13,6 7,0" fill="var(--small-molecule)" fill-opacity="0.65" stroke="#fef3c7" stroke-width="1" />
          </g>
        </g>
        <g transform="translate(560, 18)">
          <g class="diffuse-rtl" style="--diffuse-duration: 13s; --diffuse-delay: -4s">
            <polygon points="0,-9 10,0 0,9 -10,0" fill="var(--small-molecule)" fill-opacity="0.85" stroke="#fef3c7" stroke-width="1.2" />
            <polygon points="14,-6 21,0 14,6 7,0" fill="var(--small-molecule)" fill-opacity="0.7" stroke="#fef3c7" stroke-width="1" />
          </g>
        </g>
        <g transform="translate(790, 26)">
          <g class="diffuse-rtl" style="--diffuse-duration: 15s; --diffuse-delay: -10s">
            <polygon points="0,-8 9,0 0,8 -9,0" fill="var(--small-molecule)" fill-opacity="0.8" stroke="#fef3c7" stroke-width="1.2" />
            <polygon points="13,-6 19,0 13,6 7,0" fill="var(--small-molecule)" fill-opacity="0.66" stroke="#fef3c7" stroke-width="1" />
          </g>
        </g>
        <g transform="translate(1030, 38)">
          <g class="diffuse-rtl" style="--diffuse-duration: 14.5s; --diffuse-delay: -5.5s">
            <polygon points="0,-9 10,0 0,9 -10,0" fill="var(--small-molecule)" fill-opacity="0.82" stroke="#fef3c7" stroke-width="1.2" />
            <polygon points="14,-6 21,0 14,6 7,0" fill="var(--small-molecule)" fill-opacity="0.68" stroke="#fef3c7" stroke-width="1" />
          </g>
        </g>
      </g>

      <!-- Moléculas de glicose externas difundindo na fase inicial (Transição Diáuxica) -->
      <g class="extracellular-glucose" aria-hidden="true">
        <g transform="translate(150, 26)">
          <g class="diffuse-ltr" style="--diffuse-duration: 12s; --diffuse-delay: -1s">
            <polygon points="0,-9 8,-4.5 8,4.5 0,9 -8,4.5 -8,-4.5" fill="var(--dna-backbone)" fill-opacity="0.85" stroke="#e0f2fe" stroke-width="1.2" />
          </g>
        </g>
        <g transform="translate(390, 22)">
          <g class="diffuse-ltr" style="--diffuse-duration: 14s; --diffuse-delay: -5s">
            <polygon points="0,-8 7,-4 7,4 0,8 -7,4 -7,-4" fill="var(--dna-backbone)" fill-opacity="0.8" stroke="#e0f2fe" stroke-width="1.2" />
          </g>
        </g>
        <g transform="translate(610, 18)">
          <g class="diffuse-ltr" style="--diffuse-duration: 11.5s; --diffuse-delay: -3.5s">
            <polygon points="0,-9 8,-4.5 8,4.5 0,9 -8,4.5 -8,-4.5" fill="var(--dna-backbone)" fill-opacity="0.88" stroke="#e0f2fe" stroke-width="1.2" />
          </g>
        </g>
        <g transform="translate(835, 24)">
          <g class="diffuse-ltr" style="--diffuse-duration: 13.5s; --diffuse-delay: -8s">
            <polygon points="0,-8 7,-4 7,4 0,8 -7,4 -7,-4" fill="var(--dna-backbone)" fill-opacity="0.82" stroke="#e0f2fe" stroke-width="1.2" />
          </g>
        </g>
        <g transform="translate(1045, 32)">
          <g class="diffuse-ltr" style="--diffuse-duration: 13s; --diffuse-delay: -6s">
            <polygon points="0,-9 8,-4.5 8,4.5 0,9 -8,4.5 -8,-4.5" fill="var(--dna-backbone)" fill-opacity="0.84" stroke="#e0f2fe" stroke-width="1.2" />
          </g>
        </g>
      </g>

      <!-- Bicamada lipídica em arco convexo (de fora a fora na tela) -->
      <path d="M -1200 352 Q 600 -188 2400 352 L 2400 380 Q 600 -160 -1200 380 Z"
            fill="url(#lac-membrane-grad)" />
      <path d="M -1200 352 Q 600 -188 2400 352"
            fill="none" stroke="var(--dna-backbone)" stroke-opacity="0.45" stroke-width="1.8" />
      <path d="M -1200 380 Q 600 -160 2400 380"
            fill="none" stroke="var(--dna-backbone)" stroke-opacity="0.38" stroke-width="1.8" />
    `;

    membraneGroup.appendChild(this.createPhospholipidBilayer());
    this.extracellularLactoseEl = membraneGroup.querySelector('.extracellular-lactose') as SVGGElement;
    this.extracellularGlucoseEl = membraneGroup.querySelector('.extracellular-glucose') as SVGGElement;

    this.lactoseGateEl = this.createChannelNode({
      id: 'channel-lactose',
      x: 340,
      y: 102,
      angle: -2.5,
      label: 'Canal de Lactose',
      accent: 'var(--small-molecule)',
      allowManualClose: false,
      onClose: () => this.handleToggleLactose(),
    });
    this.glucoseGateEl = this.createChannelNode({
      id: 'channel-glucose',
      x: 860,
      y: 102,
      angle: 2.5,
      label: 'Canal de Glicose',
      accent: 'var(--dna-backbone)',
      allowManualClose: true,
      onInspect: () => this.openContextPopup('channel-glucose'),
      onClose: () => this.handleToggleGlucose(),
    });
    membraneGroup.append(this.lactoseGateEl, this.glucoseGateEl);

    // Moléculas externas interativas para contato com os canais
    this.extLactoseEl = this.createExternalLactoseNode();
    this.extGlucoseEl = this.createExternalGlucoseNode();
    membraneGroup.append(this.extLactoseEl, this.extGlucoseEl);

    // Enzimas automáticas de contexto: Adenilato Ciclase (membrana) e β-galactosidase basal (citoplasma)
    this.adenylateCyclaseEl = this.createAdenylateCyclaseNode();
    this.betaGalBasalEl = this.createBetaGalBasalNode();
    membraneGroup.append(this.adenylateCyclaseEl, this.betaGalBasalEl);

    // Difusão citoplasmática de Lactose (direita -> esquerda) e Glicose (esquerda -> direita)
    this.lactoseDiffusionEl = this.createCytoplasmDiffusionGroup('rtl');
    this.glucoseDiffusionEl = this.createCytoplasmDiffusionGroup('ltr');
    membraneGroup.append(this.lactoseDiffusionEl, this.glucoseDiffusionEl);

    // 2. Cromossomo Circular Bacteriano em Perspectiva (fundo) + Dupla Hélice Principal
    const dnaGroup = document.createElementNS(SVG_NS, 'g');
    dnaGroup.setAttribute('class', 'lac-dna-strand');
    dnaGroup.dataset.capBent = 'false';
    this.dnaGroupEl = dnaGroup;
    dnaGroup.appendChild(this.createCircularChromosomeBackdrop());

    const capBendGroup = document.createElementNS(SVG_NS, 'g');
    capBendGroup.setAttribute('class', 'dna-cap-bend-group');
    capBendGroup.innerHTML = `
      <!-- Fita complementar a montante (x=48..378, dobra quando CAP-cAMP encaixa) -->
      <path d="M 48 480
               C 72 480, 86 442, 114 442
               C 142 442, 156 484, 184 484
               C 200 484, 206 486, 215 486
               L 275 486
               C 292 486, 304 442, 326 442
               C 348 442, 358 488, 378 488"
            stroke="url(#lac-dna-complement-grad)" stroke-width="5" stroke-linecap="round" fill="none" />
      <!-- Fita principal a montante (x=48..378) -->
      <path d="M 48 446
               C 72 446, 86 484, 114 484
               C 142 484, 156 444, 184 444
               C 200 444, 206 445, 215 445
               M 275 445
               C 292 445, 304 484, 326 484
               C 348 484, 358 445, 378 445"
            stroke="url(#lac-dna-grad)" stroke-width="6.5" stroke-linecap="round" fill="none" />
    `;
    capBendGroup.appendChild(this.createForegroundBasePairRungs('upstream'));
    dnaGroup.appendChild(capBendGroup);
    dnaGroup.appendChild(this.createForegroundBasePairRungs('downstream'));

    const dnaForeground = document.createElementNS(SVG_NS, 'g');
    dnaForeground.innerHTML = `
      <!-- Fita complementar a jusante (x=378..1172) -->
      <path d="M 378 488
               L 452 488
               C 472 488, 482 442, 502 442
               C 520 442, 526 488, 542 488
               L 598 488
               C 616 488, 624 444, 642 444
               C 652 444, 658 492, 665 492
               H 1118
               C 1134 492, 1146 446, 1172 446"
            stroke="url(#lac-dna-complement-grad)" stroke-width="5" stroke-linecap="round" fill="none" />

      <!-- Fita principal a jusante (x=452..1172) -->
      <path d="M 452 445
               C 472 445, 482 484, 502 484
               C 520 484, 526 445, 542 445
               M 598 445
               C 616 445, 624 484, 642 484
               C 652 484, 658 428, 665 428
               H 1118
               C 1134 428, 1146 480, 1172 480"
            stroke="url(#lac-dna-grad)" stroke-width="6.5" stroke-linecap="round" fill="none" />

      <!-- Pontes de hidrogênio contínuas (opacas) atrás dos genes estruturais -->
      <g class="genes-basepair-backdrop" stroke="var(--dna-backbone)" stroke-opacity="0.14" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        ${Array.from({ length: 32 }, (_, i) => {
          const x = 674 + i * 14;
          return `<line x1="${x}" y1="432" x2="${x}" y2="488" />`;
        }).join('')}
      </g>

      <!-- Cassetes dos genes estruturais lacZ, lacY, lacA (abertura da dupla hélice) -->
      <g class="genes-structural">
        <g class="gene-cassette" data-gene="gene-lacz" role="button" tabindex="0" aria-label="Gene lacZ">
          <rect x="665" y="428" width="145" height="64" rx="12" fill="rgba(56, 189, 248, 0.13)" stroke="var(--dna-backbone)" stroke-width="2" />
          <text x="737" y="465" text-anchor="middle" fill="var(--text-primary)" font-family="var(--font-mono)" font-size="18" font-weight="700">lacZ</text>
        </g>

        <g class="gene-cassette" data-gene="gene-lacy" role="button" tabindex="0" aria-label="Gene lacY">
          <rect x="824" y="428" width="145" height="64" rx="12" fill="rgba(56, 189, 248, 0.13)" stroke="var(--dna-backbone)" stroke-width="2" />
          <text x="896" y="465" text-anchor="middle" fill="var(--text-primary)" font-family="var(--font-mono)" font-size="18" font-weight="700">lacY</text>
        </g>

        <g class="gene-cassette" data-gene="gene-laca" role="button" tabindex="0" aria-label="Gene lacA">
          <rect x="983" y="428" width="135" height="64" rx="12" fill="rgba(56, 189, 248, 0.13)" stroke="var(--dna-backbone)" stroke-width="2" />
          <text x="1050" y="465" text-anchor="middle" fill="var(--text-primary)" font-family="var(--font-mono)" font-size="18" font-weight="700">lacA</text>
        </g>
      </g>
    `;
    dnaGroup.appendChild(dnaForeground);

    for (const geneEl of dnaForeground.querySelectorAll<SVGGElement>('.gene-cassette')) {
      const geneId = geneEl.dataset.gene;
      if (!geneId) continue;
      geneEl.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openContextPopup(geneId);
      });
      geneEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.openContextPopup(geneId);
        }
      });
    }

    // Zonas de encaixe com geometria chave-fechadura e áreas de colisão generosas
    this.zoneCapEl = this.createDnaZone({
      id: 'zone-cap',
      cx: 245,
      cy: 445,
      hitRadius: 60,
      notchPath: 'M 215 445 A 30 30 0 0 0 275 445',
      stroke: 'var(--activator-color)',
      label: 'Sítio CAP',
      labelY: 522,
    });

    this.zonePromoterEl = this.createDnaZone({
      id: 'zone-promoter',
      cx: 415,
      cy: 445,
      hitRadius: 62,
      notchPath: 'M 378 445 V 474 H 452 V 445',
      stroke: 'var(--dna-promoter)',
      label: 'Promotor (P)',
      labelY: 522,
    });

    this.zoneOperatorEl = this.createDnaZone({
      id: 'zone-operator',
      cx: 570,
      cy: 445,
      hitRadius: 62,
      notchPath: 'M 542 445 L 570 477 L 598 445',
      stroke: 'var(--dna-operator)',
      label: 'Operador (O)',
      labelY: 522,
    });

    capBendGroup.appendChild(this.zoneCapEl);
    dnaGroup.append(this.zonePromoterEl, this.zoneOperatorEl);

    // Ponte de recrutamento/estabilização entre CAP-cAMP e RNApol
    this.capRnapBridgeEl = document.createElementNS(SVG_NS, 'g');
    this.capRnapBridgeEl.setAttribute('id', 'cap-rnap-bridge');
    this.capRnapBridgeEl.setAttribute('class', 'cap-rnap-bridge');
    this.capRnapBridgeEl.dataset.active = 'false';
    this.capRnapBridgeEl.innerHTML = `
      <path d="M 282 412 Q 326 382 372 414" fill="none" stroke="var(--activator-color)" stroke-width="3" stroke-dasharray="5 4" stroke-linecap="round" />
      <circle cx="326" cy="397" r="4" fill="#6ee7b7" />
    `;
    dnaGroup.appendChild(this.capRnapBridgeEl);

    // 3. Fita de mRNA policistrônico (animação stroke-dashoffset)
    this.mrnaGroupEl = document.createElementNS(SVG_NS, 'g');
    this.mrnaGroupEl.setAttribute('class', 'lac-mrna-group');
    this.mrnaPathEl = document.createElementNS(SVG_NS, 'path');
    this.mrnaPathEl.setAttribute(
      'd',
      'M 432 414 Q 505 386, 585 386 T 735 386 T 885 386 T 1035 386 T 1118 386',
    );
    this.mrnaPathEl.setAttribute('fill', 'none');
    this.mrnaPathEl.setAttribute('stroke', 'var(--mrna-strand)');
    this.mrnaPathEl.setAttribute('stroke-width', '5');
    this.mrnaPathEl.setAttribute('stroke-linecap', 'round');
    this.mrnaPathEl.setAttribute('class', 'mrna-flow-strand');

    const mrnaTag = document.createElementNS(SVG_NS, 'text');
    mrnaTag.setAttribute('x', '890');
    mrnaTag.setAttribute('y', '334');
    mrnaTag.setAttribute('text-anchor', 'middle');
    mrnaTag.setAttribute('fill', 'var(--mrna-strand)');
    mrnaTag.setAttribute('font-family', 'var(--font-mono)');
    mrnaTag.setAttribute('font-size', '11.5');
    mrnaTag.textContent = 'mRNA policistrônico (lacZ · lacY · lacA)';

    this.ribosomeGroupEl = this.createRibosomeTranslationNode();
    this.mrnaGroupEl.append(this.mrnaPathEl, mrnaTag, this.ribosomeGroupEl);

    // 4. Moléculas no Palco (criadas uma única vez e atualizadas declarativamente)
    this.laciEl = this.createLaciNode();
    this.capEl = this.createCapNode();
    this.campEl = this.createCampNode();
    this.capCampEl = this.createCapCampNode();
    this.allolactoseEl = this.createAllolactoseNode();
    this.rnapEl = this.createRnapNode();
    this.sigmaEl = this.createSigmaNode();
    this.rnapSigmaEl = this.createRnapSigmaNode();
    this.pdeEl = this.createPdeNode();
    this.eiiaEl = this.createEiiaNode();

    this.nudgeGuideLayerEl = document.createElementNS(SVG_NS, 'g');
    this.nudgeGuideLayerEl.setAttribute('class', 'nudge-guide-layer');
    this.nudgeGuideLayerEl.setAttribute('pointer-events', 'none');
    this.nudgeGuideLayerEl.setAttribute('hidden', 'true');

    this.nudgeGuideOriginEl = document.createElementNS(SVG_NS, 'circle');
    this.nudgeGuideOriginEl.setAttribute('class', 'nudge-guide-origin');
    this.nudgeGuideOriginEl.setAttribute('r', '5.5');

    this.nudgeGuideArcEl = document.createElementNS(SVG_NS, 'path');
    this.nudgeGuideArcEl.setAttribute('class', 'nudge-guide-arc');
    this.nudgeGuideArcEl.setAttribute('fill', 'none');
    this.nudgeGuideArcEl.setAttribute('marker-end', 'url(#nudge-arrow-head)');

    this.nudgeGuideLayerEl.append(this.nudgeGuideArcEl, this.nudgeGuideOriginEl);

    root.append(
      membraneGroup,
      dnaGroup,
      this.mrnaGroupEl,
      this.laciEl,
      this.capCampEl,
      this.rnapEl,
      this.rnapSigmaEl,
      this.sigmaEl,
      this.capEl,
      this.campEl,
      this.pdeEl,
      this.eiiaEl,
      this.allolactoseEl,
      this.extLactoseEl,
      this.extGlucoseEl,
      this.nudgeGuideLayerEl,
    );
    svg.appendChild(root);
    this.initExtracellularRoaming(membraneGroup);
  }

  private initExtracellularRoaming(container: SVGGElement): void {
    const templates: string[] = [
      // 0: Streptococcus (cadeia sinuosa de cocos)
      `<g transform="rotate(-10) scale(0.95)">
        <circle cx="-30" cy="4" r="7.5" fill="#fda4af" />
        <circle cx="-15" cy="-2" r="7.5" fill="#fda4af" />
        <circle cx="0" cy="-4" r="7.5" fill="#fda4af" />
        <circle cx="15" cy="1" r="7.5" fill="#fda4af" />
        <circle cx="30" cy="6" r="7" fill="#fda4af" />
        <circle cx="44" cy="3" r="7" fill="#fda4af" />
      </g>`,
      // 1: Staphylococcus / Coccus (cacho)
      `<g transform="scale(0.88)">
        <circle cx="0" cy="0" r="7.5" fill="#fda4af" />
        <circle cx="12" cy="-5" r="7" fill="#fecdd3" />
        <circle cx="13" cy="8" r="7.5" fill="#fda4af" />
        <circle cx="-11" cy="7" r="7" fill="#fecdd3" />
        <circle cx="1" cy="14" r="6.8" fill="#fda4af" />
        <circle cx="-10" cy="-6" r="6.5" fill="#fda4af" />
      </g>`,
      // 2: Diplococo
      `<g transform="rotate(16) scale(0.85)">
        <circle cx="-7" cy="0" r="8" fill="#fecdd3" />
        <circle cx="8" cy="0" r="8" fill="#fda4af" />
      </g>`,
      // 3: Vibrio / Espiroqueta
      `<g transform="rotate(8) scale(0.88)">
        <path d="M -18 4 Q -4 -10 14 2 T 34 -2" fill="none" stroke="#fecdd3" stroke-width="6.5" stroke-linecap="round" />
        <path d="M -18 4 Q -28 10 -36 6" fill="none" stroke="#fecdd3" stroke-width="1.2" stroke-linecap="round" />
      </g>`,
      // 4: Easter egg — E. coli vizinha fugindo de um fago T4
      `<g>
        <g transform="translate(-26, 0) rotate(-4)">
          <rect x="-22" y="-8" width="44" height="16" rx="8" fill="#fda4af" stroke="#fecdd3" stroke-width="1" />
          <path d="M 22 -3 Q 34 -8 44 -2 M 22 3 Q 36 8 46 3" fill="none" stroke="#fecdd3" stroke-width="1" stroke-linecap="round" />
        </g>
        <g transform="translate(36, -2) rotate(-78) scale(0.75)">
          <polygon points="0,-13 9,-6 7,6 -7,6 -9,-6" fill="#fbcfe8" />
          <line x1="0" y1="6" x2="0" y2="18" stroke="#fbcfe8" stroke-width="2" />
          <path d="M 0 18 L -8 24 M 0 18 L 8 24" fill="none" stroke="#fbcfe8" stroke-width="1.2" stroke-linecap="round" />
        </g>
      </g>`,
      // 5: Easter egg — Fago T4 de óculos escuros
      `<g transform="rotate(8) scale(0.92)">
        <polygon points="0,-15 11,-6 9,7 -9,7 -11,-6" fill="#fbcfe8" />
        <rect x="-8" y="-7" width="7" height="4.5" rx="1.2" fill="#0f172a" />
        <rect x="1" y="-7" width="7" height="4.5" rx="1.2" fill="#0f172a" />
        <line x1="-1" y1="-5" x2="1" y2="-5" stroke="#0f172a" stroke-width="1.2" />
        <line x1="0" y1="7" x2="0" y2="21" stroke="#fbcfe8" stroke-width="2" />
        <path d="M 0 21 L -10 28 M 0 21 L 10 28 M 0 21 L -5 30 M 0 21 L 5 30" fill="none" stroke="#fbcfe8" stroke-width="1.2" stroke-linecap="round" />
      </g>`,
      // 6: Easter egg — Micro-tardígrado distante
      `<g transform="rotate(-10) scale(0.72)">
        <ellipse cx="0" cy="0" rx="22" ry="11" fill="#fecdd3" />
        <circle cx="-20" cy="0" r="6" fill="#fecdd3" />
        <path d="M -10 9 L -12 16 M -2 10 L -3 17 M 7 10 L 6 17 M 15 8 L 15 15" fill="none" stroke="#fecdd3" stroke-width="2.6" stroke-linecap="round" />
      </g>`,
    ];

    const lanes = container.querySelectorAll<SVGGElement>('.ext-roaming-lane');
    lanes.forEach((lane, idx) => {
      let currentIdx = (idx * 2) % templates.length;
      lane.innerHTML = templates[currentIdx];

      lane.addEventListener('animationiteration', () => {
        let nextIdx = Math.floor(Math.random() * templates.length);
        if (nextIdx === currentIdx) {
          nextIdx = (nextIdx + 1) % templates.length;
        }
        currentIdx = nextIdx;
        lane.innerHTML = templates[currentIdx];
      });
    });
  }

  private createCircularChromosomeBackdrop(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'circular-chromosome-backdrop chromosome-depth-sway');
    group.setAttribute('aria-hidden', 'true');
    group.style.pointerEvents = 'none';

    const evalCubic = (
      p0: [number, number],
      p1: [number, number],
      p2: [number, number],
      p3: [number, number],
      t: number,
    ): { x: number; y: number; tx: number; ty: number } => {
      const omt = 1 - t;
      const x =
        omt * omt * omt * p0[0] +
        3 * omt * omt * t * p1[0] +
        3 * omt * t * t * p2[0] +
        t * t * t * p3[0];
      const y =
        omt * omt * omt * p0[1] +
        3 * omt * omt * t * p1[1] +
        3 * omt * t * t * p2[1] +
        t * t * t * p3[1];
      const tx =
        3 * omt * omt * (p1[0] - p0[0]) +
        6 * omt * t * (p2[0] - p1[0]) +
        3 * t * t * (p3[0] - p2[0]);
      const ty =
        3 * omt * omt * (p1[1] - p0[1]) +
        6 * omt * t * (p2[1] - p1[1]) +
        3 * t * t * (p3[1] - p2[1]);
      return { x, y, tx, ty };
    };

    const sampleArc = (s: number) => {
      const pt =
        s <= 0.5
          ? evalCubic([48, 463], [-48, 463], [-12, 678], [610, 678], s * 2)
          : evalCubic([610, 678], [1232, 678], [1268, 463], [1172, 463], (s - 0.5) * 2);

      const len = Math.hypot(pt.tx, pt.ty) || 1;
      // Normal perpendicular à curva
      const nx = -pt.ty / len;
      const ny = pt.tx / len;
      const perspective = 1 - 0.72 * Math.sin(Math.PI * s);
      const amp = 17 * perspective;
      const phase = s * Math.PI * 22;
      const offset = amp * Math.cos(phase);

      return {
        x1: pt.x + nx * offset,
        y1: pt.y + ny * offset,
        x2: pt.x - nx * offset,
        y2: pt.y - ny * offset,
        perspective,
      };
    };

    const steps = 84;
    const pts = Array.from({ length: steps + 1 }, (_, i) => sampleArc(i / steps));
    const nearParts: string[] = [];
    const midParts: string[] = [];
    const farParts: string[] = [];

    for (let i = 0; i < steps; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const p = (a.perspective + b.perspective) * 0.5;
      const widthMain = (1.6 + 3.4 * p).toFixed(2);
      const widthComp = (1.3 + 2.6 * p).toFixed(2);
      const opMain = (0.14 + 0.44 * p).toFixed(2);
      const opComp = (0.1 + 0.32 * p).toFixed(2);
      const bucket = p >= 0.72 ? nearParts : p >= 0.45 ? midParts : farParts;

      if (i % 3 === 1) {
        bucket.push(
          `<line x1="${a.x1.toFixed(1)}" y1="${a.y1.toFixed(1)}" x2="${a.x2.toFixed(1)}" y2="${a.y2.toFixed(1)}" stroke="#38bdf8" stroke-opacity="${(0.06 + 0.16 * p).toFixed(2)}" stroke-width="${(0.9 + 1.1 * p).toFixed(2)}" stroke-linecap="round" />`,
        );
      }

      bucket.push(
        `<line x1="${a.x2.toFixed(1)}" y1="${a.y2.toFixed(1)}" x2="${b.x2.toFixed(1)}" y2="${b.y2.toFixed(1)}" stroke="#7dd3fc" stroke-opacity="${opComp}" stroke-width="${widthComp}" stroke-linecap="round" />`,
        `<line x1="${a.x1.toFixed(1)}" y1="${a.y1.toFixed(1)}" x2="${b.x1.toFixed(1)}" y2="${b.y1.toFixed(1)}" stroke="#38bdf8" stroke-opacity="${opMain}" stroke-width="${widthMain}" stroke-linecap="round" />`,
      );
    }

    group.innerHTML = `
      <g class="chromosome-layer chromosome-layer--far" filter="url(#lac-dna-blur-far)">${farParts.join('')}</g>
      <g class="chromosome-layer chromosome-layer--mid" filter="url(#lac-dna-blur-mid)">${midParts.join('')}</g>
      <g class="chromosome-layer chromosome-layer--near">${nearParts.join('')}</g>
    `;
    return group;
  }

  private createPhospholipidBilayer(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'phospholipid-bilayer');
    group.setAttribute('aria-hidden', 'true');

    // Curva externa: P0=(-1200, 352), P1=(600, -188), P2=(2400, 352)
    const parts: string[] = [];
    const total = 150;
    for (let i = 0; i <= total; i++) {
      const t = i / total;
      const omt = 1 - t;
      const x = omt * omt * -1200 + 2 * omt * t * 600 + t * t * 2400;
      if (x < -480 || x > 1680) continue;
      // Pula aberturas dos dois canais de membrana
      if ((x > 288 && x < 392) || (x > 808 && x < 912)) continue;

      const yOuter = omt * omt * 352 + 2 * omt * t * -188 + t * t * 352;
      const yInner = yOuter + 28;
      const dy = 2 * omt * (-188 - 352) + 2 * t * (352 - -188);
      const dx = 3600;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      const ox = x.toFixed(1);
      const oy = yOuter.toFixed(1);
      const ix = (x + nx * 28).toFixed(1);
      const iy = (yInner).toFixed(1);

      const t1x = (x + nx * 12 - 2.2).toFixed(1);
      const t1y = (yOuter + ny * 12).toFixed(1);
      const t2x = (x + nx * 12 + 2.2).toFixed(1);
      const t2y = (yOuter + ny * 12).toFixed(1);

      const b1x = (x + nx * 16 - 2.2).toFixed(1);
      const b1y = (yInner - ny * 12).toFixed(1);
      const b2x = (x + nx * 16 + 2.2).toFixed(1);
      const b2y = (yInner - ny * 12).toFixed(1);

      parts.push(
        `<line x1="${(x - 2.2).toFixed(1)}" y1="${oy}" x2="${t1x}" y2="${t1y}" stroke="#7dd3fc" stroke-opacity="0.34" stroke-width="1.2" />`,
        `<line x1="${(x + 2.2).toFixed(1)}" y1="${oy}" x2="${t2x}" y2="${t2y}" stroke="#7dd3fc" stroke-opacity="0.34" stroke-width="1.2" />`,
        `<line x1="${(Number(ix) - 2.2).toFixed(1)}" y1="${iy}" x2="${b1x}" y2="${b1y}" stroke="#7dd3fc" stroke-opacity="0.3" stroke-width="1.2" />`,
        `<line x1="${(Number(ix) + 2.2).toFixed(1)}" y1="${iy}" x2="${b2x}" y2="${b2y}" stroke="#7dd3fc" stroke-opacity="0.3" stroke-width="1.2" />`,
        `<circle cx="${ox}" cy="${oy}" r="4.2" fill="#38bdf8" fill-opacity="0.55" stroke="#bae6fd" stroke-opacity="0.45" stroke-width="0.9" />`,
        `<circle cx="${ix}" cy="${iy}" r="4.2" fill="#38bdf8" fill-opacity="0.48" stroke="#bae6fd" stroke-opacity="0.38" stroke-width="0.9" />`,
      );
    }

    group.innerHTML = parts.join('');
    return group;
  }

  private createCytoplasmDiffusionGroup(direction: 'rtl' | 'ltr'): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', `cytoplasm-diffusion-${direction}`);
    group.setAttribute('aria-hidden', 'true');
    group.style.display = 'none';

    const seeds =
      direction === 'rtl'
        ? [
            { x: 960, y: 175, dur: '12.5s', delay: '-1s' },
            { x: 760, y: 240, dur: '14.5s', delay: '-5s' },
            { x: 540, y: 195, dur: '13.5s', delay: '-8.5s' },
            { x: 340, y: 270, dur: '15.2s', delay: '-3.2s' },
          ]
        : [
            { x: 260, y: 185, dur: '12.8s', delay: '-1.5s' },
            { x: 480, y: 255, dur: '14.2s', delay: '-6s' },
            { x: 700, y: 190, dur: '13.4s', delay: '-9s' },
            { x: 900, y: 265, dur: '15s', delay: '-3.5s' },
          ];

    const animClass = direction === 'rtl' ? 'diffuse-rtl' : 'diffuse-ltr';
    group.innerHTML = seeds
      .map((s) => {
        if (direction === 'rtl') {
          return `
            <g transform="translate(${s.x}, ${s.y})">
              <g class="${animClass}" style="--diffuse-duration: ${s.dur}; --diffuse-delay: ${s.delay}">
                <polygon points="0,-8 9,0 0,8 -9,0" fill="var(--small-molecule)" fill-opacity="0.65" stroke="#fef3c7" stroke-width="1" />
                <polygon points="12,-5 18,0 12,5 6,0" fill="var(--small-molecule)" fill-opacity="0.5" stroke="#fef3c7" stroke-width="0.9" />
              </g>
            </g>
          `;
        }
        return `
          <g transform="translate(${s.x}, ${s.y})">
            <g class="${animClass}" style="--diffuse-duration: ${s.dur}; --diffuse-delay: ${s.delay}">
              <polygon points="0,-8 7,-4 7,4 0,8 -7,4 -7,-4" fill="var(--dna-backbone)" fill-opacity="0.6" stroke="#e0f2fe" stroke-width="1.1" />
            </g>
          </g>
        `;
      })
      .join('');

    return group;
  }

  private createForegroundBasePairRungs(region: 'upstream' | 'downstream'): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('stroke', 'var(--dna-backbone)');
    group.setAttribute('stroke-opacity', '0.28');
    group.setAttribute('stroke-width', '2.1');
    group.setAttribute('stroke-linecap', 'round');

    type Pt = [number, number];
    const evalY = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
      const omt = 1 - t;
      const x =
        omt * omt * omt * p0[0] +
        3 * omt * omt * t * p1[0] +
        3 * omt * t * t * p2[0] +
        t * t * t * p3[0];
      const y =
        omt * omt * omt * p0[1] +
        3 * omt * omt * t * p1[1] +
        3 * omt * t * t * p2[1] +
        t * t * t * p3[1];
      return [x, y];
    };

    const pairs: Array<{ comp: [Pt, Pt, Pt, Pt]; main: [Pt, Pt, Pt, Pt] }> =
      region === 'upstream'
        ? [
            { comp: [[48, 480], [72, 480], [86, 442], [114, 442]], main: [[48, 446], [72, 446], [86, 484], [114, 484]] },
            { comp: [[114, 442], [142, 442], [156, 484], [184, 484]], main: [[114, 484], [142, 484], [156, 444], [184, 444]] },
            { comp: [[275, 486], [292, 486], [304, 442], [326, 442]], main: [[275, 445], [292, 445], [304, 484], [326, 484]] },
            { comp: [[326, 442], [348, 442], [358, 488], [378, 488]], main: [[326, 484], [348, 484], [358, 445], [378, 445]] },
          ]
        : [
            { comp: [[452, 488], [472, 488], [482, 442], [502, 442]], main: [[452, 445], [472, 445], [482, 484], [502, 484]] },
            { comp: [[502, 442], [520, 442], [526, 488], [542, 488]], main: [[502, 484], [520, 484], [526, 445], [542, 445]] },
            { comp: [[598, 488], [616, 488], [624, 444], [642, 444]], main: [[598, 445], [616, 445], [624, 484], [642, 484]] },
            { comp: [[1118, 492], [1134, 492], [1146, 446], [1172, 446]], main: [[1118, 428], [1134, 428], [1146, 480], [1172, 480]] },
          ];

    const lines: string[] = [];
    for (const seg of pairs) {
      for (const t of [0.22, 0.5, 0.78]) {
        const [x1, y1] = evalY(...seg.comp, t);
        const [x2, y2] = evalY(...seg.main, t);
        if (Math.abs(y1 - y2) < 7) continue;
        lines.push(
          `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" />`,
        );
      }
    }
    group.innerHTML = lines.join('');
    return group;
  }

  private createExternalLactoseNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-ext-lactose');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(220, 48)');
    group.innerHTML = `
      <g class="mol-visual brownian" style="--brownian-duration: 5.2s">
        <circle r="24" fill="var(--small-molecule)" fill-opacity="0.14" stroke="var(--small-molecule)" stroke-opacity="0.35" stroke-width="1.2" />
        <polygon points="-8,-11 4,0 -8,11 -20,0" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="1.6" />
        <polygon points="10,-8 20,0 10,8 0,0" fill="var(--small-molecule)" fill-opacity="0.88" stroke="#fef3c7" stroke-width="1.4" />
        <text y="22" text-anchor="middle" fill="#fde68a" font-family="var(--font-mono)" font-size="9.5" font-weight="700">Lactose</text>
        <circle class="drop-zone-hitarea" r="36" />
      </g>
    `;
    return group;
  }

  private createExternalGlucoseNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-ext-glucose');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(995, 52)');
    group.innerHTML = `
      <g class="mol-visual brownian" style="--brownian-duration: 5.6s; --brownian-delay: -1.8s">
        <circle r="22" fill="var(--dna-backbone)" fill-opacity="0.12" stroke="var(--dna-backbone)" stroke-opacity="0.32" stroke-width="1.2" />
        <polygon points="0,-13 11,-6 11,6 0,13 -11,6 -11,-6" fill="var(--dna-backbone)" stroke="#e0f2fe" stroke-width="1.6" />
        <text y="22" text-anchor="middle" fill="#bae6fd" font-family="var(--font-mono)" font-size="9.5" font-weight="700">Glicose</text>
        <circle class="drop-zone-hitarea" r="36" />
      </g>
    `;
    return group;
  }

  private createAdenylateCyclaseNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'enzyme-ac');
    group.setAttribute('class', 'auto-enzyme');
    group.setAttribute('transform', 'translate(956, 134)');
    group.setAttribute('role', 'button');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', 'Adenilato Ciclase');
    group.dataset.active = 'true';
    group.style.cursor = 'pointer';

    group.innerHTML = `
      <rect x="-36" y="-22" width="72" height="58" rx="12" fill="transparent" />
      <path class="ac-body" d="M -24 -12 C -24 -24, 24 -24, 24 -12 L 28 14 C 28 24, -28 24, -28 14 Z"
            fill="#0f766e" fill-opacity="0.88" stroke="#5eead4" stroke-width="1.8" />
      <text y="2" text-anchor="middle" dominant-baseline="central" fill="#ccfbf1" font-family="var(--font-mono)" font-size="11" font-weight="700">AC</text>
      <text class="ac-status-tag" y="32" text-anchor="middle" fill="#5eead4" font-family="var(--font-mono)" font-size="9.5" font-weight="600">ATP → cAMP</text>
    `;

    group.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openContextPopup('adenylate-cyclase');
    });
    return group;
  }

  private createBetaGalBasalNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'enzyme-betagal-basal');
    group.setAttribute('class', 'auto-enzyme');
    group.setAttribute('transform', 'translate(262, 212)');
    group.setAttribute('role', 'button');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', 'β-galactosidase basal');
    group.dataset.active = 'false';
    group.style.cursor = 'pointer';

    group.innerHTML = `
      <rect x="-44" y="-22" width="88" height="48" rx="12" fill="transparent" />
      <g class="betagal-visual">
        <circle cx="-11" cy="-2" r="11" fill="#4f46e5" fill-opacity="0.85" stroke="#a5b4fc" stroke-width="1.5" />
        <circle cx="11" cy="-2" r="11" fill="#4338ca" fill-opacity="0.85" stroke="#a5b4fc" stroke-width="1.5" />
        <text y="-2" text-anchor="middle" dominant-baseline="central" fill="#eef2ff" font-family="var(--font-mono)" font-size="9.5" font-weight="700">β-gal</text>
      </g>
      <text class="betagal-tag" y="20" text-anchor="middle" fill="#fde68a" font-family="var(--font-mono)" font-size="9" font-weight="600">Lactose → Alolactose</text>
    `;

    group.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openContextPopup('beta-gal-basal');
    });
    return group;
  }

  private createRibosomeTranslationNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'ribosome-group');
    group.setAttribute('class', 'auto-enzyme');
    group.setAttribute('transform', 'translate(765, 384)');
    group.setAttribute('role', 'button');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', 'Ribossomos traduzindo β-galactosidase');
    group.style.cursor = 'pointer';

    group.innerHTML = `
      <rect x="-35" y="-56" width="350" height="78" rx="14" fill="transparent" />

      <!-- Ribossomos montando-se sequencialmente sobre o mRNA e liberando β-galactosidase -->
      <g class="ribosome-unit-1">
        <ellipse cx="0" cy="-12" rx="20" ry="11" fill="#8b5cf6" fill-opacity="0.9" stroke="#ddd6fe" stroke-width="1.5" />
        <ellipse cx="0" cy="2" rx="15" ry="7.5" fill="#7c3aed" fill-opacity="0.92" stroke="#ddd6fe" stroke-width="1.3" />
        <g class="nascent-betagal" transform="translate(0, -28)">
          <circle cx="-5" cy="0" r="6.5" fill="#4f46e5" stroke="#a5b4fc" stroke-width="1.1" />
          <circle cx="5" cy="0" r="6.5" fill="#4338ca" stroke="#a5b4fc" stroke-width="1.1" />
        </g>
      </g>

      <g class="ribosome-unit-2">
        <ellipse cx="0" cy="-12" rx="20" ry="11" fill="#8b5cf6" fill-opacity="0.9" stroke="#ddd6fe" stroke-width="1.5" />
        <ellipse cx="0" cy="2" rx="15" ry="7.5" fill="#7c3aed" fill-opacity="0.92" stroke="#ddd6fe" stroke-width="1.3" />
        <g class="nascent-betagal" transform="translate(0, -28)">
          <circle cx="-5" cy="0" r="6.5" fill="#4f46e5" stroke="#a5b4fc" stroke-width="1.1" />
          <circle cx="5" cy="0" r="6.5" fill="#4338ca" stroke="#a5b4fc" stroke-width="1.1" />
        </g>
      </g>

      <!-- β-galactosidase gerada: Lactose entra de um lado e sai Glicose do outro -->
      <g class="ribosome-product" transform="translate(238, -28)">
        <g class="cleavage-stream">
          <polygon points="-58,-7 -49,0 -58,7 -67,0" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="1" />
          <polygon points="-46,-5 -39,0 -46,5 -53,0" fill="var(--small-molecule)" fill-opacity="0.82" stroke="#fef3c7" stroke-width="0.9" />
          <text x="-31" y="3" fill="#fde68a" font-family="var(--font-mono)" font-size="11">→</text>
        </g>

        <circle cx="-7" cy="0" r="12" fill="#4f46e5" stroke="#a5b4fc" stroke-width="1.4" />
        <circle cx="7" cy="0" r="12" fill="#4338ca" stroke="#a5b4fc" stroke-width="1.4" />
        <text y="0" text-anchor="middle" dominant-baseline="central" fill="#eef2ff" font-family="var(--font-mono)" font-size="8.5" font-weight="700">β-gal</text>

        <g class="cleavage-stream">
          <text x="24" y="3" fill="#7dd3fc" font-family="var(--font-mono)" font-size="11">→</text>
          <polygon points="48,-9 56,-4 56,4 48,9 40,4 40,-4" fill="var(--dna-backbone)" stroke="#e0f2fe" stroke-width="1.3" />
          <text x="48" y="21" text-anchor="middle" fill="#bae6fd" font-family="var(--font-mono)" font-size="9" font-weight="700">Glicose</text>
        </g>
      </g>
    `;

    group.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openContextPopup('ribosome');
    });
    return group;
  }

  private createChannelNode(opts: {
    id: string;
    x: number;
    y: number;
    angle: number;
    label: string;
    accent: string;
    allowManualClose?: boolean;
    onInspect?: () => void;
    onClose: () => void;
  }): SVGGElement {
    const allowManualClose = opts.allowManualClose !== false;
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', opts.id);
    group.setAttribute('class', 'membrane-channel');
    group.setAttribute('transform', `translate(${opts.x}, ${opts.y}) rotate(${opts.angle})`);
    if (opts.onInspect) {
      group.setAttribute('role', 'button');
      group.setAttribute('tabindex', '0');
    }
    group.setAttribute('aria-label', opts.label);
    group.dataset.open = 'false';
    group.dataset.interacted = 'false';

    const shutoffMarkup = allowManualClose
      ? `<g class="channel-shutoff" transform="translate(56, -24)" role="button" tabindex="0" aria-label="Fechar ${opts.label}">
        <circle r="12" fill="#0f172a" stroke="#f43f5e" stroke-width="1.8" />
        <path d="M -4 -4 L 4 4 M 4 -4 L -4 4" stroke="#fda4af" stroke-width="2" stroke-linecap="round" />
      </g>`
      : '';

    group.innerHTML = `
      <rect x="-72" y="-34" width="144" height="76" rx="14" fill="transparent" ${opts.onInspect ? 'cursor="pointer"' : ''} />
      <rect class="channel-pore" x="-16" y="-22" width="32" height="44" rx="6" fill="${opts.accent}" fill-opacity="0" />
      <rect class="channel-body channel-body--left" x="-48" y="-24" width="38" height="48" rx="10" fill="#1e293b" stroke="${opts.accent}" stroke-width="2.4" />
      <rect class="channel-body channel-body--right" x="10" y="-24" width="38" height="48" rx="10" fill="#1e293b" stroke="${opts.accent}" stroke-width="2.4" />
      <line class="channel-gate" x1="-10" y1="0" x2="10" y2="0" stroke="${opts.accent}" stroke-width="5" stroke-linecap="round" />
      <g class="channel-stream">
        <circle class="channel-particle" cx="-5" cy="-34" r="4.8" fill="${opts.accent}" />
        <circle class="channel-particle channel-particle--delayed" cx="5" cy="-42" r="4.2" fill="${opts.accent}" />
        <circle class="channel-particle channel-particle--late" cx="0" cy="-38" r="3.8" fill="${opts.accent}" />
      </g>
      ${shutoffMarkup}
      <text class="channel-name-label" x="0" y="46" text-anchor="middle" fill="var(--text-primary)" font-family="var(--font-ui)" font-size="12.5" font-weight="600">
        ${opts.label}
      </text>
    `;

    const shutoffEl = group.querySelector('.channel-shutoff') as SVGGElement | null;
    if (shutoffEl) {
      shutoffEl.addEventListener('click', (event) => {
        event.stopPropagation();
        if (group.dataset.open === 'true') {
          opts.onClose();
        }
      });
      shutoffEl.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && group.dataset.open === 'true') {
          event.preventDefault();
          event.stopPropagation();
          opts.onClose();
        }
      });
    }

    if (opts.onInspect) {
      const inspectFn = opts.onInspect;
      const trigger = () => {
        group.dataset.interacted = 'true';
        inspectFn();
      };

      group.addEventListener('click', (event) => {
        if (this.context?.interaction.getSelectedMoleculeId()) {
          return;
        }
        event.stopPropagation();
        trigger();
      });
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          trigger();
        }
      });
    }

    return group;
  }

  private createDnaZone(opts: {
    id: string;
    cx: number;
    cy: number;
    hitRadius: number;
    notchPath: string;
    stroke: string;
    label: string;
    labelY: number;
  }): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', opts.id);
    group.setAttribute('class', 'dna-drop-zone');

    const notch = document.createElementNS(SVG_NS, 'path');
    notch.setAttribute('d', opts.notchPath);
    notch.setAttribute('fill', 'rgba(15, 23, 42, 0.88)');
    notch.setAttribute('stroke', opts.stroke);
    notch.setAttribute('stroke-width', '4.5');
    notch.setAttribute('stroke-linejoin', 'round');

    const hit = document.createElementNS(SVG_NS, 'circle');
    hit.setAttribute('class', 'drop-zone-hitarea');
    hit.setAttribute('cx', String(opts.cx));
    hit.setAttribute('cy', String(opts.cy));
    hit.setAttribute('r', String(opts.hitRadius));

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', String(opts.cx));
    label.setAttribute('y', String(opts.labelY));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('fill', opts.stroke);
    label.setAttribute('font-family', 'var(--font-mono)');
    label.setAttribute('font-size', '13');
    label.setAttribute('font-weight', '600');
    label.textContent = opts.label;

    group.append(notch, label, hit);
    return group;
  }

  private createLaciNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-laci');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(570, 412)');
    group.style.cursor = 'pointer';

    const halo = this.createScanHalo('var(--repressor-color)', 46);

    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual');

    // Forma inicial ligada ao Operador: ombro estérico à esquerda bloqueia fisicamente a RNApol + sítio alostérico na porção superior posterior
    this.laciPathEl = document.createElementNS(SVG_NS, 'path');
    this.laciPathEl.setAttribute(
      'd',
      'M -98 2 C -98 -24, -84 -36, -70 -36 L -56 -18 L -42 -36 C -14 -38, 42 -34, 42 -14 L 42 20 C 42 26, 34 26, 24 26 L 0 64 L -24 26 L -92 26 C -98 26, -98 18, -98 2 Z',
    );
    this.laciPathEl.setAttribute('fill', 'var(--repressor-color)');
    this.laciPathEl.setAttribute('stroke', '#fda4af');
    this.laciPathEl.setAttribute('stroke-width', '2.2');
    this.laciPathEl.setAttribute('stroke-linejoin', 'round');

    this.laciLigandEl = document.createElementNS(SVG_NS, 'g');
    this.laciLigandEl.setAttribute('transform', 'translate(-56, -32)');
    this.laciLigandEl.setAttribute('opacity', '0');
    this.laciLigandEl.innerHTML = `
      <polygon points="0,-14 15,0 0,14 -15,0" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="1.5" />
    `;

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', '-20');
    label.setAttribute('y', '2');
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('dominant-baseline', 'central');
    label.setAttribute('fill', '#fff1f2');
    label.setAttribute('font-family', 'var(--font-mono)');
    label.setAttribute('font-size', '14');
    label.setAttribute('font-weight', '700');
    label.textContent = 'LacI';

    const hit = document.createElementNS(SVG_NS, 'circle');
    hit.setAttribute('class', 'drop-zone-hitarea');
    hit.setAttribute('r', '56');

    body.append(this.laciPathEl, this.laciLigandEl, label);
    group.append(halo, body, hit);

    return group;
  }

  private createCapNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-cap');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(165, 225)');

    const halo = this.createScanHalo('var(--activator-color)', 42);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '5.8s');

    // Conformação fechada (não encaixa no Sítio CAP)
    body.innerHTML = `
      <path d="M -34 -18 C -34 -34, 34 -34, 34 -18 L 30 18 C 16 26, -16 26, -30 18 Z"
            fill="var(--activator-color)" fill-opacity="0.82" stroke="#6ee7b7" stroke-width="2.2" />
      <text y="0" text-anchor="middle" dominant-baseline="central" fill="#022c22" font-family="var(--font-mono)" font-size="14" font-weight="700">CAP</text>
      <circle class="drop-zone-hitarea" r="52" />
    `;

    group.append(halo, body);
    return group;
  }

  private createCampNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-camp');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(990, 220)');

    const halo = this.createScanHalo('var(--small-molecule)', 34);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '4.6s');
    body.style.setProperty('--brownian-delay', '-1.4s');

    body.innerHTML = `
      <circle r="24" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="2.2" />
      <circle r="16" fill="none" stroke="#92400e" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="4 3" />
      <text y="0" text-anchor="middle" dominant-baseline="central" fill="#451a03" font-family="var(--font-mono)" font-size="11" font-weight="700">cAMP</text>
      <circle class="drop-zone-hitarea" r="48" />
    `;

    group.append(halo, body);
    return group;
  }

  private createCapCampNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-cap-camp');
    group.setAttribute('transform', 'translate(195, 230)');

    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '5.1s');

    // Conformação aberta com saliência semicircular inferior que encaixa em zone-cap
    body.innerHTML = `
      <path d="M -40 -26 C -32 -40, 32 -40, 40 -26 L 34 14 L 29 14 A 29 29 0 0 1 -29 14 L -34 14 Z"
            fill="var(--activator-color)" stroke="#a7f3d0" stroke-width="2.5" filter="url(#lac-soft-glow)" />
      <circle cx="-22" cy="-26" r="8" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="1.5" />
      <circle cx="22" cy="-26" r="8" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="1.5" />
      <text y="-2" text-anchor="middle" dominant-baseline="central" fill="#022c22" font-family="var(--font-mono)" font-size="11" font-weight="700">CAP-cAMP</text>
    `;

    group.append(body);
    return group;
  }

  private createAllolactoseNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-allolactose');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(370, 255)');

    const halo = this.createScanHalo('var(--small-molecule)', 36);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '4.3s');

    body.innerHTML = `
      <polygon points="0,-24 26,0 0,24 -26,0" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="2.2" />
      <text y="35" text-anchor="middle" fill="#fde68a" font-family="var(--font-mono)" font-size="10" font-weight="700">Alolactose</text>
    `;

    group.append(halo, body);
    return group;
  }

  private createRnapNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-rnap');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(755, 210)');

    const halo = this.createScanHalo('var(--enzyme-core)', 50);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '6.4s');

    // Enzima central (sem Fator σ: não possui o pé específico de reconhecimento do Promotor)
    body.innerHTML = `
      <path d="M -46 -12 C -46 -38, 46 -38, 46 -12 L 42 18 C 20 26, -20 26, -42 18 Z"
            fill="var(--enzyme-core)" fill-opacity="0.86" stroke="#a5b4fc" stroke-width="2.2" stroke-linejoin="round" />
      <text y="-4" text-anchor="middle" dominant-baseline="central" fill="#eef2ff" font-family="var(--font-mono)" font-size="13" font-weight="700">RNApol</text>
      <circle class="drop-zone-hitarea" r="56" />
    `;

    group.append(halo, body);
    return group;
  }

  private createSigmaNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-sigma');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(650, 165)');

    const halo = this.createScanHalo('#c084fc', 36);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '4.8s');
    body.style.setProperty('--brownian-delay', '-0.9s');

    body.innerHTML = `
      <path d="M -22 -14 C -22 -24, 22 -24, 22 -14 L 18 10 L 14 10 L 14 24 L -14 24 L -14 10 L -18 10 Z"
            fill="#a855f7" stroke="#e9d5ff" stroke-width="2" stroke-linejoin="round" />
      <text y="-4" text-anchor="middle" dominant-baseline="central" fill="#faf5ff" font-family="var(--font-mono)" font-size="11.5" font-weight="700">Fator σ</text>
      <circle class="drop-zone-hitarea" r="46" />
    `;

    group.append(halo, body);
    return group;
  }

  private createRnapSigmaNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-rnap-sigma');
    group.setAttribute('transform', 'translate(755, 210)');

    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '6.1s');

    // Holoenzima completa: RNApol + subunidade σ formando o encaixe retangular do Promotor (P)
    body.innerHTML = `
      <path class="rnap-nascent-mrna mrna-flow-strand" d="M -8 -34 Q -24 -64, -6 -92 T -18 -134"
            fill="none" stroke="var(--mrna-strand)" stroke-width="4.5" stroke-linecap="round" opacity="0" />
      <path d="M -50 -14 C -50 -42, 50 -42, 50 -14 L 46 16 L 34 16 L 34 42 L -34 42 L -34 16 L -46 16 Z"
            fill="var(--enzyme-core)" stroke="#a5b4fc" stroke-width="2.4" stroke-linejoin="round" filter="url(#lac-soft-glow)" />
      <path d="M -26 14 L 26 14 L 26 42 L -26 42 Z" fill="#a855f7" fill-opacity="0.92" stroke="#e9d5ff" stroke-width="1.6" />
      <text y="-8" text-anchor="middle" dominant-baseline="central" fill="#eef2ff" font-family="var(--font-mono)" font-size="12.5" font-weight="700">RNApol-σ</text>
    `;

    group.append(body);
    return group;
  }

  private createPdeNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-pde');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(125, 340)');
    group.dataset.ready = 'false';

    const halo = this.createScanHalo('#2dd4bf', 38);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '4.7s');

    body.innerHTML = `
      <path d="M 24 -10 L 4 0 L 24 10 A 26 26 0 1 1 24 -10 Z"
            fill="#0d9488" stroke="#5eead4" stroke-width="2.2" stroke-linejoin="round" />
      <text x="-4" y="-1" text-anchor="middle" dominant-baseline="central" fill="#f0fdfa" font-family="var(--font-mono)" font-size="11.5" font-weight="800">PDE</text>
      <text y="34" text-anchor="middle" fill="#99f6e4" font-family="var(--font-mono)" font-size="8.5" font-weight="600">cAMP → AMP</text>
      <circle class="drop-zone-hitarea" r="48" />
    `;

    group.append(halo, body);
    return group;
  }

  private createEiiaNode(): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'mol-eiia');
    group.setAttribute('class', 'stage-molecule');
    group.setAttribute('transform', 'translate(485, 178)');
    group.dataset.ready = 'false';

    const halo = this.createScanHalo('var(--repressor-color)', 36);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('class', 'mol-visual brownian');
    body.style.setProperty('--brownian-duration', '4.4s');

    body.innerHTML = `
      <path d="M -22 -14 C -10 -22, 10 -22, 22 -14 L 26 8 C 26 18, -26 18, -26 8 Z"
            fill="#e11d48" stroke="#fda4af" stroke-width="2" stroke-linejoin="round" />
      <text y="0" text-anchor="middle" dominant-baseline="central" fill="#fff1f2" font-family="var(--font-mono)" font-size="10.5" font-weight="800">EIIA^Glc</text>
      <text class="eiia-sublabel" y="28" text-anchor="middle" fill="#fecdd3" font-family="var(--font-mono)" font-size="8.2" font-weight="600">Bloq. LacY</text>
      <circle class="drop-zone-hitarea" r="42" />
    `;

    group.append(halo, body);
    return group;
  }

  private createScanHalo(color: string, radius: number): SVGCircleElement {
    const halo = document.createElementNS(SVG_NS, 'circle');
    halo.setAttribute('class', 'scan-glow');
    halo.setAttribute('r', String(radius));
    halo.setAttribute('fill', color);
    halo.setAttribute('fill-opacity', '0.12');
    halo.setAttribute('stroke', color);
    halo.setAttribute('stroke-opacity', '0.28');
    halo.setAttribute('stroke-width', '1.2');
    return halo;
  }

  private buildOverlays(): void {
    const app = document.getElementById('app');
    if (!app) return;

    const viewportEl = app.querySelector('.cell-viewport');
    const bgLayerEl = viewportEl?.querySelector('.cell-bg-layer');
    this.atmosphereEl = document.createElement('div');
    this.atmosphereEl.className = 'cell-atmosphere-overlay';
    this.atmosphereEl.dataset.mood = 'intro';
    this.atmosphereEl.setAttribute('aria-hidden', 'true');
    if (viewportEl && bgLayerEl) {
      bgLayerEl.insertAdjacentElement('afterend', this.atmosphereEl);
    } else if (viewportEl) {
      viewportEl.prepend(this.atmosphereEl);
    }

    this.overlayLayer = document.createElement('div');
    this.overlayLayer.className = 'level-overlay-layer';
    this.overlayLayer.innerHTML = `
      <div class="level-briefing-backdrop" data-open="true">
        <section class="level-briefing-card" role="dialog" aria-modal="true" aria-labelledby="briefing-title">
          <span class="level-briefing-card__eyebrow">${LAC_BRIEFING.eyebrow}</span>
          <h2 class="level-briefing-card__title" id="briefing-title">${LAC_BRIEFING.title}</h2>
          <p class="level-briefing-card__summary">${LAC_BRIEFING.summary}</p>
          <div class="briefing-grid">
            ${LAC_BRIEFING.items
              .map(
                (item) => `
              <div class="briefing-tile" data-tone="${item.tone}">
                <span class="briefing-tile__badge">${item.badge}</span>
                <strong class="briefing-tile__title">${item.title}</strong>
                <span class="briefing-tile__detail">${item.detail}</span>
              </div>`,
              )
              .join('')}
          </div>
          <div class="level-briefing-card__actions">
            <button type="button" class="btn-primary" data-action="enter-cell">${LAC_BRIEFING.ctaLabel}</button>
          </div>
        </section>
      </div>

      <div class="level-briefing-backdrop challenge-briefing-backdrop" data-open="false" hidden>
        <section class="level-briefing-card challenge-briefing-card" role="dialog" aria-modal="true" aria-labelledby="challenge-briefing-title">
          <span class="level-briefing-card__eyebrow challenge-briefing-card__eyebrow">${LAC_CHALLENGE_BRIEFING.eyebrow}</span>
          <h2 class="level-briefing-card__title" id="challenge-briefing-title">${LAC_CHALLENGE_BRIEFING.title}</h2>
          <p class="level-briefing-card__summary">${LAC_CHALLENGE_BRIEFING.summary}</p>
          <div class="briefing-target-strip" aria-hidden="true">
            <span class="briefing-target-strip__label">GLICOSE</span>
            <div class="briefing-target-strip__bar">
              <span class="briefing-target-strip__ideal"><span>35%–75%</span></span>
            </div>
            <span class="briefing-target-strip__pill">⏱ 40s</span>
          </div>
          <div class="level-briefing-card__actions">
            <button type="button" class="btn-primary challenge-briefing-card__cta" data-action="start-challenge">${LAC_CHALLENGE_BRIEFING.ctaLabel}</button>
          </div>
        </section>
      </div>

      <div class="focus-popup-backdrop" data-open="false" hidden>
        <section class="focus-popup" role="dialog" aria-modal="true" aria-labelledby="focus-popup-title"></section>
      </div>
      <div class="control-status-bar" aria-live="polite">
        <div class="control-chip" data-control="negative" data-state="repressed">
          <span class="control-chip__dot" aria-hidden="true"></span>
          <span class="control-chip__label">LacI (Freio):</span>
          <strong class="control-chip__value">BLOQUEANDO</strong>
        </div>
        <div class="control-chip" data-control="positive" data-state="inactive">
          <span class="control-chip__dot" aria-hidden="true"></span>
          <span class="control-chip__label">CAP-cAMP (Acelerador):</span>
          <strong class="control-chip__value">OFF</strong>
        </div>
        <div class="control-chip" data-control="operon" data-state="off">
          <span class="control-chip__dot" aria-hidden="true"></span>
          <span class="control-chip__label">Operon lac:</span>
          <strong class="control-chip__value">OFF</strong>
        </div>
      </div>
      <div class="stage-bottom-status" data-severity="ok" hidden aria-live="polite">
        <span class="stage-bottom-status__dot" aria-hidden="true"></span>
        <span class="stage-bottom-status__main"></span>
        <span class="stage-bottom-status__sep" aria-hidden="true">·</span>
        <span class="stage-bottom-status__action"></span>
      </div>
      <div class="intro-scene-bar" hidden>
        <span class="intro-scene-bar__label">Metabolismo preferencial de glicose...</span>
        <div class="intro-scene-bar__track" aria-hidden="true">
          <div class="intro-scene-bar__fill" style="width: 0%"></div>
        </div>
        <button type="button" class="intro-scene-skip" aria-label="Pular introdução diáuxica">Pular ⏭</button>
      </div>
      <div class="selection-inspect-pill" hidden aria-live="polite"></div>
      <div class="challenge-hud-banner" data-state="ideal" hidden aria-live="polite">
        <div class="challenge-hud-banner__top">
          <span class="challenge-hud-banner__eyebrow">DESAFIO DE HOMEOSTASE</span>
          <span class="challenge-hud-banner__badge">✓ NA FAIXA IDEAL · CONTANDO</span>
        </div>
        <div class="challenge-hud-banner__main">
          <strong class="challenge-hud-banner__time">00s / 40s</strong>
          <div class="challenge-hud-banner__track" aria-hidden="true">
            <div class="challenge-hud-banner__fill" style="width: 0%"></div>
          </div>
        </div>
        <span class="challenge-hud-banner__sub">Mantenha a glicose entre 35% e 75% · Sem setas de guia</span>
      </div>
      <div class="stage-countdown-overlay" hidden aria-live="assertive"></div>
      <div class="concept-banner" hidden data-visible="false" data-placement="center" data-exiting="false" aria-live="polite"></div>
      <div class="feedback-toast" hidden data-visible="false" aria-live="polite"></div>
      <div class="stage-cta-group">
        <button type="button" class="autonomous-mode-cta" data-active="false" hidden>▶ Observar Célula Autônoma</button>
        <button type="button" class="exit-lock-cta" hidden>Avançar para Trava de Saída</button>
      </div>

      <div class="boss-event-backdrop" data-open="false" hidden>
        <section class="boss-event-card" role="dialog" aria-modal="true" aria-labelledby="boss-event-title">
          <span class="boss-event-card__badge">⚠ Evento Crítico · Boss do Nível 1</span>
          <h2 class="boss-event-card__title" id="boss-event-title">Cepa Mutante #42</h2>
          <div class="boss-event-chips" aria-hidden="true">
            <span class="boss-event-chip boss-event-chip--empty">Meio sem Lactose (0%)</span>
            <span class="boss-event-chip boss-event-chip--active">β-gal ON Constitutivo</span>
          </div>
          <p class="boss-event-card__desc">
            Homeostase dominada! Diagnostique a mutação desta cepa para liberar a saída do Nível 1.
          </p>
          <div class="boss-event-card__actions">
            <button type="button" class="btn-primary boss-event-card__cta" data-action="start-boss">Enfrentar Desafio Final</button>
            <button type="button" class="btn-ghost" data-action="dismiss-boss">Observar célula antes</button>
          </div>
        </section>
      </div>

      <div class="mutation-backdrop" data-open="false" hidden>
        <section class="mutation-modal" role="dialog" aria-modal="true" aria-labelledby="mutation-title">
          <div class="mutation-modal__head">
            <span class="mutation-modal__badge">Boss · Trava de Saída · Nível 1</span>
            <h2 class="mutation-modal__title" id="mutation-title">Laboratório da Cepa Mutante #42</h2>
            <p class="mutation-modal__scenario">
              <strong>β-gal está ON sem lactose.</strong> Teste a célula abaixo e aplique o plasmídeo funcional para restaurar o controle!
            </p>
            <div class="boss-stimulus-bar" role="group" aria-label="Estímulos ambientais de teste">
              <button type="button" class="boss-stim-btn" data-boss-action="toggle-glucose" aria-pressed="false">
                + Pulso de Glicose
              </button>
              <button type="button" class="boss-stim-btn" data-boss-action="toggle-lactose" aria-pressed="false">
                + Pulso de Lactose
              </button>
            </div>
            <div class="mutant-preview" data-drop-active="false" aria-label="Palco interativo da Cepa Mutante #42">
              <div class="mutant-preview__bar">
                <span class="mutant-preview__chip mutant-preview__chip--empty boss-chip-medium">Meio: 0% Lactose · 0% Glicose</span>
                <span class="mutant-preview__chip mutant-preview__chip--active boss-chip-rate">β-gal: ON 100% Constitutiva</span>
              </div>
              <svg class="mutant-preview__svg" viewBox="0 0 540 164" data-rate="HIGH" data-rescued="false" role="img" aria-label="Cepa Mutante #42 interativa">
                <line x1="12" y1="32" x2="528" y2="32" stroke="#38bdf8" stroke-opacity="0.38" stroke-width="2" stroke-dasharray="6 4" />
                <text id="boss-ext-label" x="270" y="15" text-anchor="middle" fill="#94a3b8" font-family="var(--font-mono)" font-size="9.5">Meio externo: 0% Lactose · 0% Glicose</text>
                <g id="boss-ext-lactose" hidden pointer-events="none">
                  <g transform="translate(86, 17)"><polygon points="0,-7 8,0 0,7 -8,0" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.2" /></g>
                  <g transform="translate(442, 17)"><polygon points="0,-7 8,0 0,7 -8,0" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.2" /></g>
                </g>
                <g id="boss-ext-glucose" hidden pointer-events="none">
                  <g transform="translate(132, 17)"><polygon points="0,-7 6,-3.5 6,3.5 0,7 -6,3.5 -6,-3.5" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.2" /></g>
                  <g transform="translate(402, 17)"><polygon points="0,-7 6,-3.5 6,3.5 0,7 -6,3.5 -6,-3.5" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.2" /></g>
                </g>
                <line x1="20" y1="124" x2="520" y2="124" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" />
                <rect x="46" y="114" width="52" height="20" rx="5" fill="#0f172a" stroke="#10b981" stroke-width="1.5" />
                <text x="72" y="127" text-anchor="middle" fill="#6ee7b7" font-family="var(--font-mono)" font-size="9.5" font-weight="700">CAP</text>
                <g id="boss-cap-camp" transform="translate(72, 92)" pointer-events="none">
                  <path d="M -20 -6 C -20 -16, 20 -16, 20 -6 L 17 10 L 12 10 A 12 12 0 0 1 -12 10 L -17 10 Z" fill="#10b981" stroke="#a7f3d0" stroke-width="1.5" />
                  <circle cx="-10" cy="-9" r="3.6" fill="#fbbf24" />
                  <circle cx="10" cy="-9" r="3.6" fill="#fbbf24" />
                  <text y="2" text-anchor="middle" fill="#ecfdf5" font-family="var(--font-mono)" font-size="7.2" font-weight="800">CAP+cAMP</text>
                </g>
                <rect x="114" y="114" width="46" height="20" rx="5" fill="#0f172a" stroke="#14b8a6" stroke-width="1.8" />
                <text x="137" y="127" text-anchor="middle" fill="#5eead4" font-family="var(--font-mono)" font-size="10" font-weight="700">P</text>
                <g id="boss-zone-operator" style="cursor: pointer;">
                  <rect x="176" y="113" width="58" height="22" rx="6" fill="rgba(244, 63, 94, 0.14)" stroke="#f43f5e" stroke-width="1.7" stroke-dasharray="4 3" />
                  <text x="205" y="127" text-anchor="middle" fill="#fda4af" font-family="var(--font-mono)" font-size="10" font-weight="700">O</text>
                </g>
                <rect x="250" y="114" width="214" height="20" rx="6" fill="rgba(56, 189, 248, 0.16)" stroke="#38bdf8" stroke-width="1.5" />
                <text x="357" y="127" text-anchor="middle" fill="#e0f2fe" font-family="var(--font-mono)" font-size="10" font-weight="700">lacZ · lacY · lacA</text>
                <g id="boss-transcription-group" pointer-events="none">
                  <path class="mrna-flow-strand" d="M 152 104 Q 230 88 308 96 T 456 94" fill="none" stroke="#c084fc" stroke-width="3.2" stroke-linecap="round" />
                  <g class="mutant-rnap-glide">
                    <rect x="126" y="92" width="44" height="24" rx="10" fill="#6366f1" stroke="#c7d2fe" stroke-width="1.6" />
                    <text x="148" y="107" text-anchor="middle" fill="#eef2ff" font-family="var(--font-mono)" font-size="8.5" font-weight="700">RNApol</text>
                  </g>
                  <g transform="translate(494, 92)">
                    <circle cx="-6" cy="0" r="6" fill="#4f46e5" stroke="#a5b4fc" stroke-width="1.1" />
                    <circle cx="6" cy="0" r="6" fill="#4338ca" stroke="#a5b4fc" stroke-width="1.1" />
                    <text y="16" text-anchor="middle" fill="#c7d2fe" font-family="var(--font-mono)" font-size="8.5" font-weight="700">β-gal</text>
                  </g>
                </g>
                <g id="boss-mutant-laci" transform="translate(205, 62)" style="cursor: grab; touch-action: none;">
                  <g class="boss-mutant-laci__body">
                    <path d="M -26 -10 C -26 -21, 26 -21, 26 -10 L 22 6 L 8 6 L 0 15 L -8 6 L -22 6 Z" fill="#f43f5e" fill-opacity="0.92" stroke="#fecdd3" stroke-width="1.6" />
                    <path d="M -5 -16 L 2 -7 L -4 2" fill="none" stroke="#881337" stroke-width="2" stroke-linecap="round" />
                    <text y="-2" text-anchor="middle" fill="#fff1f2" font-family="var(--font-mono)" font-size="9" font-weight="800">LacI*</text>
                    <text y="24" text-anchor="middle" fill="#fda4af" font-family="var(--font-mono)" font-size="7.5" font-weight="600">Arraste/toque → O</text>
                  </g>
                </g>
                <g id="boss-wildtype-laci" transform="translate(205, 114)" data-visible="false" hidden pointer-events="none">
                  <path d="M -28 -14 C -28 -25, 28 -25, 28 -14 L 24 4 L 10 4 L 0 16 L -10 4 L -24 4 Z" fill="#10b981" stroke="#a7f3d0" stroke-width="1.8" />
                  <text y="-4" text-anchor="middle" fill="#ecfdf5" font-family="var(--font-mono)" font-size="9.5" font-weight="800">LacI+</text>
                </g>
              </svg>
              <div class="boss-evidence-strip">
                <span class="boss-evidence-pill boss-ev-repressor" data-checked="false">LacI* no Operador</span>
                <span class="boss-evidence-pill boss-ev-glucose" data-checked="false">Teste Glicose</span>
                <span class="boss-evidence-pill boss-ev-lactose" data-checked="false">Teste Lactose</span>
              </div>
            </div>
          </div>
          <div class="boss-rescue-section">
            <span class="boss-rescue-label">Conserto Genético (Complementação) — arraste ou clique no plasmídeo para testar na Cepa #42:</span>
            <div class="boss-plasmid-grid"></div>
          </div>
          <div class="mutation-feedback" hidden></div>
          <div class="mutation-footer" hidden></div>
        </section>
      </div>
    `;

    this.briefingBackdropEl = this.overlayLayer.querySelector('.level-briefing-backdrop') as HTMLElement;
    const enterCellBtn = this.overlayLayer.querySelector('[data-action="enter-cell"]') as HTMLButtonElement;
    enterCellBtn.addEventListener('click', () => {
      this.briefingBackdropEl.dataset.open = 'false';
      this.briefingBackdropEl.hidden = true;
      if (this.engine?.getState().phase === 'glucose-intro') {
        this.showConceptBanner('DIAUXIC_INTRO');
      }
    });

    this.challengeBriefingBackdropEl = this.overlayLayer.querySelector('.challenge-briefing-backdrop') as HTMLElement;
    const startChallengeBtn = this.challengeBriefingBackdropEl.querySelector('[data-action="start-challenge"]') as HTMLButtonElement;
    startChallengeBtn.addEventListener('click', () => {
      this.closeChallengeBriefingModal();
      this.startCountdownSequence('VALENDO!');
    });

    this.focusPopupBackdropEl = this.overlayLayer.querySelector('.focus-popup-backdrop') as HTMLElement;
    this.focusPopupCardEl = this.overlayLayer.querySelector('.focus-popup') as HTMLElement;
    this.focusPopupBackdropEl.addEventListener('click', (e) => {
      if (e.target === this.focusPopupBackdropEl) {
        this.closeFocusPopup();
      }
    });
    this.controlNegChipEl = this.overlayLayer.querySelector('[data-control="negative"]') as HTMLElement;
    this.controlPosChipEl = this.overlayLayer.querySelector('[data-control="positive"]') as HTMLElement;
    this.controlOperonChipEl = this.overlayLayer.querySelector('[data-control="operon"]') as HTMLElement;
    this.bottomStatusEl = this.overlayLayer.querySelector('.stage-bottom-status') as HTMLElement;
    this.bottomStatusMainEl = this.overlayLayer.querySelector('.stage-bottom-status__main') as HTMLElement;
    this.bottomStatusSepEl = this.overlayLayer.querySelector('.stage-bottom-status__sep') as HTMLElement;
    this.bottomStatusActionEl = this.overlayLayer.querySelector('.stage-bottom-status__action') as HTMLElement;
    this.introSceneBarEl = this.overlayLayer.querySelector('.intro-scene-bar') as HTMLElement;
    this.introSceneFillEl = this.overlayLayer.querySelector('.intro-scene-bar__fill') as HTMLElement;
    this.selectionInspectPillEl = this.overlayLayer.querySelector('.selection-inspect-pill') as HTMLElement;
    const skipIntroBtn = this.overlayLayer.querySelector('.intro-scene-skip') as HTMLButtonElement;
    skipIntroBtn.addEventListener('click', () => this.handleSkipIntro());

    this.conceptBannerEl = this.overlayLayer.querySelector('.concept-banner') as HTMLElement;
    this.feedbackToastEl = this.overlayLayer.querySelector('.feedback-toast') as HTMLElement;
    this.countdownOverlayEl = this.overlayLayer.querySelector('.stage-countdown-overlay') as HTMLElement;
    this.challengeHudEl = this.overlayLayer.querySelector('.challenge-hud-banner') as HTMLElement;
    this.challengeHudBadgeEl = this.challengeHudEl.querySelector('.challenge-hud-banner__badge') as HTMLElement;
    this.challengeHudTimeEl = this.challengeHudEl.querySelector('.challenge-hud-banner__time') as HTMLElement;
    this.challengeHudFillEl = this.challengeHudEl.querySelector('.challenge-hud-banner__fill') as HTMLElement;
    this.challengeHudSubEl = this.challengeHudEl.querySelector('.challenge-hud-banner__sub') as HTMLElement;
    this.autonomousBtnEl = this.overlayLayer.querySelector('.autonomous-mode-cta') as HTMLButtonElement;
    this.exitLockBtnEl = this.overlayLayer.querySelector('.exit-lock-cta') as HTMLButtonElement;
    this.bossBackdropEl = this.overlayLayer.querySelector('.boss-event-backdrop') as HTMLElement;
    this.mutationBackdropEl = this.overlayLayer.querySelector('.mutation-backdrop') as HTMLElement;
    this.mutationFeedbackEl = this.overlayLayer.querySelector('.mutation-feedback') as HTMLElement;
    this.mutationFooterEl = this.overlayLayer.querySelector('.mutation-footer') as HTMLElement;
    this.bossLabPreviewEl = this.mutationBackdropEl.querySelector('.mutant-preview') as HTMLElement;
    this.bossSvgEl = this.mutationBackdropEl.querySelector('.mutant-preview__svg') as SVGSVGElement;
    this.bossStimGlucoseBtn = this.mutationBackdropEl.querySelector('[data-boss-action="toggle-glucose"]') as HTMLButtonElement;
    this.bossStimLactoseBtn = this.mutationBackdropEl.querySelector('[data-boss-action="toggle-lactose"]') as HTMLButtonElement;
    this.bossMediumChipEl = this.mutationBackdropEl.querySelector('.boss-chip-medium') as HTMLElement;
    this.bossRateChipEl = this.mutationBackdropEl.querySelector('.boss-chip-rate') as HTMLElement;
    this.bossEvRepressorEl = this.mutationBackdropEl.querySelector('.boss-ev-repressor') as HTMLElement;
    this.bossEvGlucoseEl = this.mutationBackdropEl.querySelector('.boss-ev-glucose') as HTMLElement;
    this.bossEvLactoseEl = this.mutationBackdropEl.querySelector('.boss-ev-lactose') as HTMLElement;
    this.bossPlasmidGridEl = this.mutationBackdropEl.querySelector('.boss-plasmid-grid') as HTMLElement;

    const startBossBtn = this.bossBackdropEl.querySelector('[data-action="start-boss"]') as HTMLButtonElement;
    const dismissBossBtn = this.bossBackdropEl.querySelector('[data-action="dismiss-boss"]') as HTMLButtonElement;
    startBossBtn.addEventListener('click', () => {
      this.closeBossEventModal();
      this.openMutationModal();
    });
    dismissBossBtn.addEventListener('click', () => {
      this.closeBossEventModal();
    });

    this.bindBossLabInteractions();

    this.autonomousBtnEl.addEventListener('click', () => this.toggleAutonomousMode());
    this.exitLockBtnEl.addEventListener('click', () => this.openMutationModal());

    app.appendChild(this.overlayLayer);
  }

  private bindEvents(): void {
    if (!this.context) return;

    this.unsubscribers.push(
      this.context.bus.on('interaction:scan', ({ moleculeId }) => {
        this.handleScan(moleculeId);
      }),
      this.context.bus.on('interaction:discover', ({ moleculeId }) => {
        this.handleSilentDiscover(moleculeId);
      }),
      this.context.bus.on('pool:inspect', ({ moleculeId }) => {
        if (!this.engine) return;
        const spec = this.engine.getMoleculeSpecs().find((m) => m.id === moleculeId);
        if (spec) {
          this.pendingFlySpec = null;
          this.showMoleculeFocusPopup(spec);
        }
      }),
      this.context.bus.on('clues:inspect', ({ clue }) => {
        this.showClueFocusPopup(clue);
      }),
      this.context.bus.on('interaction:apply', ({ moleculeId, targetZoneId }) => {
        this.handleApply(moleculeId, targetZoneId);
      }),
      this.context.bus.on('interaction:selection-changed', ({ moleculeId }) => {
        this.resetIdleNudge();
        this.updateSelectionInspectPill(moleculeId);
      }),
      this.context.bus.on('manual:opened', () => {
        this.manualOpen = true;
      }),
      this.context.bus.on('manual:closed', () => {
        this.manualOpen = false;
      }),
    );
  }

  private configurePoolCrafting(): void {
    this.context?.pool.setCraftingZoneResolver((moleculeId) => {
      if (moleculeId === 'cap') {
        return {
          zoneId: 'pool-craft-cap',
          accepts: (draggedId) => draggedId === 'camp',
        };
      }
      if (moleculeId === 'camp') {
        return {
          zoneId: 'pool-craft-camp',
          accepts: (draggedId) => draggedId === 'cap',
        };
      }
      return null;
    });
  }

  private handleScan(moleculeId: MoleculeId): void {
    if (!this.engine || !this.context) return;
    const result = this.engine.discoverMolecule(moleculeId);
    if (!result.spec) return;

    if (result.newlyDiscovered) {
      this.context.assessment.recordMoleculeDiscovered(LAC_LEVEL_ID, moleculeId);
      this.pendingFlySpec = result.spec;
    } else {
      this.pendingFlySpec = null;
    }

    this.renderState(result.state);
    this.syncPoolAndManual();
    this.showMoleculeFocusPopup(result.spec);
  }

  private handleSilentDiscover(moleculeId: MoleculeId): void {
    if (!this.engine || !this.context) return;
    const result = this.engine.discoverMolecule(moleculeId);
    if (result.newlyDiscovered && result.spec) {
      this.context.assessment.recordMoleculeDiscovered(LAC_LEVEL_ID, moleculeId);
      const molEl = this.getStageElementById(moleculeId);
      if (molEl instanceof SVGGElement) {
        this.setHaloVisible(molEl, false);
      }
      this.syncPoolAndManual();
      this.animateCopyToPool(result.spec);
    }
  }

  private handleSkipIntro(): void {
    if (!this.engine || !this.context) return;
    const result = this.engine.skipGlucoseIntro();
    this.context.bus.emit('feedback:action', result.feedback);
    if (result.feedback.eventCode === 'DIAUXIC_SHIFT' && !this.introCountdownDone) {
      this.introCountdownDone = true;
      this.isCountdownGateActive = true;
    }
    this.renderState(result.state);
    this.syncPoolAndManual();
    if (result.feedback.eventCode === 'DIAUXIC_SHIFT') {
      this.presentBannerWithCountdown('DIAUXIC_SHIFT', 'START!');
    } else if (!this.showConceptBanner(result.feedback.eventCode)) {
      this.showFeedback(result.feedback);
    }
    this.spawnFeedbackParticles(result.feedback.eventCode);
  }

  private handleToggleLactose(): void {
    if (!this.engine || !this.context) return;
    this.resetIdleNudge();
    const result = this.engine.toggleLactoseChannel();
    if (!result.state.allolactoseAvailable && this.context.interaction.getSelectedMoleculeId() === 'allolactose') {
      this.context.interaction.clearSelection();
    }
    this.context.bus.emit('feedback:action', result.feedback);
    this.renderState(result.state);
    this.syncPoolAndManual();
    if (!this.showConceptBanner(result.feedback.eventCode)) {
      this.showFeedback(result.feedback);
    }
  }

  private handleToggleGlucose(): void {
    if (!this.engine || !this.context) return;
    this.resetIdleNudge();
    const result = this.engine.toggleGlucoseChannel();
    const selected = this.context.interaction.getSelectedMoleculeId();
    if (!result.state.campAvailable && (selected === 'camp' || selected === 'cap-camp')) {
      this.context.interaction.clearSelection();
    }
    if (result.feedback.eventCode === 'CHALLENGE_STARTED') {
      this.isCountdownGateActive = true;
    }
    this.context.bus.emit('feedback:action', result.feedback);
    this.renderState(result.state);
    this.syncPoolAndManual();
    if (result.feedback.eventCode === 'CHALLENGE_STARTED') {
      this.playStageClearSequence(() => this.openChallengeBriefingModal());
    } else if (!this.showConceptBanner(result.feedback.eventCode)) {
      this.showFeedback(result.feedback);
    }
  }

  private handleApply(moleculeId: MoleculeId, targetZoneId: string): void {
    if (!this.engine || !this.context) return;

    const result = this.engine.applyMolecule(moleculeId, targetZoneId);
    let escalateToLayer2 = false;
    if (result.recordInTelemetry) {
      const telemetry = this.context.assessment.recordAction(
        LAC_LEVEL_ID,
        result.feedback.valid,
        result.feedback.hintMoleculeId,
      );
      if (telemetry.shouldHighlightManual) {
        escalateToLayer2 = true;
        this.context.bus.emit('manual:hint', {
          moleculeId: result.feedback.hintMoleculeId,
          consecutiveErrors: telemetry.consecutiveErrors,
        });
      }
    }

    if (result.feedback.valid) {
      this.idleMs = 0;
      this.activeNudgeLayer = 0;
      this.nudgeGuideLayerEl?.setAttribute('hidden', 'true');
    } else if (escalateToLayer2) {
      this.activeNudgeLayer = 2;
    }

    if (result.feedback.eventCode === 'CHALLENGE_STARTED') {
      this.isCountdownGateActive = true;
    }

    this.context.bus.emit('feedback:action', result.feedback);
    this.renderState(result.state);
    this.syncPoolAndManual();
    if (escalateToLayer2) {
      this.activeNudgeLayer = 2;
      this.applyVisualNudge(result.state);
    }
    if (result.feedback.eventCode === 'CHALLENGE_STARTED') {
      this.playStageClearSequence(() => this.openChallengeBriefingModal());
    } else if (!this.showConceptBanner(result.feedback.eventCode)) {
      this.showFeedback(result.feedback);
    }

    if (result.feedback.eventCode === 'BUMP_REPRESSOR') {
      this.triggerRnapBumpAnimation();
    } else if (result.feedback.eventCode === 'RNAP_SIGMA_BUMPED') {
      this.triggerRnapBumpAnimation();
      this.spawnBurstParticles(755, 210, '#c084fc');
    } else if (result.feedback.eventCode === 'TRANSCRIPTION_BASAL') {
      this.spawnBurstParticles(415, 432, 'var(--enzyme-core)');
    } else if (result.feedback.eventCode === 'COMPLEX_FORMED') {
      this.triggerSnapAnimation(this.capCampEl);
      this.spawnBurstParticles(195, 230, 'var(--activator-color)');
    } else if (result.feedback.eventCode === 'CAP_CAMP_BOUND') {
      this.triggerSnapAnimation(this.capCampEl);
      this.spawnBurstParticles(245, 422, 'var(--activator-color)');
    } else if (result.feedback.eventCode === 'RNAP_SIGMA_FORMED') {
      this.triggerSnapAnimation(this.rnapSigmaEl);
      this.spawnBurstParticles(755, 210, '#c084fc');
    } else if (result.feedback.eventCode === 'ALLOSTERIC_SHIFT') {
      this.spawnBurstParticles(570, 412, 'var(--small-molecule)');
    } else if (result.feedback.eventCode === 'TRANSCRIPTION_HIGH') {
      this.spawnBurstParticles(415, 432, 'var(--status-ok)');
    } else if (result.feedback.eventCode === 'ALLOLACTOSE_CLEARED') {
      this.spawnBurstParticles(610, 236, 'var(--repressor-color)');
    } else if (result.feedback.eventCode === 'PDE_CLEAVED') {
      this.spawnBurstParticles(245, 422, '#2dd4bf');
    } else if (result.feedback.eventCode === 'INDUCER_EXCLUSION') {
      this.spawnBurstParticles(340, 120, 'var(--repressor-color)');
    } else if (result.feedback.eventCode === 'HOMEOSTASIS_STABILIZED') {
      this.spawnBurstParticles(570, 412, 'var(--status-ok)');
    }
  }

  private startSimulationLoop(): void {
    if (this.tickIntervalId !== null) {
      window.clearInterval(this.tickIntervalId);
    }
    this.tickIntervalId = window.setInterval(() => {
      if (!this.engine || !this.context) return;
      const modalOpen =
        !this.briefingBackdropEl.hidden ||
        !this.challengeBriefingBackdropEl.hidden ||
        !this.focusPopupBackdropEl.hidden ||
        !this.bossBackdropEl.hidden ||
        !this.mutationBackdropEl.hidden;
      if (modalOpen || this.isCountdownGateActive) return;

      const tickResult = this.engine.tick(200);
      if (tickResult.changed) {
        const eventCode = tickResult.feedback?.eventCode;
        const triggersDiauxicCountdown =
          eventCode === 'DIAUXIC_SHIFT' && !this.introCountdownDone;
        if (triggersDiauxicCountdown) {
          this.introCountdownDone = true;
          this.isCountdownGateActive = true;
        } else if (eventCode === 'CHALLENGE_STARTED') {
          this.isCountdownGateActive = true;
        } else if (eventCode === 'CHALLENGE_COMPLETED' && !this.bossPromptShown) {
          this.isCountdownGateActive = true;
        }

        if (tickResult.feedback) {
          this.context.bus.emit('feedback:action', tickResult.feedback);
          const triggersBossAlert = eventCode === 'CHALLENGE_COMPLETED' && !this.bossPromptShown;
          if (triggersDiauxicCountdown) {
            this.presentBannerWithCountdown('DIAUXIC_SHIFT', 'START!');
          } else if (eventCode === 'CHALLENGE_STARTED') {
            this.playStageClearSequence(() => this.openChallengeBriefingModal());
          } else if (triggersBossAlert) {
            this.bossPromptShown = true;
            this.playBossAlertSequence(() => this.openBossEventModal());
          } else if (!this.showConceptBanner(tickResult.feedback.eventCode)) {
            this.showFeedback(tickResult.feedback);
          }
          this.spawnFeedbackParticles(tickResult.feedback.eventCode);
        }

        const nextKey = this.getStructuralKey(tickResult.state);
        if (nextKey !== this.lastStructuralKey) {
          this.renderState(tickResult.state);
          this.syncPoolAndManual();
        } else {
          this.renderDynamicMetrics(tickResult.state);
        }
      }

      if (!this.manualOpen) {
        this.updateNudgeByIdle(tickResult.state, 200);
      }
    }, 200);
  }

  private toggleAutonomousMode(forceEnabled?: boolean): void {
    if (!this.engine || !this.context) return;
    const currentlyAutonomous = this.engine.getState().phase === 'autonomous';
    const nextEnabled = forceEnabled ?? !currentlyAutonomous;
    if (nextEnabled === currentlyAutonomous) return;

    this.context.interaction.clearSelection();
    const result = this.engine.setAutonomousMode(nextEnabled);
    this.context.bus.emit('feedback:action', result.feedback);
    this.renderState(result.state);
    this.syncPoolAndManual();
    if (!this.showConceptBanner(result.feedback.eventCode)) {
      this.showFeedback(result.feedback);
    }
    this.spawnFeedbackParticles(result.feedback.eventCode);
  }

  private spawnFeedbackParticles(eventCode: string): void {
    if (eventCode === 'DIAUXIC_SHIFT') {
      this.spawnBurstParticles(956, 134, 'var(--small-molecule)');
    } else if (eventCode === 'HOMEOSTASIS_SURGE') {
      this.spawnBurstParticles(956, 134, 'var(--dna-operator)');
    } else if (eventCode === 'ALLOSTERIC_SHIFT') {
      this.spawnBurstParticles(570, 412, 'var(--small-molecule)');
    } else if (eventCode === 'CAP_CAMP_BOUND') {
      this.spawnBurstParticles(245, 422, 'var(--activator-color)');
    } else if (eventCode === 'TRANSCRIPTION_HIGH') {
      this.spawnBurstParticles(415, 432, 'var(--status-ok)');
    } else if (eventCode === 'PDE_CLEAVED') {
      this.spawnBurstParticles(245, 422, '#2dd4bf');
    } else if (eventCode === 'INDUCER_EXCLUSION') {
      this.spawnBurstParticles(340, 120, 'var(--repressor-color)');
    } else if (eventCode === 'HOMEOSTASIS_STABILIZED') {
      this.spawnBurstParticles(570, 412, 'var(--status-ok)');
    } else if (eventCode === 'METABOLIC_RESET') {
      this.spawnBurstParticles(956, 134, 'var(--activator-color)');
      this.spawnBurstParticles(340, 120, 'var(--small-molecule)');
    }
  }

  private getStructuralKey(state: LacState): string {
    return [
      state.phase,
      state.cycleCompleted,
      state.lactoseOpen,
      state.glucoseOpen,
      state.repressorBound,
      state.laciActiveFree,
      state.capCampCrafted,
      state.capCampBound,
      state.rnapSigmaCrafted,
      state.rnapBound,
      state.campAvailable,
      state.allolactoseAvailable,
      state.endogenousGlucoseInhibition,
      state.pdeAvailable,
      state.eiiaAvailable,
      state.eiiaBound,
      state.extLactoseLevel > 0,
      state.extGlucoseLevel > 0,
      state.transcriptionRate,
    ].join('|');
  }

  private renderDynamicMetrics(state: LacState): void {
    if (!this.context) return;

    this.extracellularGlucoseEl.style.display = state.extGlucoseLevel <= 1 ? 'none' : '';
    if (state.extGlucoseLevel > 1) {
      this.extracellularGlucoseEl.style.opacity = Math.min(1, state.extGlucoseLevel / 100).toFixed(2);
    }

    this.extracellularLactoseEl.style.display = state.extLactoseLevel <= 1 ? 'none' : '';
    if (state.extLactoseLevel > 1) {
      this.extracellularLactoseEl.style.opacity = Math.max(0.18, state.extLactoseLevel / 100).toFixed(2);
    }

    this.extLactoseEl.style.display =
      state.phase === 'glucose-intro' || state.extLactoseLevel <= 1 ? 'none' : '';
    if (state.extLactoseLevel > 1) {
      this.extLactoseEl.style.opacity = Math.max(0.45, state.extLactoseLevel / 100).toFixed(2);
    }
    this.extGlucoseEl.style.display =
      state.phase === 'glucose-intro' || state.extGlucoseLevel <= 1 ? 'none' : '';
    if (state.extGlucoseLevel > 1) {
      this.extGlucoseEl.style.opacity = Math.max(0.45, state.extGlucoseLevel / 100).toFixed(2);
    }

    const showGlucose = state.glucoseOpen || state.intracellularGlucose >= 30;
    this.glucoseDiffusionEl.style.display = showGlucose ? '' : 'none';
    if (showGlucose) {
      const opacity = state.glucoseOpen
        ? Math.max(0.25, Math.min(1, Math.max(state.extGlucoseLevel, state.intracellularGlucose) / 100))
        : Math.max(0.25, Math.min(1, (state.intracellularGlucose - 20) / 70));
      this.glucoseDiffusionEl.style.opacity = opacity.toFixed(2);
    }

    const glucoseStreamEl = this.glucoseGateEl.querySelector('.channel-stream') as SVGGElement | null;
    if (glucoseStreamEl) {
      glucoseStreamEl.style.opacity =
        state.glucoseOpen && state.extGlucoseLevel > 1
          ? Math.max(0.18, state.extGlucoseLevel / 100).toFixed(2)
          : '0';
    }
    const lactoseStreamEl = this.lactoseGateEl.querySelector('.channel-stream') as SVGGElement | null;
    if (lactoseStreamEl) {
      lactoseStreamEl.style.opacity =
        state.lactoseOpen && state.extLactoseLevel > 1
          ? Math.max(0.18, state.extLactoseLevel / 100).toFixed(2)
          : '0';
    }

    this.context.hud.update({
      levelId: LAC_LEVEL_ID,
      levelLabel: 'Nível 1 · Operon lac',
      statusText: this.getHudStatusText(state),
      cellHealth: state.cellHealth,
      severity: this.getHudSeverity(state),
      glucoseLevel: state.intracellularGlucose,
      phase: state.phase,
      challengeProgress:
        state.phase === 'challenge'
          ? {
              elapsedMs: state.challengeElapsedMs,
              targetMs: state.challengeTargetMs,
              inIdealRange:
                state.intracellularGlucose >= IDEAL_GLUCOSE_MIN &&
                state.intracellularGlucose <= IDEAL_GLUCOSE_MAX,
            }
          : undefined,
    });

    if (this.challengeHudEl) {
      if (state.phase === 'challenge') {
        const elapsedSec = Math.floor(state.challengeElapsedMs / 1000);
        const targetSec = Math.round(state.challengeTargetMs / 1000);
        const remainingSec = Math.max(0, targetSec - elapsedSec);
        const pct = Math.max(
          0,
          Math.min(100, (state.challengeElapsedMs / Math.max(1, state.challengeTargetMs)) * 100),
        );
        const padElapsed = String(elapsedSec).padStart(2, '0');
        this.challengeHudEl.hidden = false;
        this.challengeHudTimeEl.textContent = `${padElapsed}s / ${targetSec}s · faltam ${remainingSec}s`;
        this.challengeHudFillEl.style.width = `${pct.toFixed(1)}%`;

        if (state.intracellularGlucose < IDEAL_GLUCOSE_MIN) {
          this.challengeHudEl.dataset.state = 'low';
          this.challengeHudBadgeEl.textContent = '⚠ GLICOSE BAIXA (<35%) · PAUSADO';
          this.challengeHudSubEl.textContent =
            'Ative o metabolismo para voltar à faixa ideal (35%–75%)';
        } else if (state.intracellularGlucose > IDEAL_GLUCOSE_MAX) {
          this.challengeHudEl.dataset.state = 'high';
          this.challengeHudBadgeEl.textContent = '⚠ EXCESSO (>75%) · PAUSADO';
          this.challengeHudSubEl.textContent =
            'Desacelere o operon para voltar à faixa ideal (35%–75%)';
        } else {
          this.challengeHudEl.dataset.state = 'ideal';
          this.challengeHudBadgeEl.textContent = '✓ NA FAIXA IDEAL · CONTANDO';
          this.challengeHudSubEl.textContent =
            'Mantenha a glicose entre 35% e 75% · Sem setas de guia';
        }
      } else {
        this.challengeHudEl.hidden = true;
      }
    }

    // Camada 0 (Atmosfera Reativa Diegética)
    if (this.atmosphereEl) {
      let mood: string = 'crisis';
      let stress = 0;
      if (state.phase === 'glucose-intro') {
        mood = 'intro';
      } else if (state.phase === 'challenge') {
        if (state.intracellularGlucose < IDEAL_GLUCOSE_MIN) {
          mood = 'crisis';
          stress = Math.max(0.3, Math.min(1, (IDEAL_GLUCOSE_MIN - state.intracellularGlucose) / 30));
        } else if (state.intracellularGlucose > IDEAL_GLUCOSE_MAX) {
          mood = 'surge';
          stress = Math.max(0.3, Math.min(1, (state.intracellularGlucose - IDEAL_GLUCOSE_MAX) / 23));
        } else {
          mood = 'active';
        }
      } else if (state.phase === 'surge') {
        mood = 'surge';
        stress = Math.max(0.35, Math.min(1, (state.intracellularGlucose - 70) / 30));
      } else if (state.phase === 'stabilized' || state.phase === 'autonomous') {
        mood = 'stabilized';
      } else if (state.transcriptionRate === 'HIGH') {
        mood = 'active';
      } else if (state.transcriptionRate === 'BASAL') {
        mood = 'basal';
        stress = 0.35;
      } else {
        mood = 'crisis';
        stress = Math.max(0.25, Math.min(1, (65 - state.atpReserve) / 55));
      }
      this.atmosphereEl.dataset.mood = mood;
      this.atmosphereEl.style.setProperty('--cell-stress-level', stress.toFixed(2));
    }

    if (this.engine) {
      this.updateBottomStatusBar(state, this.engine.getNextBiologicalNudge(state));
    }

    // Barra de cena da Introdução Diáuxica
    if (this.introSceneBarEl) {
      const showIntro = state.phase === 'glucose-intro';
      this.introSceneBarEl.hidden = !showIntro;
      if (showIntro && this.introSceneFillEl) {
        const pct = Math.max(0, Math.min(100, (state.introTimerMs / 6500) * 100));
        this.introSceneFillEl.style.width = `${pct.toFixed(1)}%`;
      }
    }
  }

  private getHudSeverity(state: LacState): 'ok' | 'warning' | 'danger' {
    if (
      state.phase === 'glucose-intro' ||
      state.phase === 'stabilized' ||
      state.phase === 'autonomous'
    ) {
      return 'ok';
    }
    if (state.phase === 'challenge') {
      if (state.intracellularGlucose < IDEAL_GLUCOSE_MIN) return 'danger';
      if (state.intracellularGlucose > IDEAL_GLUCOSE_MAX) return 'warning';
      return 'ok';
    }
    if (state.phase === 'surge') return 'warning';
    if (state.transcriptionRate === 'HIGH') return 'ok';
    if (state.transcriptionRate === 'BASAL') return 'warning';
    return 'danger';
  }

  private getHudStatusText(state: LacState): string {
    if (state.phase === 'glucose-intro') {
      return 'Metabolismo de Glicose — Substrato Preferencial Ativo';
    }
    if (state.phase === 'autonomous') {
      return 'Modo Célula Autônoma · Operon lac em Ciclo';
    }
    if (state.phase === 'stabilized') {
      return 'Homeostase Dominada — Pronto para o Desafio Final';
    }
    if (state.phase === 'challenge') {
      if (state.intracellularGlucose < IDEAL_GLUCOSE_MIN) {
        return 'Glicose baixa! Ative o metabolismo para repor energia';
      }
      if (state.intracellularGlucose > IDEAL_GLUCOSE_MAX) {
        return 'Excesso de glicose! Desacelere o operon para poupar ATP';
      }
      return 'Desafio de Homeostase: Glicose na faixa ideal (35%–75%)';
    }
    if (state.phase === 'surge') {
      if (state.capCampBound && state.lactoseOpen) {
        return 'Sobrecarga de Glicose';
      }
      if (state.capCampBound) {
        return 'Desligando Controle Positivo';
      }
      return state.lactoseOpen
        ? 'CAP-cAMP solto · Feche a lactose'
        : 'Alolactose dissipada · Religar LacI';
    }
    if (state.transcriptionRate === 'HIGH') {
      return 'Transcrição Máxima — Produzindo Glicose...';
    }
    if (state.transcriptionRate === 'BASAL') {
      return 'Transcrição Basal Insuficiente';
    }
    return 'Operon lac Reprimido — Crise Energética';
  }

  private renderState(state: LacState): void {
    if (!this.context) return;
    this.lastStructuralKey = this.getStructuralKey(state);
    this.syncControlStatusBar(state);

    // 1. Atualiza canais de membrana, enzimas automáticas e difusão citoplasmática
    this.updateChannelVisual(this.lactoseGateEl, state.lactoseOpen);
    this.updateChannelVisual(this.glucoseGateEl, state.glucoseOpen);
    this.lactoseGateEl.dataset.needsClose =
      state.phase === 'surge' && state.lactoseOpen ? 'true' : 'false';
    this.lactoseDiffusionEl.style.display = state.lactoseOpen ? '' : 'none';

    const acInhibited = state.glucoseOpen || state.endogenousGlucoseInhibition;
    this.adenylateCyclaseEl.dataset.active = acInhibited ? 'false' : 'true';
    this.adenylateCyclaseEl.dataset.inhibitedEndogenous =
      state.endogenousGlucoseInhibition ? 'true' : 'false';
    const acTag = this.adenylateCyclaseEl.querySelector('.ac-status-tag');
    if (acTag) {
      acTag.textContent = state.glucoseOpen
        ? 'INIBIDA (Glicose)'
        : state.endogenousGlucoseInhibition
          ? 'INIBIDA (Excesso Glicose)'
          : 'ATP → cAMP';
    }
    this.betaGalBasalEl.dataset.active = state.lactoseOpen ? 'true' : 'false';

    // 2. Atualiza LacI (mudança alostérica real de path + desprendimento e religação animados)
    const laciDiscovered = state.discoveredIds.includes('laci');
    this.setHaloVisible(this.laciEl, !laciDiscovered);

    const activeLaciPath =
      'M -98 2 C -98 -24, -84 -36, -70 -36 L -56 -18 L -42 -36 C -14 -38, 42 -34, 42 -14 L 42 20 C 42 26, 34 26, 24 26 L 0 64 L -24 26 L -92 26 C -98 26, -98 18, -98 2 Z';
    const inactiveLaciPath =
      'M -98 2 C -98 -24, -84 -36, -70 -36 L -56 -18 L -42 -36 C -14 -38, 36 -34, 36 -14 L 36 18 C 36 28, -24 30, -92 26 C -98 26, -98 18, -98 2 Z';

    const laciVisual = this.laciEl.querySelector('.mol-visual');
    const laciDetachedNow = this.hasRenderedOnce && this.prevRepressorBound && !state.repressorBound;
    const laciReboundNow = this.hasRenderedOnce && !this.prevRepressorBound && state.repressorBound;

    if (state.repressorBound) {
      this.laciEl.dataset.state = 'bound';
      this.laciPathEl.setAttribute('d', activeLaciPath);
      this.laciLigandEl.setAttribute('opacity', '0');
      laciVisual?.classList.remove('brownian');
      if (laciReboundNow) {
        this.glideNodeFromTo(this.laciEl, { x: 610, y: 236 }, { x: 570, y: 412 }, 850);
      } else {
        this.cancelNodeAnimation(this.laciEl);
        this.setNodePosition(this.laciEl, 570, 412);
      }
    } else {
      this.laciEl.dataset.state = state.laciActiveFree ? 'ready-rebind' : 'detached';
      this.laciPathEl.setAttribute('d', state.laciActiveFree ? activeLaciPath : inactiveLaciPath);
      this.laciLigandEl.setAttribute('opacity', state.laciActiveFree ? '0' : '1');
      if (laciDetachedNow) {
        laciVisual?.classList.remove('brownian');
        this.glideNodeFromTo(this.laciEl, { x: 570, y: 412 }, { x: 610, y: 236 }, 950, () => {
          if (this.engine && !this.engine.getState().repressorBound) {
            laciVisual?.classList.add('brownian');
          }
        });
      } else if (!this.nodeAnimations.has(this.laciEl)) {
        this.setNodePosition(this.laciEl, 610, 236);
        laciVisual?.classList.add('brownian');
      }
    }

    // 3. Atualiza CAP, cAMP, CAP-cAMP, PDE e Alolactose (com desacoplamento animado)
    const showCapCamp =
      state.capCampBound || (state.capCampCrafted && state.campAvailable);
    const showCapFree = !showCapCamp;
    const capUnboundNow = this.hasRenderedOnce && this.prevCapCampBound && !state.capCampBound;
    const capBoundNow = this.hasRenderedOnce && !this.prevCapCampBound && state.capCampBound;

    this.capEl.style.display = showCapFree ? '' : 'none';
    this.setHaloVisible(this.capEl, !state.discoveredIds.includes('cap'));
    const capVisual = this.capEl.querySelector('.mol-visual');
    if (showCapFree && capUnboundNow) {
      capVisual?.classList.remove('brownian');
      this.glideNodeFromTo(this.capEl, { x: 245, y: 422 }, { x: 165, y: 225 }, 950, () => {
        if (this.engine && !this.engine.getState().capCampBound) {
          capVisual?.classList.add('brownian');
        }
      });
    } else if (showCapFree && !this.nodeAnimations.has(this.capEl)) {
      this.setNodePosition(this.capEl, 165, 225);
      capVisual?.classList.add('brownian');
    }

    const showCampFree = state.campAvailable && !state.capCampCrafted;
    this.campEl.style.display = showCampFree ? '' : 'none';
    this.setHaloVisible(this.campEl, !state.discoveredIds.includes('camp'));

    this.capCampEl.style.display = showCapCamp ? '' : 'none';
    const capCampVisual = this.capCampEl.querySelector('.mol-visual');
    const isCapBound = state.capCampBound && showCapCamp;
    this.dnaGroupEl.dataset.capBent = isCapBound ? 'true' : 'false';
    this.capRnapBridgeEl.dataset.active = isCapBound ? 'true' : 'false';

    if (isCapBound) {
      capCampVisual?.classList.remove('brownian');
      if (capBoundNow) {
        this.glideNodeFromTo(
          this.capCampEl,
          { x: 195, y: 230, rotate: 0 },
          { x: 245, y: 422, rotate: 5 },
          850,
        );
      } else {
        this.cancelNodeAnimation(this.capCampEl);
        this.setNodePosition(this.capCampEl, 245, 422, 5);
      }
    } else {
      this.cancelNodeAnimation(this.capCampEl);
      this.setNodePosition(this.capCampEl, 195, 230, 0);
      capCampVisual?.classList.add('brownian');
    }

    this.pdeEl.style.display = state.pdeAvailable ? '' : 'none';
    this.pdeEl.dataset.ready = state.phase === 'surge' && state.capCampBound ? 'true' : 'false';
    this.setHaloVisible(this.pdeEl, !state.discoveredIds.includes('pde'));

    const showEiia = state.eiiaAvailable || state.eiiaBound;
    const eiiaDockedNow = this.hasRenderedOnce && !this.prevEiiaBound && state.eiiaBound;
    const eiiaReleasedNow = this.hasRenderedOnce && this.prevEiiaBound && !state.eiiaBound;
    this.setHaloVisible(this.eiiaEl, state.eiiaAvailable && !state.discoveredIds.includes('eiia'));
    const eiiaVisual = this.eiiaEl.querySelector('.mol-visual');

    if (state.eiiaBound) {
      this.eiiaEl.style.display = '';
      this.eiiaEl.style.opacity = '1';
      this.eiiaEl.dataset.state = 'bound';
      this.eiiaEl.dataset.ready = 'false';
      eiiaVisual?.classList.remove('brownian');
      if (eiiaDockedNow) {
        this.glideNodeFromTo(this.eiiaEl, { x: 485, y: 178 }, { x: 340, y: 134 }, 780);
      } else {
        this.cancelNodeAnimation(this.eiiaEl);
        this.setNodePosition(this.eiiaEl, 340, 134);
      }
    } else if (eiiaReleasedNow) {
      this.eiiaEl.style.display = '';
      this.eiiaEl.dataset.state = 'free';
      this.eiiaEl.dataset.ready = state.phase === 'surge' && state.eiiaAvailable ? 'true' : 'false';
      eiiaVisual?.classList.remove('brownian');
      const fadeOut = !state.eiiaAvailable;
      this.glideNodeFromTo(
        this.eiiaEl,
        { x: 340, y: 134, opacity: 1 },
        { x: 485, y: 178, opacity: fadeOut ? 0 : 1 },
        950,
        () => {
          const cur = this.engine?.getState();
          if (!cur) return;
          if (!cur.eiiaBound && !cur.eiiaAvailable) {
            this.eiiaEl.style.display = 'none';
            this.eiiaEl.style.opacity = '1';
          } else if (!cur.eiiaBound) {
            this.eiiaEl.style.opacity = '1';
            eiiaVisual?.classList.add('brownian');
          }
        },
      );
    } else {
      this.eiiaEl.style.display = showEiia ? '' : 'none';
      this.eiiaEl.style.opacity = '1';
      this.eiiaEl.dataset.state = 'free';
      this.eiiaEl.dataset.ready = state.phase === 'surge' && state.eiiaAvailable ? 'true' : 'false';
      if (!this.nodeAnimations.has(this.eiiaEl)) {
        this.setNodePosition(this.eiiaEl, 485, 178);
        eiiaVisual?.classList.add('brownian');
      }
    }

    const nextMood: 'normal' | 'surge' | 'stabilized' =
      state.phase === 'surge'
        ? 'surge'
        : state.phase === 'stabilized' || state.phase === 'autonomous'
          ? 'stabilized'
          : 'normal';
    if (nextMood !== this.lastAudioMood) {
      this.lastAudioMood = nextMood;
      this.context.bus.emit('audio:mood', { mood: nextMood });
    }

    this.allolactoseEl.style.display = state.allolactoseAvailable ? '' : 'none';
    this.setHaloVisible(this.allolactoseEl, !state.discoveredIds.includes('allolactose'));

    // 4. Atualiza RNApol central, Fator σ, holoenzima RNApol-σ e mRNA policistrônico
    this.rnapEl.style.display = state.rnapSigmaCrafted ? 'none' : '';
    this.setHaloVisible(this.rnapEl, !state.discoveredIds.includes('rnap'));
    if (!state.rnapSigmaCrafted && !this.isBumpingRnap && !this.nodeAnimations.has(this.rnapEl)) {
      this.setNodePosition(this.rnapEl, 755, 210);
    }

    const showSigma = state.sigmaAvailable && !state.rnapSigmaCrafted;
    this.sigmaEl.style.display = showSigma ? '' : 'none';
    this.setHaloVisible(this.sigmaEl, !state.discoveredIds.includes('sigma'));

    this.rnapSigmaEl.style.display = state.rnapSigmaCrafted ? '' : 'none';
    const rnapSigmaVisual = this.rnapSigmaEl.querySelector('.mol-visual');
    const rnapBoundNow =
      this.hasRenderedOnce && state.rnapSigmaCrafted && !this.prevRnapBound && state.rnapBound;
    const rnapUnboundNow =
      this.hasRenderedOnce && state.rnapSigmaCrafted && this.prevRnapBound && !state.rnapBound;

    if (state.rnapSigmaCrafted && !this.isBumpingRnap) {
      if (state.rnapBound) {
        if (rnapBoundNow) {
          this.isTravelingRnap = true;
          rnapSigmaVisual?.classList.remove('brownian', 'rnap-glide-basal', 'rnap-glide-high');
          this.mrnaGroupEl.dataset.transcription = 'NONE';
          this.mrnaGroupEl.style.opacity = '0';
          const nascentMrna = this.rnapSigmaEl.querySelector('.rnap-nascent-mrna') as SVGPathElement | null;
          if (nascentMrna) nascentMrna.setAttribute('opacity', '0');

          this.glideNodeFromTo(
            this.rnapSigmaEl,
            { x: 755, y: 210 },
            { x: 415, y: 432 },
            1050,
            () => {
              this.isTravelingRnap = false;
              const cur = this.engine?.getState();
              if (!cur || !cur.rnapSigmaCrafted || !cur.rnapBound || this.isBumpingRnap) return;
              this.triggerSnapAnimation(this.rnapSigmaEl);
              this.applyRnapTranscriptionVisual(cur);
            },
          );
        } else if (!this.isTravelingRnap) {
          this.cancelNodeAnimation(this.rnapSigmaEl);
          this.setNodePosition(this.rnapSigmaEl, 415, 432);
          this.applyRnapTranscriptionVisual(state);
        }
      } else {
        this.isTravelingRnap = false;
        this.applyRnapTranscriptionVisual(state);
        if (rnapUnboundNow) {
          rnapSigmaVisual?.classList.remove('brownian', 'rnap-glide-basal', 'rnap-glide-high');
          this.glideNodeFromTo(
            this.rnapSigmaEl,
            { x: 415, y: 432 },
            { x: 755, y: 210 },
            950,
            () => {
              const cur = this.engine?.getState();
              if (cur && cur.rnapSigmaCrafted && !cur.rnapBound && !this.isBumpingRnap) {
                rnapSigmaVisual?.classList.add('brownian');
              }
            },
          );
        } else if (!this.nodeAnimations.has(this.rnapSigmaEl)) {
          this.setNodePosition(this.rnapSigmaEl, 755, 210);
          rnapSigmaVisual?.classList.add('brownian');
        }
      }
    } else if (!state.rnapSigmaCrafted) {
      this.isTravelingRnap = false;
      this.applyRnapTranscriptionVisual(state);
    }

    this.prevRepressorBound = state.repressorBound;
    this.prevCapCampBound = state.capCampBound;
    this.prevRnapBound = state.rnapBound;
    this.prevEiiaBound = state.eiiaBound;
    this.hasRenderedOnce = true;

    // 5. Atualiza StatusHUD, difusão dinâmica de glicose e CTAs da fase
    this.renderDynamicMetrics(state);

    const challengeDone =
      state.challengeCompleted || state.phase === 'stabilized' || state.phase === 'autonomous';
    this.exitLockBtnEl.hidden = !challengeDone;
    this.autonomousBtnEl.hidden = !challengeDone;
    this.autonomousBtnEl.dataset.active = state.phase === 'autonomous' ? 'true' : 'false';
    this.autonomousBtnEl.textContent =
      state.phase === 'autonomous'
        ? '■ Sair do Modo Autônomo'
        : '▶ Observar Célula Autônoma';

    // 6. Re-registra draggables e dropZones de acordo com o estado atual
    this.syncStageInteractions(state);

    // 7. Sincroniza Nudge Visual (Camadas 1 e 2) e destaque das Pistas em viradas de fase
    const nudge = this.engine?.getNextBiologicalNudge(state) ?? null;
    if ((nudge?.stepId ?? null) !== this.activeNudgeStepId) {
      this.activeNudgeStepId = nudge?.stepId ?? null;
      this.idleMs = 0;
      this.activeNudgeLayer = 0;
    }
    const phaseChanged = this.lastPhase !== null && this.lastPhase !== state.phase;
    this.lastPhase = state.phase;
    if (phaseChanged && (state.phase === 'crisis' || state.phase === 'surge')) {
      this.context.bus.emit('clues:highlight', {
        clueId: nudge?.clueId ?? null,
        pulseHeader: true,
      });
    }
    this.applyVisualNudge(state);
  }

  private syncStageInteractions(state: LacState): void {
    if (!this.context) return;

    for (const cleanup of this.interactionCleanups) {
      cleanup();
    }
    this.interactionCleanups = [];
    this.clearBossDragCleanups();

    if (state.phase === 'autonomous' || state.phase === 'glucose-intro' || this.isCountdownGateActive) {
      return;
    }

    const { interaction } = this.context;
    const discovered = new Set(state.discoveredIds);

    // Zonas no DNA e canais de membrana (ativação por contato)
    this.interactionCleanups.push(
      interaction.registerDropZone({
        id: 'channel-lactose',
        element: this.lactoseGateEl,
        x: 340,
        y: 102,
        hitRadius: 90,
        accepts: (id) => id === 'ext-lactose' || id === 'eiia',
      }),
      interaction.registerDropZone({
        id: 'channel-glucose',
        element: this.glucoseGateEl,
        x: 860,
        y: 102,
        hitRadius: 90,
        accepts: (id) => id === 'ext-glucose',
      }),
      interaction.registerDropZone({
        id: 'zone-cap',
        element: this.zoneCapEl,
        x: 245,
        y: 445,
        hitRadius: 76,
        accepts: (id) => id === 'cap-camp' || id === 'cap' || id === 'camp' || id === 'pde',
      }),
      interaction.registerDropZone({
        id: 'zone-promoter',
        element: this.zonePromoterEl,
        x: 415,
        y: 445,
        hitRadius: 76,
        accepts: (id) => id === 'rnap-sigma' || id === 'rnap',
      }),
      interaction.registerDropZone({
        id: 'zone-operator',
        element: this.zoneOperatorEl,
        x: 570,
        y: 445,
        hitRadius: 76,
        accepts: (id) =>
          id === 'allolactose' || id === 'rnap-sigma' || id === 'rnap' || id === 'laci',
      }),
      interaction.registerDropZone({
        id: 'target-laci',
        element: this.laciEl,
        x: state.repressorBound ? 570 : 610,
        y: state.repressorBound ? 412 : 236,
        hitRadius: 74,
        accepts: (id) => id === 'allolactose',
      }),
    );

    // Moléculas arrastáveis e alvos de crafting no palco (respeitando disponibilidade no meio externo)
    if (state.extLactoseLevel > 1) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'ext-lactose',
          element: this.extLactoseEl,
          source: 'stage',
          discovered: true,
          label: 'Lactose',
          role: 'small-molecule',
          origin: { x: 220, y: 48 },
        }),
      );
    }

    if (state.extGlucoseLevel > 1) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'ext-glucose',
          element: this.extGlucoseEl,
          source: 'stage',
          discovered: true,
          label: 'Glicose',
          role: 'small-molecule',
          origin: { x: 995, y: 52 },
        }),
      );
    }

    if (!state.rnapSigmaCrafted) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'rnap',
          element: this.rnapEl,
          source: 'stage',
          discovered: discovered.has('rnap'),
          label: 'RNApol',
          role: 'enzyme',
          origin: { x: 755, y: 210 },
        }),
        interaction.registerDropZone({
          id: 'stage-craft-rnap',
          element: this.rnapEl,
          x: 755,
          y: 210,
          hitRadius: 68,
          accepts: (id) => id === 'sigma',
        }),
      );
    }

    if (state.sigmaAvailable && !state.rnapSigmaCrafted) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'sigma',
          element: this.sigmaEl,
          source: 'stage',
          discovered: discovered.has('sigma'),
          label: 'Fator σ',
          role: 'enzyme',
          origin: { x: 650, y: 165 },
        }),
        interaction.registerDropZone({
          id: 'stage-craft-sigma',
          element: this.sigmaEl,
          x: 650,
          y: 165,
          hitRadius: 58,
          accepts: (id) => id === 'rnap',
        }),
      );
    }

    if (state.rnapSigmaCrafted) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'rnap-sigma',
          element: this.rnapSigmaEl,
          source: 'stage',
          discovered: true,
          label: 'RNApol-σ',
          role: 'enzyme',
          origin: state.rnapBound ? { x: 415, y: 432 } : { x: 755, y: 210 },
        }),
      );
    }

    const showCapCamp =
      state.capCampBound || (state.capCampCrafted && state.campAvailable);

    if (!showCapCamp) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'cap',
          element: this.capEl,
          source: 'stage',
          discovered: discovered.has('cap'),
          label: 'CAP',
          role: 'activator',
          origin: { x: 165, y: 225 },
        }),
        interaction.registerDropZone({
          id: 'stage-craft-cap',
          element: this.capEl,
          x: 165,
          y: 225,
          hitRadius: 60,
          accepts: (id) => id === 'camp',
        }),
      );
    }

    if (state.campAvailable && !state.capCampCrafted) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'camp',
          element: this.campEl,
          source: 'stage',
          discovered: discovered.has('camp'),
          label: 'cAMP',
          role: 'small-molecule',
          origin: { x: 990, y: 220 },
        }),
        interaction.registerDropZone({
          id: 'stage-craft-camp',
          element: this.campEl,
          x: 990,
          y: 220,
          hitRadius: 56,
          accepts: (id) => id === 'cap',
        }),
      );
    }

    if (showCapCamp) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'cap-camp',
          element: this.capCampEl,
          source: 'stage',
          discovered: true,
          label: 'CAP-cAMP',
          role: 'activator',
          origin: state.capCampBound ? { x: 245, y: 422 } : { x: 195, y: 230 },
        }),
      );
      if (state.capCampBound && state.pdeAvailable) {
        this.interactionCleanups.push(
          interaction.registerDropZone({
            id: 'target-cap-camp',
            element: this.capCampEl,
            x: 245,
            y: 422,
            hitRadius: 72,
            accepts: (id) => id === 'pde',
          }),
        );
      }
    }

    if (state.pdeAvailable) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'pde',
          element: this.pdeEl,
          source: 'stage',
          discovered: discovered.has('pde'),
          label: 'PDE',
          role: 'enzyme',
          origin: { x: 125, y: 340 },
        }),
      );
    }

    if (state.eiiaAvailable && !state.eiiaBound) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'eiia',
          element: this.eiiaEl,
          source: 'stage',
          discovered: discovered.has('eiia'),
          label: 'EIIA^Glc',
          role: 'repressor',
          origin: { x: 485, y: 178 },
        }),
      );
    }

    if (state.allolactoseAvailable) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'allolactose',
          element: this.allolactoseEl,
          source: 'stage',
          discovered: discovered.has('allolactose'),
          label: 'Alolactose',
          role: 'small-molecule',
          origin: { x: 370, y: 255 },
        }),
      );
    }

    if (!state.repressorBound && state.laciActiveFree) {
      this.interactionCleanups.push(
        interaction.registerDraggable({
          moleculeId: 'laci',
          element: this.laciEl,
          source: 'stage',
          discovered: true,
          label: 'LacI',
          role: 'repressor',
          origin: { x: 610, y: 236 },
        }),
      );
    }
  }

  private syncPoolAndManual(): void {
    if (!this.engine || !this.context) return;
    const state = this.engine.getState();
    const specs = this.engine.getMoleculeSpecs();

    this.context.bus.emit('pool:updated', {
      molecules: specs,
      selectedId: this.context.interaction.getSelectedMoleculeId(),
    });

    const activationCompleted =
      state.cycleCompleted ||
      state.phase === 'surge' ||
      state.phase === 'stabilized' ||
      state.phase === 'autonomous';

    const clues: InvestigativeClue[] = [
      {
        id: 'clue-membrane',
        tag: 'Membrana',
        shortText: 'Como a lactose entra?',
        detailText:
          'Há lactose abundante no meio externo, mas ela não atravessa a bicamada lipídica sozinha. Como ativar seu transporte para o citoplasma?',
        solved: activationCompleted || state.lactoseOpen,
      },
      {
        id: 'clue-operator',
        tag: 'Operador',
        shortText: 'Algo bloqueia o DNA...',
        detailText:
          'O repressor LacI ocupa o Operador (O) e impede fisicamente a passagem da polimerase. Que molécula citoplasmática pode alterar sua conformação?',
        solved: activationCompleted || !state.repressorBound,
      },
      {
        id: 'clue-cap',
        tag: 'Sítio CAP',
        shortText: 'Escassez de glicose',
        detailText:
          'Sem glicose, um sinalizador se acumula no citoplasma. Qual proteína ativadora ele modifica para dobrar o DNA e estabilizar a transcrição?',
        solved: activationCompleted || state.capCampBound,
      },
      {
        id: 'clue-sigma',
        tag: 'Promotor',
        shortText: 'Subunidade da RNApol',
        detailText:
          'A RNApol central não reconhece o Promotor (P) sozinha. Associe-a ao Fator σ no citoplasma — a holoenzima RNApol-σ70 vai automaticamente ao Promotor (P).',
        solved: activationCompleted || (state.rnapBound && state.rnapSigmaCrafted),
      },
    ];

    if (activationCompleted) {
      clues.push(
        {
          id: 'clue-shutdown-pde',
          tag: 'Controle Positivo (OFF)',
          shortText: 'Desativar CAP-cAMP (PDE)',
          detailText:
            'Arraste a Fosfodiesterase (PDE) até o Sítio CAP para hidrolisar cAMP → AMP e desmontar o ativador CAP-cAMP.',
          solved: !state.capCampBound,
        },
        {
          id: 'clue-shutdown-eiia',
          tag: 'Exclusão de Indutor',
          shortText: 'Travar Canal (EIIA^Glc)',
          detailText:
            'Arraste EIIA^Glc até o Canal de Lactose para bloquear fisicamente a permease LacY e dissipar a alolactose.',
          solved: !state.lactoseOpen,
        },
        {
          id: 'clue-shutdown-laci',
          tag: 'Controle Negativo (ON)',
          shortText: 'Religar LacI ao Operador',
          detailText:
            'Sem alolactose, LacI recupera sua conformação ativa. Encaixe-o no Operador (O) para desligar a transcrição.',
          solved: state.repressorBound,
        },
      );
    }

    this.context.bus.emit('clues:updated', { clues });
  }

  private syncControlStatusBar(state: LacState): void {
    const negValueEl = this.controlNegChipEl.querySelector('.control-chip__value');
    this.controlNegChipEl.dataset.state = state.repressorBound ? 'repressed' : 'induced';
    if (negValueEl) {
      negValueEl.textContent = state.repressorBound ? 'BLOQUEANDO' : 'LIBERADO';
    }
    if (this.lastNegBound !== null && this.lastNegBound !== state.repressorBound) {
      this.pulseControlChip(this.controlNegChipEl);
    }
    this.lastNegBound = state.repressorBound;

    const posValueEl = this.controlPosChipEl.querySelector('.control-chip__value');
    this.controlPosChipEl.dataset.state = state.capCampBound ? 'active' : 'inactive';
    if (posValueEl) {
      posValueEl.textContent = state.capCampBound ? 'ON' : 'OFF';
    }
    if (this.lastPosBound !== null && this.lastPosBound !== state.capCampBound) {
      this.pulseControlChip(this.controlPosChipEl);
    }
    this.lastPosBound = state.capCampBound;

    const opValueEl = this.controlOperonChipEl.querySelector('.control-chip__value');
    const opState =
      state.transcriptionRate === 'HIGH'
        ? 'high'
        : state.transcriptionRate === 'BASAL'
          ? 'basal'
          : 'off';
    this.controlOperonChipEl.dataset.state = opState;
    if (opValueEl) {
      opValueEl.textContent =
        state.transcriptionRate === 'HIGH'
          ? 'MÁXIMO (100%)'
          : state.transcriptionRate === 'BASAL'
            ? 'BASAL'
            : 'OFF';
    }
    if (
      this.lastTranscriptionRate !== null &&
      this.lastTranscriptionRate !== state.transcriptionRate
    ) {
      this.pulseControlChip(this.controlOperonChipEl);
    }
    this.lastTranscriptionRate = state.transcriptionRate;
  }

  private pulseControlChip(chipEl: HTMLElement): void {
    chipEl.classList.remove('is-flipping');
    void chipEl.offsetWidth;
    chipEl.classList.add('is-flipping');
    window.setTimeout(() => {
      chipEl.classList.remove('is-flipping');
    }, 650);
  }

  private resetIdleNudge(): void {
    this.idleMs = 0;
    if (this.activeNudgeLayer !== 0) {
      this.activeNudgeLayer = 0;
      if (this.engine) {
        this.applyVisualNudge(this.engine.getState());
      }
    } else if (this.nudgeGuideLayerEl) {
      this.nudgeGuideLayerEl.setAttribute('hidden', 'true');
    }
  }

  private updateNudgeByIdle(state: LacState, dtMs: number): void {
    if (!this.engine) return;
    const nudge = this.engine.getNextBiologicalNudge(state);
    const stepId = nudge?.stepId ?? null;
    if (stepId !== this.activeNudgeStepId) {
      this.activeNudgeStepId = stepId;
      this.idleMs = 0;
      this.activeNudgeLayer = 0;
      this.applyVisualNudge(state);
      return;
    }

    const canCountIdle =
      (state.phase === 'crisis' || state.phase === 'surge') &&
      state.transcriptionRate !== 'HIGH' &&
      Boolean(nudge?.sourceId || nudge?.targetId);

    if (!canCountIdle) {
      return;
    }

    this.idleMs += dtMs;
    let nextLayer: 0 | 1 | 2 = this.activeNudgeLayer === 2 ? 2 : 0;
    if (this.idleMs >= 15000) {
      nextLayer = 2;
    } else if (this.idleMs >= 7000 && nextLayer < 1) {
      nextLayer = 1;
    }

    if (nextLayer !== this.activeNudgeLayer) {
      this.activeNudgeLayer = nextLayer;
      this.applyVisualNudge(state);
    }
  }

  private applyVisualNudge(state: LacState): void {
    if (!this.engine || !this.context) return;

    const nudge: BiologicalNudge | null = this.engine.getNextBiologicalNudge(state);
    this.updateBottomStatusBar(state, nudge);

    const nudgeableEls: Array<Element | undefined> = [
      this.extLactoseEl,
      this.extGlucoseEl,
      this.lactoseGateEl,
      this.glucoseGateEl,
      this.allolactoseEl,
      this.capEl,
      this.campEl,
      this.capCampEl,
      this.rnapEl,
      this.sigmaEl,
      this.rnapSigmaEl,
      this.pdeEl,
      this.eiiaEl,
      this.laciEl,
      this.zoneCapEl,
      this.zonePromoterEl,
      this.zoneOperatorEl,
      this.exitLockBtnEl,
    ];
    for (const el of nudgeableEls) {
      el?.removeAttribute('data-nudge');
    }

    if (state.phase === 'stabilized' && state.challengeCompleted) {
      this.exitLockBtnEl.dataset.nudge = 'true';
      this.nudgeGuideLayerEl?.setAttribute('hidden', 'true');
      this.context.bus.emit('clues:highlight', { clueId: null });
      return;
    }

    if (!nudge) {
      this.nudgeGuideLayerEl?.setAttribute('hidden', 'true');
      this.context.bus.emit('clues:highlight', { clueId: null });
      return;
    }

    if (this.activeNudgeLayer >= 1) {
      const sourceEl = this.getStageElementById(nudge.sourceId ?? nudge.targetId);
      if (sourceEl) {
        sourceEl.dataset.nudge = 'true';
      }
    }

    const isDragging = this.context.stageSvg.dataset.dragging === 'true';
    if (
      this.activeNudgeLayer === 2 &&
      !isDragging &&
      nudge?.sourceId &&
      nudge?.targetId &&
      this.nudgeGuideLayerEl &&
      this.nudgeGuideArcEl &&
      this.nudgeGuideOriginEl
    ) {
      const from = this.getStageNodeAnchor(nudge.sourceId, state);
      const to = this.getStageNodeAnchor(nudge.targetId, state);
      if (from && to) {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const arch = Math.min(82, Math.max(36, dist * 0.24));
        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        const nx = -dy / dist;
        const ny = dx / dist;
        const sign = ny <= 0 ? 1 : -1;
        const cx = mx + nx * arch * sign;
        const cy = my + ny * arch * sign - 14;

        this.nudgeGuideOriginEl.setAttribute('cx', String(from.x));
        this.nudgeGuideOriginEl.setAttribute('cy', String(from.y));
        this.nudgeGuideArcEl.setAttribute(
          'd',
          `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`,
        );
        this.nudgeGuideLayerEl.removeAttribute('hidden');
        this.context.bus.emit('clues:highlight', { clueId: nudge.clueId ?? null });
        return;
      }
    }

    this.nudgeGuideLayerEl?.setAttribute('hidden', 'true');
    if (this.activeNudgeLayer < 2) {
      this.context.bus.emit('clues:highlight', { clueId: null });
    }
  }

  private updateBottomStatusBar(state: LacState, nudge: BiologicalNudge | null): void {
    if (!this.bottomStatusEl) return;
    const mainText = this.getHudStatusText(state);
    let actionText = nudge?.objectiveText ?? '';
    if (state.phase === 'challenge') {
      const remainingSec = Math.max(
        0,
        Math.ceil((state.challengeTargetMs - state.challengeElapsedMs) / 1000),
      );
      actionText =
        state.intracellularGlucose >= IDEAL_GLUCOSE_MIN &&
        state.intracellularGlucose <= IDEAL_GLUCOSE_MAX
          ? `Faltam ${remainingSec}s na faixa ideal`
          : 'Ajuste os controles pelo meio externo';
    }

    this.bottomStatusEl.hidden = false;
    this.bottomStatusEl.dataset.severity = this.getHudSeverity(state);
    this.bottomStatusEl.dataset.phase = state.phase;
    this.bottomStatusMainEl.textContent = mainText;

    const showAction = Boolean(actionText) && actionText !== mainText;
    this.bottomStatusSepEl.hidden = !showAction;
    this.bottomStatusActionEl.hidden = !showAction;
    this.bottomStatusActionEl.textContent = showAction ? actionText : '';
  }

  private getStageElementById(id?: string): SVGElement | HTMLElement | null {
    switch (id) {
      case 'ext-lactose':
        return this.extLactoseEl;
      case 'ext-glucose':
        return this.extGlucoseEl;
      case 'channel-lactose':
        return this.lactoseGateEl;
      case 'channel-glucose':
        return this.glucoseGateEl;
      case 'allolactose':
        return this.allolactoseEl;
      case 'cap':
        return this.capEl;
      case 'camp':
        return this.campEl;
      case 'cap-camp':
        return this.capCampEl;
      case 'rnap':
        return this.rnapEl;
      case 'sigma':
        return this.sigmaEl;
      case 'rnap-sigma':
        return this.rnapSigmaEl;
      case 'pde':
        return this.pdeEl;
      case 'eiia':
        return this.eiiaEl;
      case 'laci':
      case 'target-laci':
        return this.laciEl;
      case 'zone-cap':
        return this.zoneCapEl;
      case 'zone-promoter':
        return this.zonePromoterEl;
      case 'zone-operator':
        return this.zoneOperatorEl;
      case 'cta-exit-lock':
        return this.exitLockBtnEl;
      default:
        return null;
    }
  }

  private getStageNodeAnchor(
    id: string,
    state: LacState,
  ): { x: number; y: number } | null {
    switch (id) {
      case 'ext-lactose':
        return { x: 220, y: 48 };
      case 'ext-glucose':
        return { x: 995, y: 52 };
      case 'channel-lactose':
        return { x: 340, y: 102 };
      case 'channel-glucose':
        return { x: 860, y: 102 };
      case 'allolactose':
        return { x: 370, y: 255 };
      case 'cap':
        return { x: 165, y: 225 };
      case 'camp':
        return { x: 990, y: 220 };
      case 'cap-camp':
        return { x: 195, y: 230 };
      case 'rnap':
        return { x: 755, y: 210 };
      case 'sigma':
        return { x: 650, y: 165 };
      case 'rnap-sigma':
        return { x: 755, y: 210 };
      case 'pde':
        return { x: 125, y: 340 };
      case 'eiia':
        return { x: 485, y: 178 };
      case 'laci':
      case 'target-laci':
        return state.repressorBound ? { x: 570, y: 412 } : { x: 610, y: 236 };
      case 'zone-cap':
        return { x: 245, y: 445 };
      case 'zone-promoter':
        return { x: 415, y: 445 };
      case 'zone-operator':
        return { x: 570, y: 445 };
      default:
        return null;
    }
  }

  private updateSelectionInspectPill(moleculeId: MoleculeId | null): void {
    if (!this.selectionInspectPillEl || !this.engine || !this.context) return;
    if (!moleculeId) {
      this.selectionInspectPillEl.hidden = true;
      this.selectionInspectPillEl.innerHTML = '';
      return;
    }

    const spec = this.engine.getMoleculeSpecs().find((m) => m.id === moleculeId);
    const contextInfo = LAC_STAGE_CONTEXT_INFO[moleculeId];
    const label =
      spec?.label ??
      (moleculeId === 'ext-lactose'
        ? 'Lactose'
        : moleculeId === 'ext-glucose'
          ? 'Glicose'
          : contextInfo?.title ?? moleculeId);

    this.selectionInspectPillEl.innerHTML = `
      <span class="selection-inspect-pill__text"><strong>${label}</strong> selecionado · Toque no alvo</span>
      <button type="button" class="selection-inspect-pill__btn" data-action="inspect-selected" aria-label="Abrir ficha de ${label}">ⓘ Ficha</button>
      <button type="button" class="selection-inspect-pill__close" data-action="clear-selected" aria-label="Cancelar seleção">&times;</button>
    `;

    const inspectBtn = this.selectionInspectPillEl.querySelector(
      '[data-action="inspect-selected"]',
    ) as HTMLButtonElement;
    const clearBtn = this.selectionInspectPillEl.querySelector(
      '[data-action="clear-selected"]',
    ) as HTMLButtonElement;

    inspectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.inspectMoleculeById(moleculeId);
    });
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.context?.interaction.clearSelection();
    });

    this.selectionInspectPillEl.hidden = false;
  }

  private inspectMoleculeById(moleculeId: MoleculeId): void {
    if (!this.engine) return;
    if (LAC_STAGE_CONTEXT_INFO[moleculeId]) {
      this.openContextPopup(moleculeId);
      return;
    }
    const spec = this.engine.getMoleculeSpecs().find((m) => m.id === moleculeId);
    if (spec) {
      this.pendingFlySpec = null;
      this.showMoleculeFocusPopup(spec);
    }
  }

  private updateChannelVisual(channelEl: SVGGElement, open: boolean): void {
    channelEl.dataset.open = open ? 'true' : 'false';
  }

  private setHaloVisible(molEl: SVGGElement, visible: boolean): void {
    molEl.dataset.discovered = visible ? 'false' : 'true';
    const halo = molEl.querySelector('.scan-glow') as SVGCircleElement | null;
    if (halo) {
      halo.style.display = visible ? '' : 'none';
    }
  }

  private scheduleTravelTimer(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.travelTimers.delete(id);
      fn();
    }, ms);
    this.travelTimers.add(id);
    return id;
  }

  private clearTravelTimers(): void {
    for (const id of this.travelTimers) {
      window.clearTimeout(id);
    }
    this.travelTimers.clear();
  }

  private cancelNodeAnimation(el: SVGGElement): void {
    const anim = this.nodeAnimations.get(el);
    if (anim) {
      anim.onfinish = null;
      anim.cancel();
      this.nodeAnimations.delete(el);
    }
  }

  private cancelAllNodeAnimations(): void {
    for (const el of this.nodeAnimations.keys()) {
      this.cancelNodeAnimation(el);
    }
  }

  private setNodePosition(el: SVGGElement, x: number, y: number, rotateDeg = 0): void {
    el.removeAttribute('transform');
    el.style.transform =
      rotateDeg !== 0
        ? `translate(${x}px, ${y}px) rotate(${rotateDeg}deg)`
        : `translate(${x}px, ${y}px)`;
  }

  private glideNodeFromTo(
    el: SVGGElement,
    from: { x: number; y: number; rotate?: number; opacity?: number },
    to: { x: number; y: number; rotate?: number; opacity?: number },
    durationMs: number,
    onDone?: () => void,
  ): void {
    this.cancelNodeAnimation(el);
    const fromRotate = from.rotate ?? 0;
    const toRotate = to.rotate ?? 0;
    const fromTransform =
      fromRotate !== 0
        ? `translate(${from.x}px, ${from.y}px) rotate(${fromRotate}deg)`
        : `translate(${from.x}px, ${from.y}px)`;
    const toTransform =
      toRotate !== 0
        ? `translate(${to.x}px, ${to.y}px) rotate(${toRotate}deg)`
        : `translate(${to.x}px, ${to.y}px)`;

    this.setNodePosition(el, to.x, to.y, toRotate);
    if (to.opacity !== undefined) {
      el.style.opacity = String(to.opacity);
    }

    if (typeof el.animate !== 'function') {
      onDone?.();
      return;
    }

    const keyframes: Keyframe[] =
      from.opacity !== undefined || to.opacity !== undefined
        ? [
            { transform: fromTransform, opacity: from.opacity ?? 1 },
            { transform: toTransform, opacity: to.opacity ?? 1 },
          ]
        : [{ transform: fromTransform }, { transform: toTransform }];

    const anim = el.animate(keyframes, {
      duration: durationMs,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
    this.nodeAnimations.set(el, anim);
    anim.onfinish = () => {
      if (this.nodeAnimations.get(el) === anim) {
        this.nodeAnimations.delete(el);
      }
      onDone?.();
    };
  }

  private applyRnapTranscriptionVisual(state: LacState): void {
    const rnapSigmaVisual = this.rnapSigmaEl.querySelector('.mol-visual');
    rnapSigmaVisual?.classList.remove('rnap-glide-basal', 'rnap-glide-high');

    if (state.rnapSigmaCrafted && state.rnapBound && !this.isBumpingRnap) {
      rnapSigmaVisual?.classList.remove('brownian');
      if (state.transcriptionRate === 'BASAL') {
        rnapSigmaVisual?.classList.add('rnap-glide-basal');
      } else if (state.transcriptionRate === 'HIGH') {
        rnapSigmaVisual?.classList.add('rnap-glide-high');
      }
    }

    this.mrnaGroupEl.dataset.transcription = state.transcriptionRate;
    this.ribosomeGroupEl.dataset.rate = state.transcriptionRate;
    const nascentMrna = this.rnapSigmaEl.querySelector('.rnap-nascent-mrna') as SVGPathElement | null;
    if (state.transcriptionRate === 'NONE') {
      this.mrnaGroupEl.style.opacity = '0';
      if (nascentMrna) nascentMrna.setAttribute('opacity', '0');
    } else if (state.transcriptionRate === 'BASAL') {
      this.mrnaGroupEl.style.opacity = '0.45';
      this.mrnaPathEl.style.animationDuration = '2.8s';
      if (nascentMrna) nascentMrna.setAttribute('opacity', '0.55');
    } else {
      this.mrnaGroupEl.style.opacity = '1';
      this.mrnaPathEl.style.animationDuration = '0.95s';
      if (nascentMrna) nascentMrna.setAttribute('opacity', '1');
    }
  }

  private triggerRnapBumpAnimation(): void {
    if (this.bumpTimer !== null) {
      window.clearTimeout(this.bumpTimer);
      this.bumpTimer = null;
    }
    this.isBumpingRnap = true;
    this.isTravelingRnap = false;
    const targetEl = this.engine?.getState().rnapSigmaCrafted ? this.rnapSigmaEl : this.rnapEl;
    const visual = targetEl.querySelector('.mol-visual');
    const laciVisual = this.laciEl.querySelector('.mol-visual');
    visual?.classList.remove('brownian', 'is-bumping', 'rnap-glide-basal', 'rnap-glide-high');
    laciVisual?.classList.remove('is-recoiling');

    // Fase 1: RNApol navega de forma visível até o Promotor (P)
    this.glideNodeFromTo(targetEl, { x: 755, y: 210 }, { x: 415, y: 430 }, 700, () => {
      if (!this.isBumpingRnap) return;
      // Fase 2: Colisão física com o LacI + recuo
      void targetEl.getBoundingClientRect();
      visual?.classList.add('is-bumping');
      laciVisual?.classList.add('is-recoiling');

      this.bumpTimer = this.scheduleTravelTimer(() => {
        visual?.classList.remove('is-bumping');
        laciVisual?.classList.remove('is-recoiling');
        // Fase 3: Desacoplamento / retorno suave para o citoplasma
        this.glideNodeFromTo(targetEl, { x: 415, y: 430 }, { x: 755, y: 210 }, 800, () => {
          this.isBumpingRnap = false;
          this.bumpTimer = null;
          if (this.engine) {
            this.renderState(this.engine.getState());
          }
        });
      }, 480);
    });
  }

  private spawnBurstParticles(x: number, y: number, color: string): void {
    if (!this.stageRootEl) return;
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'burst-particles');
    group.setAttribute('transform', `translate(${x}, ${y})`);
    group.setAttribute('pointer-events', 'none');

    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const dist = 34 + (i % 2) * 14;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;

      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('class', 'burst-particle');
      dot.setAttribute('r', i % 2 === 0 ? '4.5' : '3.2');
      dot.setAttribute('fill', color);
      dot.style.setProperty('--burst-dx', `${dx.toFixed(1)}px`);
      dot.style.setProperty('--burst-dy', `${dy.toFixed(1)}px`);
      group.appendChild(dot);
    }

    this.stageRootEl.appendChild(group);
    window.setTimeout(() => {
      group.remove();
    }, 520);
  }

  private clearCountdownTimers(): void {
    for (const id of this.countdownTimers) {
      window.clearTimeout(id);
    }
    this.countdownTimers.clear();
    if (this.countdownOverlayEl) {
      this.countdownOverlayEl.hidden = true;
      this.countdownOverlayEl.innerHTML = '';
    }
  }

  private clearReactionCallouts(): void {
    for (const id of this.calloutTimers) {
      window.clearTimeout(id);
    }
    this.calloutTimers.clear();
    if (this.stageRootEl) {
      const nodes = this.stageRootEl.querySelectorAll('.reaction-callout');
      for (const node of nodes) {
        node.remove();
      }
    }
  }

  private spawnReactionCallout(eventCode: string): void {
    const spec = LAC_REACTION_CALLOUTS[eventCode];
    if (!spec || !this.stageRootEl) return;

    const x = Math.max(130, Math.min(1070, spec.x));
    const y = Math.max(90, Math.min(620, spec.y));
    const pillW = Math.max(138, Math.min(280, spec.label.length * 8.2 + 28));
    const pillH = 30;

    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'reaction-callout');
    group.setAttribute('data-tone', spec.tone);
    group.setAttribute('transform', `translate(${x}, ${y})`);
    group.setAttribute('pointer-events', 'none');

    const inner = document.createElementNS(SVG_NS, 'g');
    inner.setAttribute('class', 'reaction-callout__inner');

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('class', 'reaction-callout__bg');
    rect.setAttribute('x', (-pillW / 2).toFixed(1));
    rect.setAttribute('y', (-pillH / 2).toFixed(1));
    rect.setAttribute('width', pillW.toFixed(1));
    rect.setAttribute('height', String(pillH));
    rect.setAttribute('rx', '15');

    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('class', 'reaction-callout__text');
    text.setAttribute('x', '0');
    text.setAttribute('y', '4.5');
    text.setAttribute('text-anchor', 'middle');
    text.textContent = spec.label;

    inner.appendChild(rect);
    inner.appendChild(text);
    group.appendChild(inner);
    this.stageRootEl.appendChild(group);

    const timerId = window.setTimeout(() => {
      this.calloutTimers.delete(timerId);
      group.remove();
    }, 1650);
    this.calloutTimers.add(timerId);
  }

  private playStageClearSequence(onComplete: () => void): void {
    this.clearCountdownTimers();
    this.dismissConceptBanner(true, true);
    this.dismissFeedbackToast(true);
    this.isCountdownGateActive = true;
    this.context?.bus.emit('audio:stage-clear', { stage: 1 });
    this.spawnBurstParticles(415, 415, 'var(--status-ok)');
    this.spawnBurstParticles(570, 412, 'var(--small-molecule)');

    if (this.countdownOverlayEl) {
      this.countdownOverlayEl.hidden = false;
      this.countdownOverlayEl.innerHTML = `
        <div class="stage-clear-burst" role="status" aria-live="assertive">
          <div class="stage-clear-burst__flash" aria-hidden="true"></div>
          <div class="stage-clear-burst__ring" aria-hidden="true"></div>
          <div class="stage-clear-burst__slash" aria-hidden="true"></div>
          <span class="stage-clear-burst__kicker">ETAPA 1 · OPERON LAC</span>
          <strong class="stage-clear-burst__headline">STAGE CLEAR!</strong>
          <span class="stage-clear-burst__sub">1º CICLO DE CONTROLE DOMINADO</span>
        </div>
      `;
    }

    const doneTimer = window.setTimeout(() => {
      this.countdownTimers.delete(doneTimer);
      if (this.countdownOverlayEl) {
        this.countdownOverlayEl.hidden = true;
        this.countdownOverlayEl.innerHTML = '';
      }
      onComplete();
    }, 2600);
    this.countdownTimers.add(doneTimer);
  }

  private playBossAlertSequence(onComplete: () => void): void {
    this.clearCountdownTimers();
    this.dismissConceptBanner(true, true);
    this.dismissFeedbackToast(true);
    this.isCountdownGateActive = true;
    this.context?.bus.emit('audio:boss-alert', { bossId: 'mutant-42' });
    this.spawnBurstParticles(570, 412, 'var(--repressor-color)');
    this.spawnBurstParticles(415, 432, 'var(--dna-operator)');

    if (this.countdownOverlayEl) {
      this.countdownOverlayEl.hidden = false;
      this.countdownOverlayEl.innerHTML = `
        <div class="stage-clear-burst stage-clear-burst--boss" role="status" aria-live="assertive">
          <div class="stage-clear-burst__flash" aria-hidden="true"></div>
          <div class="stage-clear-burst__ring" aria-hidden="true"></div>
          <div class="stage-clear-burst__slash" aria-hidden="true"></div>
          <span class="stage-clear-burst__kicker">⚠ ALERTA · TESTE FINAL</span>
          <strong class="stage-clear-burst__headline">BOSS DETECTED!</strong>
          <span class="stage-clear-burst__sub">CEPA MUTANTE #42 · DIAGNÓSTICO CRÍTICO</span>
        </div>
      `;
    }

    const doneTimer = window.setTimeout(() => {
      this.countdownTimers.delete(doneTimer);
      if (this.countdownOverlayEl) {
        this.countdownOverlayEl.hidden = true;
        this.countdownOverlayEl.innerHTML = '';
      }
      onComplete();
    }, 2600);
    this.countdownTimers.add(doneTimer);
  }

  private presentBannerWithCountdown(eventCode: string, goLabel: string): void {
    this.isCountdownGateActive = true;
    const shown = this.showConceptBanner(eventCode, () => {
      this.startCountdownSequence(goLabel);
    });
    if (!shown) {
      this.startCountdownSequence(goLabel);
    }
  }

  private startCountdownSequence(goLabel: string): void {
    this.clearCountdownTimers();
    this.isCountdownGateActive = true;
    const steps: Array<{ label: string; kind: 'tick' | 'go'; step?: number; duration: number }> = [
      { label: '3', kind: 'tick', step: 3, duration: 680 },
      { label: '2', kind: 'tick', step: 2, duration: 680 },
      { label: '1', kind: 'tick', step: 1, duration: 680 },
      { label: goLabel, kind: 'go', duration: 620 },
    ];

    let offset = 0;
    for (const item of steps) {
      const timerId = window.setTimeout(() => {
        this.countdownTimers.delete(timerId);
        if (!this.countdownOverlayEl || !this.context) return;
        this.countdownOverlayEl.hidden = false;
        this.countdownOverlayEl.innerHTML = `<span class="stage-countdown-value" data-go="${item.kind === 'go' ? 'true' : 'false'}">${item.label}</span>`;
        this.context.bus.emit('audio:countdown', {
          kind: item.kind,
          step: item.step,
        });
      }, offset);
      this.countdownTimers.add(timerId);
      offset += item.duration;
    }

    const doneTimer = window.setTimeout(() => {
      this.countdownTimers.delete(doneTimer);
      if (this.countdownOverlayEl) {
        this.countdownOverlayEl.hidden = true;
        this.countdownOverlayEl.innerHTML = '';
      }
      this.isCountdownGateActive = false;
      this.idleMs = 0;
      if (this.engine) {
        this.renderState(this.engine.getState());
      }
    }, offset);
    this.countdownTimers.add(doneTimer);
  }

  private dismissConceptBanner(immediate = false, skipCallback = false): void {
    if (this.conceptBannerTimer !== null) {
      window.clearTimeout(this.conceptBannerTimer);
      this.conceptBannerTimer = null;
    }
    if (this.conceptBannerHideTimer !== null) {
      window.clearTimeout(this.conceptBannerHideTimer);
      this.conceptBannerHideTimer = null;
    }
    const onDismiss = skipCallback ? null : this.conceptBannerOnDismiss;
    this.conceptBannerOnDismiss = null;
    this.conceptBannerPaused = false;
    this.conceptBannerRemainingMs = 0;
    this.conceptBannerEl.dataset.paused = 'false';
    this.conceptBannerEl.dataset.visible = 'false';
    if (immediate) {
      this.conceptBannerEl.dataset.exiting = 'false';
      this.conceptBannerEl.hidden = true;
      onDismiss?.();
    } else {
      this.conceptBannerEl.dataset.exiting = 'true';
      this.conceptBannerHideTimer = window.setTimeout(() => {
        this.conceptBannerEl.dataset.exiting = 'false';
        this.conceptBannerEl.hidden = true;
        onDismiss?.();
      }, 280);
    }
  }

  private dismissFeedbackToast(immediate = false): void {
    if (this.feedbackTimer !== null) {
      window.clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    if (this.feedbackHideTimer !== null) {
      window.clearTimeout(this.feedbackHideTimer);
      this.feedbackHideTimer = null;
    }
    this.feedbackToastEl.dataset.visible = 'false';
    if (immediate) {
      this.feedbackToastEl.hidden = true;
    } else {
      this.feedbackHideTimer = window.setTimeout(() => {
        this.feedbackToastEl.hidden = true;
      }, 280);
    }
  }

  private showConceptBanner(eventCode: string, onDismiss?: () => void): boolean {
    const isCenterBanner = CENTER_CONCEPT_BANNERS.has(eventCode);
    if (!isCenterBanner && this.engine?.getState().phase === 'challenge') {
      if (LAC_REACTION_CALLOUTS[eventCode]) {
        this.spawnReactionCallout(eventCode);
        return true;
      }
    }

    const spec = LAC_CONCEPT_BANNERS[eventCode];
    if (!spec) return false;

    this.dismissFeedbackToast(true);
    this.dismissConceptBanner(true, true);

    const totalMs = isCenterBanner ? 4500 : 2900;
    this.conceptBannerOnDismiss = onDismiss ?? null;
    this.conceptBannerPaused = false;
    this.conceptBannerRemainingMs = totalMs;
    this.conceptBannerStartedAt = Date.now();
    this.conceptBannerEl.style.setProperty('--banner-duration', `${totalMs}ms`);
    this.conceptBannerEl.dataset.tone = spec.tone;
    this.conceptBannerEl.dataset.placement = isCenterBanner ? 'center' : 'corner';
    this.conceptBannerEl.dataset.exiting = 'false';
    this.conceptBannerEl.dataset.paused = 'false';
    this.conceptBannerEl.innerHTML = `
      <div class="concept-banner__actions">
        <button type="button" class="concept-banner__pause" aria-pressed="false" aria-label="Pausar contagem do aviso" title="Pausar / Retomar">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
            <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
            <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
          </svg>
        </button>
        <button type="button" class="concept-banner__close" aria-label="Fechar aviso" title="Fechar">&times;</button>
      </div>
      <span class="concept-banner__eyebrow">${spec.eyebrow}</span>
      <strong class="concept-banner__title">${spec.title}</strong>
      <span class="concept-banner__subtitle">${spec.subtitle}</span>
      <span class="concept-banner__timer" aria-hidden="true"></span>
    `;
    const pauseBtn = this.conceptBannerEl.querySelector('.concept-banner__pause') as HTMLButtonElement;
    const closeBtn = this.conceptBannerEl.querySelector('.concept-banner__close') as HTMLButtonElement;
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleConceptBannerPause(pauseBtn);
    });
    closeBtn.addEventListener('click', () => this.dismissConceptBanner());

    this.conceptBannerEl.dataset.visible = 'false';
    this.conceptBannerEl.hidden = false;
    void this.conceptBannerEl.offsetWidth;
    this.conceptBannerEl.dataset.visible = 'true';

    this.conceptBannerTimer = window.setTimeout(() => {
      this.dismissConceptBanner();
    }, totalMs);
    return true;
  }

  private toggleConceptBannerPause(pauseBtn: HTMLButtonElement): void {
    if (!this.conceptBannerEl || this.conceptBannerEl.hidden) return;

    if (!this.conceptBannerPaused) {
      const elapsed = Date.now() - this.conceptBannerStartedAt;
      this.conceptBannerRemainingMs = Math.max(400, this.conceptBannerRemainingMs - elapsed);
      if (this.conceptBannerTimer !== null) {
        window.clearTimeout(this.conceptBannerTimer);
        this.conceptBannerTimer = null;
      }
      this.conceptBannerPaused = true;
      this.conceptBannerEl.dataset.paused = 'true';
      pauseBtn.setAttribute('aria-pressed', 'true');
      pauseBtn.setAttribute('aria-label', 'Retomar contagem do aviso');
      pauseBtn.innerHTML = `
        <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
          <polygon points="4,2.5 13.5,8 4,13.5" />
        </svg>
      `;
      return;
    }

    this.conceptBannerPaused = false;
    this.conceptBannerStartedAt = Date.now();
    this.conceptBannerEl.dataset.paused = 'false';
    pauseBtn.setAttribute('aria-pressed', 'false');
    pauseBtn.setAttribute('aria-label', 'Pausar contagem do aviso');
    pauseBtn.innerHTML = `
      <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
        <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
        <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
      </svg>
    `;
    this.conceptBannerTimer = window.setTimeout(() => {
      this.dismissConceptBanner();
    }, this.conceptBannerRemainingMs);
  }

  private triggerSnapAnimation(targetEl: SVGGElement): void {
    const visual = targetEl.querySelector('.mol-visual');
    if (!visual) return;
    visual.classList.remove('is-snapping');
    void targetEl.getBoundingClientRect();
    visual.classList.add('is-snapping');
    window.setTimeout(() => visual.classList.remove('is-snapping'), 460);
  }

  private showMoleculeFocusPopup(spec: MoleculeSpec): void {
    this.focusPopupCardEl.innerHTML = `
      <div class="focus-popup__head">
        <div class="focus-popup__thumb" aria-hidden="true">${this.getThumbnailSvg(spec.id)}</div>
        <div class="focus-popup__heading">
          <span class="scan-card__tag" data-role="${spec.role}">${spec.label}</span>
          <h3 class="focus-popup__title" id="focus-popup-title">${spec.fullName}</h3>
        </div>
        <button type="button" class="focus-popup__close" aria-label="Fechar janela">&times;</button>
      </div>
      <p class="focus-popup__body">${spec.summary}</p>
      <p class="focus-popup__detail">${spec.manualEntry}</p>
      <div class="focus-popup__footer">
        <button type="button" class="btn-primary focus-popup__ok">${
          this.pendingFlySpec ? 'Registrar no Notebook' : 'Entendi'
        }</button>
      </div>
    `;

    this.openFocusPopupEl();
  }

  private openContextPopup(contextId: string): void {
    const info: StageContextInfo | undefined = LAC_STAGE_CONTEXT_INFO[contextId];
    if (!info || !this.engine) return;

    this.context?.bus.emit('notebook:note', {
      id: info.id,
      tag: info.tag,
      role: info.role,
      title: info.title,
      description: `${info.description} ${info.hint}`,
    });

    const state = this.engine.getState();
    const isOpenChannel = contextId === 'channel-glucose' && state.glucoseOpen;

    this.pendingFlySpec = null;
    this.focusPopupCardEl.innerHTML = `
      <div class="focus-popup__head">
        <div class="focus-popup__thumb" aria-hidden="true">${this.getThumbnailSvg(contextId)}</div>
        <div class="focus-popup__heading">
          <span class="scan-card__tag" data-role="${info.role}">${info.tag}</span>
          <h3 class="focus-popup__title" id="focus-popup-title">${info.title}</h3>
        </div>
        <button type="button" class="focus-popup__close" aria-label="Fechar janela">&times;</button>
      </div>
      <p class="focus-popup__body">${info.description}</p>
      <p class="focus-popup__detail">${info.hint}</p>
      <div class="focus-popup__footer">
        ${
          isOpenChannel
            ? `<button type="button" class="btn-ghost" data-action="close-channel">Fechar Canal</button>`
            : ''
        }
        <button type="button" class="btn-primary focus-popup__ok">Entendi</button>
      </div>
    `;

    const closeChannelBtn = this.focusPopupCardEl.querySelector('[data-action="close-channel"]') as HTMLButtonElement | null;
    if (closeChannelBtn) {
      closeChannelBtn.addEventListener('click', () => {
        if (contextId === 'channel-lactose') {
          this.handleToggleLactose();
        } else if (contextId === 'channel-glucose') {
          this.handleToggleGlucose();
        }
        this.closeFocusPopup();
      });
    }

    this.openFocusPopupEl();
  }

  private showClueFocusPopup(clue: InvestigativeClue): void {
    this.pendingFlySpec = null;
    this.focusPopupCardEl.innerHTML = `
      <div class="focus-popup__head">
        <div class="focus-popup__thumb" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="var(--dna-backbone)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>
        <div class="focus-popup__heading">
          <span class="scan-card__tag" data-role="small-molecule">${clue.tag}</span>
          <h3 class="focus-popup__title" id="focus-popup-title">${clue.shortText}</h3>
        </div>
        <button type="button" class="focus-popup__close" aria-label="Fechar janela">&times;</button>
      </div>
      <p class="focus-popup__body">${clue.detailText}</p>
      <p class="focus-popup__detail">Estado: ${
        clue.solved ? '✓ Etapa já resolvida na célula.' : 'Em investigação — explore e teste na célula.'
      }</p>
      <div class="focus-popup__footer">
        <button type="button" class="btn-primary focus-popup__ok">Voltar à Célula</button>
      </div>
    `;

    this.openFocusPopupEl();
  }

  private openFocusPopupEl(): void {
    this.focusPopupBackdropEl.hidden = false;
    this.focusPopupBackdropEl.dataset.open = 'true';

    const closeBtn = this.focusPopupCardEl.querySelector('.focus-popup__close') as HTMLButtonElement;
    const okBtn = this.focusPopupCardEl.querySelector('.focus-popup__ok') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => this.closeFocusPopup());
    okBtn.addEventListener('click', () => this.closeFocusPopup());
  }

  private closeFocusPopup(): void {
    const flySpec = this.pendingFlySpec;
    this.pendingFlySpec = null;
    this.focusPopupBackdropEl.dataset.open = 'false';
    this.focusPopupBackdropEl.hidden = true;

    if (flySpec) {
      this.animateCopyToPool(flySpec);
    }
  }

  private animateCopyToPool(spec: MoleculeSpec): void {
    const targetBtn = document.querySelector('.hud-manual-btn') as HTMLElement | null;
    const endRect = targetBtn?.getBoundingClientRect();
    const startX = window.innerWidth * 0.5;
    const startY = window.innerHeight * 0.48;
    const endX = endRect ? endRect.left + endRect.width / 2 : window.innerWidth - 70;
    const endY = endRect ? endRect.top + endRect.height / 2 : 34;

    const token = document.createElement('div');
    token.className = 'pool-fly-token';
    token.dataset.role = spec.role;
    token.textContent = spec.label;
    token.style.left = `${startX}px`;
    token.style.top = `${startY}px`;
    document.body.appendChild(token);

    requestAnimationFrame(() => {
      token.style.transform = `translate(${endX - startX}px, ${endY - startY}px) scale(0.75)`;
      token.style.opacity = '0.2';
    });

    window.setTimeout(() => {
      token.remove();
      if (targetBtn) {
        targetBtn.classList.add('is-snapping');
        window.setTimeout(() => targetBtn.classList.remove('is-snapping'), 420);
      }
    }, 520);
  }

  private getThumbnailSvg(id: string): string {
    switch (id) {
      case 'laci':
        return `<svg viewBox="-64 -48 118 116"><path d="M -56 2 C -56 -34, 38 -38, 38 -20 L 38 -11 L 20 2 L 38 15 L 38 22 L 20 22 L 0 54 L -20 22 L -52 22 Z" fill="var(--repressor-color)" stroke="#fda4af" stroke-width="3" /></svg>`;
      case 'rnap':
        return `<svg viewBox="-52 -42 104 78"><path d="M -42 -10 C -42 -34, 42 -34, 42 -10 L 38 14 C 18 22, -18 22, -38 14 Z" fill="var(--enzyme-core)" stroke="#a5b4fc" stroke-width="3" /></svg>`;
      case 'sigma':
        return `<svg viewBox="-30 -30 60 60"><path d="M -20 -12 C -20 -22, 20 -22, 20 -12 L 16 8 L 12 8 L 12 22 L -12 22 L -12 8 L -16 8 Z" fill="#a855f7" stroke="#e9d5ff" stroke-width="2.4" /></svg>`;
      case 'rnap-sigma':
        return `<svg viewBox="-56 -46 112 96"><path d="M -46 -14 C -46 -38, 46 -38, 46 -14 L 42 14 L 30 14 L 30 38 L -30 38 L -30 14 L -42 14 Z" fill="var(--enzyme-core)" stroke="#a5b4fc" stroke-width="3" /><path d="M -24 12 L 24 12 L 24 38 L -24 38 Z" fill="#a855f7" stroke="#e9d5ff" stroke-width="2" /></svg>`;
      case 'cap':
        return `<svg viewBox="-44 -40 88 80"><path d="M -32 -16 C -32 -30, 32 -30, 32 -16 L 28 16 C 14 24, -14 24, -28 16 Z" fill="var(--activator-color)" stroke="#6ee7b7" stroke-width="3" /></svg>`;
      case 'camp':
        return `<svg viewBox="-32 -32 64 64"><circle r="22" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="2.5" /><circle r="14" fill="none" stroke="#92400e" stroke-width="2" stroke-dasharray="4 3" /></svg>`;
      case 'cap-camp':
        return `<svg viewBox="-48 -44 96 80"><path d="M -36 -22 C -28 -36, 28 -36, 36 -22 L 30 12 L 25 12 A 25 25 0 0 1 -25 12 L -30 12 Z" fill="var(--activator-color)" stroke="#a7f3d0" stroke-width="3" /><circle cx="-18" cy="-22" r="7" fill="var(--small-molecule)" /><circle cx="18" cy="-22" r="7" fill="var(--small-molecule)" /></svg>`;
      case 'pde':
        return `<svg viewBox="-34 -34 68 68"><path d="M 22 -9 L 3 0 L 22 9 A 24 24 0 1 1 22 -9 Z" fill="#0d9488" stroke="#5eead4" stroke-width="2.5" /></svg>`;
      case 'eiia':
        return `<svg viewBox="-34 -28 68 56"><path d="M -22 -14 C -10 -22, 10 -22, 22 -14 L 26 8 C 26 18, -26 18, -26 8 Z" fill="#e11d48" stroke="#fda4af" stroke-width="2.2" /></svg>`;
      case 'allolactose':
        return `<svg viewBox="-34 -34 68 68"><polygon points="0,-24 26,0 0,24 -26,0" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="2.5" /></svg>`;
      case 'ext-lactose':
        return `<svg viewBox="-32 -24 64 48"><polygon points="-10,-13 4,0 -10,13 -24,0" fill="var(--small-molecule)" stroke="#fef3c7" stroke-width="2" /><polygon points="11,-10 23,0 11,10 -1,0" fill="var(--small-molecule)" fill-opacity="0.88" stroke="#fef3c7" stroke-width="1.8" /></svg>`;
      case 'ext-glucose':
        return `<svg viewBox="-26 -26 52 52"><polygon points="0,-16 14,-8 14,8 0,16 -14,8 -14,-8" fill="var(--dna-backbone)" stroke="#e0f2fe" stroke-width="2.2" /></svg>`;
      case 'adenylate-cyclase':
        return `<svg viewBox="-36 -32 72 64"><path d="M -22 -12 C -22 -24, 22 -24, 22 -12 L 26 14 C 26 24, -26 24, -26 14 Z" fill="#0f766e" stroke="#5eead4" stroke-width="2.5" /><text y="4" text-anchor="middle" fill="#ccfbf1" font-family="monospace" font-size="14" font-weight="700">AC</text></svg>`;
      case 'beta-gal-basal':
        return `<svg viewBox="-34 -24 68 48"><circle cx="-11" cy="0" r="14" fill="#4f46e5" stroke="#a5b4fc" stroke-width="2" /><circle cx="11" cy="0" r="14" fill="#4338ca" stroke="#a5b4fc" stroke-width="2" /></svg>`;
      case 'ribosome':
        return `<svg viewBox="-32 -28 64 56"><ellipse cx="0" cy="-6" rx="22" ry="12" fill="#8b5cf6" stroke="#ddd6fe" stroke-width="2" /><ellipse cx="0" cy="10" rx="16" ry="8" fill="#7c3aed" stroke="#ddd6fe" stroke-width="2" /></svg>`;
      case 'channel-lactose':
      case 'channel-glucose': {
        const accent = id === 'channel-lactose' ? 'var(--small-molecule)' : 'var(--dna-backbone)';
        return `<svg viewBox="-40 -32 80 64"><rect x="-32" y="-20" width="24" height="40" rx="7" fill="#1e293b" stroke="${accent}" stroke-width="2.5" /><rect x="8" y="-20" width="24" height="40" rx="7" fill="#1e293b" stroke="${accent}" stroke-width="2.5" /></svg>`;
      }
      default:
        return `<svg viewBox="-40 -26 80 52"><rect x="-32" y="-18" width="64" height="36" rx="8" fill="rgba(56, 189, 248, 0.22)" stroke="var(--dna-backbone)" stroke-width="2.5" /></svg>`;
    }
  }

  private showFeedback(feedback: ActionFeedback, durationMs = 6500): void {
    this.dismissConceptBanner(true);
    this.dismissFeedbackToast(true);

    this.feedbackToastEl.innerHTML = `
      <span class="feedback-toast__text"></span>
      <button type="button" class="feedback-toast__close" aria-label="Fechar aviso">&times;</button>
    `;
    const textEl = this.feedbackToastEl.querySelector('.feedback-toast__text') as HTMLElement;
    const closeBtn = this.feedbackToastEl.querySelector('.feedback-toast__close') as HTMLButtonElement;
    textEl.textContent = feedback.message;

    closeBtn.addEventListener('click', () => this.dismissFeedbackToast());

    this.feedbackToastEl.dataset.tone = feedback.valid ? 'ok' : 'error';
    this.feedbackToastEl.hidden = false;
    void this.feedbackToastEl.offsetWidth;
    this.feedbackToastEl.dataset.visible = 'true';

    this.feedbackTimer = window.setTimeout(() => this.dismissFeedbackToast(), durationMs);
  }

  private openChallengeBriefingModal(): void {
    if (!this.challengeBriefingBackdropEl) return;
    this.isCountdownGateActive = true;
    this.dismissConceptBanner(true, true);
    this.dismissFeedbackToast(true);
    this.challengeBriefingBackdropEl.hidden = false;
    this.challengeBriefingBackdropEl.dataset.open = 'true';
  }

  private closeChallengeBriefingModal(): void {
    if (!this.challengeBriefingBackdropEl) return;
    this.challengeBriefingBackdropEl.dataset.open = 'false';
    this.challengeBriefingBackdropEl.hidden = true;
  }

  private openBossEventModal(): void {
    if (!this.bossBackdropEl) return;
    this.isCountdownGateActive = false;
    this.bossBackdropEl.hidden = false;
    this.bossBackdropEl.dataset.open = 'true';
  }

  private closeBossEventModal(): void {
    if (!this.bossBackdropEl) return;
    this.bossBackdropEl.dataset.open = 'false';
    this.bossBackdropEl.hidden = true;
  }

  private openMutationModal(): void {
    this.bossEngine.reset();
    this.resetBossLabUi();
    this.renderBossLabState(this.bossEngine.getState());
    this.mutationBackdropEl.hidden = false;
    this.mutationBackdropEl.dataset.open = 'true';
  }

  private closeMutationModal(): void {
    this.clearBossDragCleanups();
    this.mutationBackdropEl.dataset.open = 'false';
    this.mutationBackdropEl.hidden = true;
  }

  public devJump(
    mode: 'boss' | 'boss-lab' | 'challenge' | 'stageclear',
    challengeSec?: number,
  ): void {
    if (!this.engine || !this.context) return;
    this.clearCountdownTimers();
    this.dismissConceptBanner(true, true);
    this.dismissFeedbackToast(true);
    this.closeFocusPopup();
    this.closeChallengeBriefingModal();
    this.closeBossEventModal();
    this.closeMutationModal();
    this.briefingBackdropEl.dataset.open = 'false';
    this.briefingBackdropEl.hidden = true;
    this.introCountdownDone = true;

    if (mode === 'boss') {
      const state = this.engine.jumpToBossReady();
      this.bossPromptShown = true;
      this.renderState(state);
      this.syncPoolAndManual();
      this.playBossAlertSequence(() => this.openBossEventModal());
      return;
    }

    if (mode === 'boss-lab') {
      const state = this.engine.jumpToBossReady();
      this.bossPromptShown = true;
      this.isCountdownGateActive = false;
      this.renderState(state);
      this.syncPoolAndManual();
      this.openMutationModal();
      return;
    }

    const targetMs = (challengeSec ?? 40) * 1000;
    const state = this.engine.jumpToChallenge(targetMs);
    this.renderState(state);
    this.syncPoolAndManual();
    if (mode === 'stageclear') {
      this.playStageClearSequence(() => this.openChallengeBriefingModal());
    } else {
      this.openChallengeBriefingModal();
    }
  }

  private clearBossDragCleanups(): void {
    for (const cleanup of this.bossLabCleanups) {
      cleanup();
    }
    this.bossLabCleanups = [];
  }

  private bindBossLabInteractions(): void {
    this.bossStimGlucoseBtn.addEventListener('click', () => this.handleBossToggleGlucose());
    this.bossStimLactoseBtn.addEventListener('click', () => this.handleBossToggleLactose());

    const operatorZoneEl = this.bossSvgEl.querySelector('#boss-zone-operator') as SVGGElement;
    operatorZoneEl.addEventListener('click', () => {
      if (!this.bossEngine.getState().rescued) {
        this.handleBossTestRepressor();
      }
    });

    const mutantLaciEl = this.bossSvgEl.querySelector('#boss-mutant-laci') as SVGGElement;
    mutantLaciEl.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0 || this.bossEngine.getState().rescued) return;
      downEvent.preventDefault();
      const startX = downEvent.clientX;
      const startY = downEvent.clientY;
      let svgX = 205;
      let svgY = 62;
      mutantLaciEl.style.cursor = 'grabbing';

      const toSvgCoords = (clientX: number, clientY: number): { x: number; y: number } => {
        const ctm = this.bossSvgEl.getScreenCTM();
        if (!ctm) return { x: 205, y: 62 };
        const pt = this.bossSvgEl.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const mapped = pt.matrixTransform(ctm.inverse());
        return { x: mapped.x, y: mapped.y };
      };

      const onMove = (moveEvent: PointerEvent): void => {
        const pos = toSvgCoords(moveEvent.clientX, moveEvent.clientY);
        svgX = Math.max(36, Math.min(504, pos.x));
        svgY = Math.max(46, Math.min(144, pos.y));
        mutantLaciEl.setAttribute('transform', `translate(${svgX.toFixed(1)}, ${svgY.toFixed(1)})`);
      };

      const finish = (upEvent: PointerEvent): void => {
        cleanup();
        mutantLaciEl.style.cursor = 'grab';
        mutantLaciEl.setAttribute('transform', 'translate(205, 62)');
        const dist = Math.hypot(upEvent.clientX - startX, upEvent.clientY - startY);
        const overOperator = svgX >= 135 && svgX <= 275 && svgY >= 80 && svgY <= 152;
        if (dist < 10 || overOperator) {
          this.handleBossTestRepressor();
        }
      };

      const cleanup = (): void => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      this.bossLabCleanups.push(cleanup);
    });

    this.bossPlasmidGridEl.innerHTML = '';
    for (const plasmid of LAC_BOSS_PLASMIDS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'boss-plasmid-card';
      card.dataset.plasmidId = plasmid.id;
      card.innerHTML = `
        <span class="boss-plasmid-card__badge">${plasmid.badge}</span>
        <strong class="boss-plasmid-card__title">${plasmid.title}</strong>
        <span class="boss-plasmid-card__sub">${plasmid.subtitle}</span>
      `;

      card.addEventListener('pointerdown', (downEvent) => {
        if (downEvent.button !== 0 || this.bossEngine.getState().rescued) return;
        downEvent.preventDefault();
        const startX = downEvent.clientX;
        const startY = downEvent.clientY;
        let dragging = false;
        let ghostEl: HTMLElement | null = null;

        const isOverPreview = (x: number, y: number): boolean => {
          const rect = this.bossLabPreviewEl.getBoundingClientRect();
          return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        };

        const onMove = (moveEvent: PointerEvent): void => {
          const dist = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);
          if (!dragging && dist > 10) {
            dragging = true;
            ghostEl = document.createElement('div');
            ghostEl.className = 'boss-drag-ghost';
            ghostEl.textContent = `${plasmid.badge} · ${plasmid.title}`;
            document.body.appendChild(ghostEl);
          }
          if (ghostEl) {
            ghostEl.style.left = `${moveEvent.clientX}px`;
            ghostEl.style.top = `${moveEvent.clientY}px`;
            this.bossLabPreviewEl.dataset.dropActive = isOverPreview(
              moveEvent.clientX,
              moveEvent.clientY,
            )
              ? 'true'
              : 'false';
          }
        };

        const finish = (upEvent: PointerEvent): void => {
          cleanup();
          if (!dragging || isOverPreview(upEvent.clientX, upEvent.clientY)) {
            this.handleBossApplyPlasmid(plasmid.id);
          }
        };

        const cleanup = (): void => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', finish);
          window.removeEventListener('pointercancel', finish);
          ghostEl?.remove();
          ghostEl = null;
          this.bossLabPreviewEl.dataset.dropActive = 'false';
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        this.bossLabCleanups.push(cleanup);
      });

      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!this.bossEngine.getState().rescued) {
            this.handleBossApplyPlasmid(plasmid.id);
          }
        }
      });

      this.bossPlasmidGridEl.appendChild(card);
    }
  }

  private resetBossLabUi(): void {
    this.mutationFeedbackEl.hidden = true;
    this.mutationFeedbackEl.textContent = '';
    delete this.mutationFeedbackEl.dataset.correct;
    this.mutationFooterEl.hidden = true;
    this.mutationFooterEl.innerHTML = '';
    this.bossLabPreviewEl.dataset.dropActive = 'false';
    const cards = this.bossPlasmidGridEl.querySelectorAll<HTMLButtonElement>('.boss-plasmid-card');
    for (const card of cards) {
      delete card.dataset.state;
      card.disabled = false;
    }
  }

  private showBossFeedback(valid: boolean, message: string): void {
    this.mutationFeedbackEl.hidden = false;
    this.mutationFeedbackEl.dataset.correct = valid ? 'true' : 'false';
    this.mutationFeedbackEl.textContent = message;
  }

  private handleBossTestRepressor(): void {
    if (!this.context) return;
    const result = this.bossEngine.testMutantRepressor();
    const mutantBodyEl = this.bossSvgEl.querySelector('.boss-mutant-laci__body') as SVGGElement | null;
    if (mutantBodyEl && !result.valid) {
      mutantBodyEl.classList.remove('is-boss-recoiling');
      void mutantBodyEl.getBoundingClientRect();
      mutantBodyEl.classList.add('is-boss-recoiling');
    }
    this.context.bus.emit('feedback:action', {
      valid: result.valid,
      eventCode: result.eventCode,
      message: result.message,
    });
    this.renderBossLabState(result.state);
    this.showBossFeedback(result.valid, result.message);
  }

  private handleBossToggleGlucose(): void {
    if (!this.context) return;
    const result = this.bossEngine.toggleGlucosePulse();
    this.context.bus.emit('feedback:action', {
      valid: result.valid,
      eventCode: result.eventCode,
      message: result.message,
    });
    this.renderBossLabState(result.state);
    this.showBossFeedback(true, result.message);
  }

  private handleBossToggleLactose(): void {
    if (!this.context) return;
    const result = this.bossEngine.toggleLactosePulse();
    this.context.bus.emit('feedback:action', {
      valid: result.valid,
      eventCode: result.eventCode,
      message: result.message,
    });
    this.renderBossLabState(result.state);
    this.showBossFeedback(true, result.message);
  }

  private handleBossApplyPlasmid(id: BossPlasmidId): void {
    if (!this.context) return;
    const result = this.bossEngine.applyRescuePlasmid(id);
    const { nextLevelId } = this.context.assessment.recordMutationAttempt(
      LAC_LEVEL_ID,
      result.valid,
    );

    this.context.bus.emit('feedback:action', {
      valid: result.valid,
      eventCode: result.eventCode,
      message: result.message,
    });

    const cards = this.bossPlasmidGridEl.querySelectorAll<HTMLButtonElement>('.boss-plasmid-card');
    for (const card of cards) {
      if (card.dataset.plasmidId === id) {
        card.dataset.state = result.valid ? 'correct' : 'wrong';
      } else if (result.valid) {
        delete card.dataset.state;
      }
      if (result.valid) {
        card.disabled = true;
      }
    }

    this.renderBossLabState(result.state);
    this.showBossFeedback(result.valid, result.message);

    if (!result.valid) {
      this.mutationFooterEl.hidden = true;
      return;
    }

    const score = this.context.assessment.calculateLevelScore(LAC_LEVEL_ID);
    this.context.bus.emit('level:completed', {
      levelId: LAC_LEVEL_ID,
      nextLevelId,
    });

    this.mutationFooterEl.hidden = false;
    this.mutationFooterEl.innerHTML = `
      <div class="mutation-summary">
        <p class="mutation-summary__text">${LAC_EXIT_MUTATION.successSummary}</p>
        <p class="mutation-summary__score">Pontuação do Nível 1: <strong>${score.total} / 100 pts</strong></p>
      </div>
      <div class="mutation-summary__actions">
        <button type="button" class="btn-ghost" data-action="autonomous">Observar Célula Autônoma</button>
        <button type="button" class="btn-ghost" data-action="replay">Repetir Nível 1</button>
        <button type="button" class="btn-primary" data-action="close">Concluir Nível 1</button>
      </div>
    `;

    const autonomousBtn = this.mutationFooterEl.querySelector('[data-action="autonomous"]') as HTMLButtonElement;
    const replayBtn = this.mutationFooterEl.querySelector('[data-action="replay"]') as HTMLButtonElement;
    const closeBtn = this.mutationFooterEl.querySelector('[data-action="close"]') as HTMLButtonElement;

    autonomousBtn.addEventListener('click', () => {
      this.closeMutationModal();
      this.toggleAutonomousMode(true);
    });
    replayBtn.addEventListener('click', () => this.reset());
    closeBtn.addEventListener('click', () => {
      this.closeMutationModal();
      this.showFeedback({
        valid: true,
        eventCode: 'LEVEL_COMPLETED',
        message: 'Nível 1 concluído! Nível 2 (Cromatina) desbloqueado para a próxima fase.',
      });
    });
  }

  private renderBossLabState(state: LacBossState): void {
    this.bossSvgEl.dataset.rate = state.transcriptionState;
    this.bossSvgEl.dataset.rescued = state.rescued ? 'true' : 'false';

    this.bossStimGlucoseBtn.setAttribute('aria-pressed', state.glucosePulseActive ? 'true' : 'false');
    this.bossStimGlucoseBtn.textContent = state.glucosePulseActive
      ? '✓ Pulso de Glicose (ON)'
      : '+ Pulso de Glicose';

    this.bossStimLactoseBtn.setAttribute('aria-pressed', state.lactosePulseActive ? 'true' : 'false');
    this.bossStimLactoseBtn.textContent = state.lactosePulseActive
      ? '✓ Pulso de Lactose (ON)'
      : '+ Pulso de Lactose';

    const lactLabel = state.lactosePulseActive ? '100% Lactose' : '0% Lactose';
    const glucLabel = state.glucosePulseActive ? '100% Glicose' : '0% Glicose';
    const mediumText = `Meio: ${lactLabel} · ${glucLabel}`;
    this.bossMediumChipEl.textContent = mediumText;

    const extLabelEl = this.bossSvgEl.querySelector('#boss-ext-label') as SVGTextElement | null;
    if (extLabelEl) {
      extLabelEl.textContent = `Meio externo: ${lactLabel} · ${glucLabel}`;
    }

    const extLactEl = this.bossSvgEl.querySelector('#boss-ext-lactose') as SVGGElement | null;
    const extGlucEl = this.bossSvgEl.querySelector('#boss-ext-glucose') as SVGGElement | null;
    if (extLactEl) extLactEl.toggleAttribute('hidden', !state.lactosePulseActive);
    if (extGlucEl) extGlucEl.toggleAttribute('hidden', !state.glucosePulseActive);

    const capCampEl = this.bossSvgEl.querySelector('#boss-cap-camp') as SVGGElement | null;
    if (capCampEl) capCampEl.toggleAttribute('hidden', state.glucosePulseActive);

    const mutantLaciEl = this.bossSvgEl.querySelector('#boss-mutant-laci') as SVGGElement | null;
    const wildtypeLaciEl = this.bossSvgEl.querySelector('#boss-wildtype-laci') as SVGGElement | null;
    if (mutantLaciEl) mutantLaciEl.toggleAttribute('hidden', state.rescued);
    if (wildtypeLaciEl) {
      wildtypeLaciEl.toggleAttribute('hidden', !state.rescued);
      wildtypeLaciEl.dataset.visible = state.rescued ? 'true' : 'false';
    }

    this.bossRateChipEl.classList.remove('mutant-preview__chip--active', 'mutant-preview__chip--rescued');
    if (state.transcriptionState === 'OFF') {
      this.bossRateChipEl.classList.add('mutant-preview__chip--rescued');
      this.bossRateChipEl.textContent = 'β-gal: OFF · Controle Restaurado!';
    } else if (state.transcriptionState === 'BASAL') {
      this.bossRateChipEl.classList.add('mutant-preview__chip--active');
      this.bossRateChipEl.textContent = state.rescued
        ? 'β-gal: Basal (Indução + Repressão por Glicose)'
        : 'β-gal: Basal (Ainda NÃO desliga!)';
    } else {
      this.bossRateChipEl.classList.add('mutant-preview__chip--active');
      this.bossRateChipEl.textContent = state.rescued
        ? 'β-gal: ON 100% (Induzida por Lactose)'
        : 'β-gal: ON 100% Constitutiva';
    }

    this.bossEvRepressorEl.dataset.checked = state.testedMutantRepressor ? 'true' : 'false';
    this.bossEvGlucoseEl.dataset.checked = state.testedGlucose ? 'true' : 'false';
    this.bossEvLactoseEl.dataset.checked = state.testedLactose ? 'true' : 'false';
  }
}
