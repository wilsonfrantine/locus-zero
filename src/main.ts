import './styles/tokens.css';
import './styles/animations.css';
import './styles/layout.css';

import { AssessmentEngine } from './core/AssessmentEngine';
import { EventBus } from './core/EventBus';
import {
  enterFullscreen,
  exitFullscreen,
  isFullscreen,
  isFullscreenSupported,
  onFullscreenChange,
  toggleFullscreen,
} from './core/FullscreenManager';
import type { DevJumpMode, GameRuntimeHandle } from './core/GameRuntime';
import { SoundManager } from './core/SoundManager';
import type { StorageAdapter } from './core/types';

function createLocalStorageAdapter(): StorageAdapter {
  const memoryFallback = new Map<string, string>();

  return {
    getItem(key: string): string | null {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memoryFallback.get(key) ?? null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        memoryFallback.set(key, value);
      }
    },
    removeItem(key: string): void {
      try {
        window.localStorage.removeItem(key);
      } catch {
        memoryFallback.delete(key);
      }
    },
  };
}

/**
 * Gera a dupla hélice vetorial periódica (λ = 320, amplitude = 34) para animação
 * pura em GPU (rolagem infinita + rotação 3D dos pares de bases sincronizada).
 */
function buildLandingDnaSvg(): string {
  const LAMBDA = 320;
  const HALF = LAMBDA / 2; // 160
  const Q = LAMBDA / 4; // 80
  const AMP = 34;
  const C1X = 27.2; // 0.34 * Q
  const C1Y = 18.16; // 0.534 * AMP
  const C2X = 51.2; // 0.64 * Q
  const C2Y = AMP;

  const backSegments: string[] = [];
  const frontSegments: string[] = [];

  for (let xk = -HALF; xk <= 1600; xk += HALF) {
    backSegments.push(
      `M ${xk - Q} ${C2Y} C ${xk - C2X} ${C2Y}, ${xk - C1X} ${C1Y}, ${xk} 0 C ${xk + C1X} -${C1Y}, ${xk + C2X} -${C2Y}, ${xk + Q} -${C2Y}`,
    );
    frontSegments.push(
      `M ${xk - Q} -${C2Y} C ${xk - C2X} -${C2Y}, ${xk - C1X} -${C1Y}, ${xk} 0 C ${xk + C1X} ${C1Y}, ${xk + C2X} ${C2Y}, ${xk + Q} ${C2Y}`,
    );
  }

  const pairPalettes: Array<[string, string]> = [
    ['#7dd3fc', '#38bdf8'],
    ['#38bdf8', '#0ea5e9'],
  ];

  const rungs: string[] = [];
  const RUNG_STEP = 32; // 10 pares de bases por volta de 320px (geometria B-DNA)
  let pairIndex = 0;
  for (let x = -64; x <= 1568; x += RUNG_STEP) {
    const phasePos = ((x % LAMBDA) + LAMBDA) % LAMBDA;
    const delaySec = ((phasePos / LAMBDA) * 22).toFixed(3);
    const [topColor, bottomColor] = pairPalettes[pairIndex % pairPalettes.length];
    pairIndex += 1;

    rungs.push(
      `<g transform="translate(${x}, 0)">
        <g class="landing-dna-rung" style="animation-delay: -${delaySec}s">
          <line x1="0" y1="-31.5" x2="0" y2="-2" stroke="${topColor}" stroke-opacity="0.52" stroke-width="2.1" stroke-linecap="round" />
          <line x1="0" y1="2" x2="0" y2="31.5" stroke="${bottomColor}" stroke-opacity="0.52" stroke-width="2.1" stroke-linecap="round" />
          <circle cx="0" cy="0" r="1.2" fill="#bae6fd" fill-opacity="0.48" />
        </g>
      </g>`,
    );
  }

  const backPath = backSegments.join(' ');
  const frontPath = frontSegments.join(' ');

  return `
    <g transform="translate(0, 588) rotate(-2.2 600 0)" class="landing-dna-assembly">
      <g class="landing-dna-back">
        <path d="${backPath}" fill="none" stroke="#0284c7" stroke-opacity="0.44" stroke-width="2.9" stroke-linecap="round" />
      </g>
      <g class="landing-dna-rungs">
        ${rungs.join('')}
      </g>
      <g class="landing-dna-front">
        <path d="${frontPath}" fill="none" stroke="#081224" stroke-opacity="0.72" stroke-width="7.2" stroke-linecap="round" />
        <path d="${frontPath}" fill="none" stroke="url(#landing-dna-front-grad)" stroke-width="3.9" stroke-linecap="round" />
      </g>
    </g>
  `;
}

/**
 * Gera campo determinístico de partículas citoplasmáticas em 3 profundidades (GPU-only).
 */
function buildLandingParticlesSvg(): string {
  const farOrbs: Array<{ cx: number; cy: number; r: number; fill: string; dur: number; delay: number }> = [
    { cx: 115, cy: 170, r: 34, fill: 'url(#landing-bokeh-cyan)', dur: 22, delay: -4 },
    { cx: 310, cy: 460, r: 28, fill: 'url(#landing-bokeh-emerald)', dur: 25, delay: -11 },
    { cx: 540, cy: 145, r: 24, fill: 'url(#landing-bokeh-indigo)', dur: 20, delay: -7 },
    { cx: 785, cy: 485, r: 32, fill: 'url(#landing-bokeh-cyan)', dur: 24, delay: -15 },
    { cx: 1055, cy: 185, r: 38, fill: 'url(#landing-bokeh-emerald)', dur: 26, delay: -9 },
    { cx: 1125, cy: 470, r: 26, fill: 'url(#landing-bokeh-indigo)', dur: 19, delay: -3 },
    { cx: 205, cy: 315, r: 20, fill: 'url(#landing-bokeh-indigo)', dur: 23, delay: -14 },
    { cx: 935, cy: 310, r: 22, fill: 'url(#landing-bokeh-cyan)', dur: 21, delay: -6 },
  ];

  const midMotes: Array<{
    cx: number;
    cy: number;
    r: number;
    color: string;
    op: number;
    kind: 'dot' | 'ring' | 'hex';
    cls: 'landing-particle-drift-a' | 'landing-particle-drift-b';
    dur: number;
    delay: number;
  }> = [
    { cx: 74, cy: 142, r: 2.6, color: '#38bdf8', op: 0.48, kind: 'dot', cls: 'landing-particle-drift-a', dur: 13, delay: -2 },
    { cx: 162, cy: 505, r: 4.4, color: '#34d399', op: 0.34, kind: 'ring', cls: 'landing-particle-drift-b', dur: 16, delay: -8 },
    { cx: 248, cy: 198, r: 3.6, color: '#fbbf24', op: 0.36, kind: 'hex', cls: 'landing-particle-drift-a', dur: 14, delay: -5 },
    { cx: 288, cy: 368, r: 2.3, color: '#7dd3fc', op: 0.44, kind: 'dot', cls: 'landing-particle-drift-b', dur: 12, delay: -10 },
    { cx: 368, cy: 120, r: 2.8, color: '#a78bfa', op: 0.38, kind: 'dot', cls: 'landing-particle-drift-a', dur: 15, delay: -4 },
    { cx: 412, cy: 522, r: 4.2, color: '#38bdf8', op: 0.3, kind: 'ring', cls: 'landing-particle-drift-b', dur: 17, delay: -12 },
    { cx: 486, cy: 252, r: 2.1, color: '#34d399', op: 0.38, kind: 'dot', cls: 'landing-particle-drift-a', dur: 13, delay: -7 },
    { cx: 562, cy: 495, r: 3.4, color: '#fbbf24', op: 0.32, kind: 'hex', cls: 'landing-particle-drift-b', dur: 15, delay: -3 },
    { cx: 644, cy: 128, r: 2.4, color: '#7dd3fc', op: 0.42, kind: 'dot', cls: 'landing-particle-drift-a', dur: 14, delay: -9 },
    { cx: 708, cy: 515, r: 2.5, color: '#a78bfa', op: 0.38, kind: 'dot', cls: 'landing-particle-drift-b', dur: 12, delay: -6 },
    { cx: 762, cy: 178, r: 4.5, color: '#34d399', op: 0.32, kind: 'ring', cls: 'landing-particle-drift-a', dur: 16, delay: -11 },
    { cx: 834, cy: 382, r: 2.3, color: '#38bdf8', op: 0.44, kind: 'dot', cls: 'landing-particle-drift-b', dur: 11, delay: -4 },
    { cx: 892, cy: 138, r: 3.5, color: '#fbbf24', op: 0.36, kind: 'hex', cls: 'landing-particle-drift-a', dur: 15, delay: -13 },
    { cx: 954, cy: 482, r: 2.6, color: '#7dd3fc', op: 0.42, kind: 'dot', cls: 'landing-particle-drift-b', dur: 13, delay: -2 },
    { cx: 1018, cy: 294, r: 4.2, color: '#a78bfa', op: 0.32, kind: 'ring', cls: 'landing-particle-drift-a', dur: 17, delay: -8 },
    { cx: 1086, cy: 146, r: 2.5, color: '#34d399', op: 0.46, kind: 'dot', cls: 'landing-particle-drift-b', dur: 12, delay: -5 },
    { cx: 1138, cy: 386, r: 3.4, color: '#38bdf8', op: 0.36, kind: 'hex', cls: 'landing-particle-drift-a', dur: 14, delay: -10 },
    { cx: 124, cy: 416, r: 2.2, color: '#fbbf24', op: 0.42, kind: 'dot', cls: 'landing-particle-drift-b', dur: 11, delay: -7 },
  ];

  const nearSparkles: Array<{ cx: number; cy: number; r: number; color: string; dur: number; delay: number }> = [
    { cx: 98, cy: 262, r: 2.2, color: '#7dd3fc', dur: 9.5, delay: -1.5 },
    { cx: 226, cy: 472, r: 1.8, color: '#6ee7b7', dur: 11, delay: -6.2 },
    { cx: 344, cy: 288, r: 2.4, color: '#fde68a', dur: 10, delay: -3.8 },
    { cx: 458, cy: 158, r: 1.7, color: '#7dd3fc', dur: 12.5, delay: -8.1 },
    { cx: 742, cy: 116, r: 2.1, color: '#6ee7b7', dur: 10.5, delay: -4.4 },
    { cx: 868, cy: 446, r: 2.5, color: '#7dd3fc', dur: 9.8, delay: -7.3 },
    { cx: 988, cy: 214, r: 1.9, color: '#c4b5fd', dur: 11.8, delay: -2.9 },
    { cx: 1148, cy: 256, r: 2.3, color: '#fde68a', dur: 10.2, delay: -5.6 },
  ];

  const orbsMarkup = farOrbs
    .map(
      (o) =>
        `<g transform="translate(${o.cx}, ${o.cy})"><circle class="landing-particle-slow" cx="0" cy="0" r="${o.r}" fill="${o.fill}" style="animation-duration: ${o.dur}s; animation-delay: ${o.delay}s" /></g>`,
    )
    .join('');

  const motesMarkup = midMotes
    .map((m) => {
      let shape = `<circle cx="0" cy="0" r="${m.r}" fill="${m.color}" fill-opacity="${m.op}" />`;
      if (m.kind === 'ring') {
        shape = `<circle cx="0" cy="0" r="${m.r}" fill="none" stroke="${m.color}" stroke-opacity="${m.op}" stroke-width="1.4" />`;
      } else if (m.kind === 'hex') {
        const s = m.r;
        const pts = `0,${-s} ${(s * 0.87).toFixed(1)},${(-s * 0.5).toFixed(1)} ${(s * 0.87).toFixed(1)},${(s * 0.5).toFixed(1)} 0,${s} ${(-s * 0.87).toFixed(1)},${(s * 0.5).toFixed(1)} ${(-s * 0.87).toFixed(1)},${(-s * 0.5).toFixed(1)}`;
        shape = `<polygon points="${pts}" fill="${m.color}" fill-opacity="${m.op}" />`;
      }
      return `<g transform="translate(${m.cx}, ${m.cy})"><g class="${m.cls}" style="animation-duration: ${m.dur}s; animation-delay: ${m.delay}s">${shape}</g></g>`;
    })
    .join('');

  const sparklesMarkup = nearSparkles
    .map(
      (s) =>
        `<g transform="translate(${s.cx}, ${s.cy})"><circle class="landing-particle-drift-c" cx="0" cy="0" r="${s.r}" fill="${s.color}" fill-opacity="0.58" style="animation-duration: ${s.dur}s; animation-delay: ${s.delay}s" /></g>`,
    )
    .join('');

  return `<g class="landing-particles-layer">${orbsMarkup}${motesMarkup}${sparklesMarkup}</g>`;
}

function bootstrap(): void {
  const app = document.getElementById('app');
  if (!app) {
    throw new Error('Elemento raiz #app não encontrado.');
  }

  const bus = new EventBus();
  const storage = createLocalStorageAdapter();
  const assessment = new AssessmentEngine(storage);
  const sound = new SoundManager({ bus, storage });

  app.innerHTML = `
    <div class="cell-viewport" data-environment="cytoplasm">
      <section class="landing-screen" id="landing-screen" aria-labelledby="landing-title">
        <svg class="landing-scene-svg" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id="landing-focal-halo" cx="50%" cy="44%" r="44%">
              <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.14" />
              <stop offset="52%" stop-color="#10b981" stop-opacity="0.06" />
              <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="landing-bokeh-cyan">
              <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22" />
              <stop offset="52%" stop-color="#38bdf8" stop-opacity="0.07" />
              <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="landing-bokeh-emerald">
              <stop offset="0%" stop-color="#10b981" stop-opacity="0.2" />
              <stop offset="52%" stop-color="#10b981" stop-opacity="0.06" />
              <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="landing-bokeh-indigo">
              <stop offset="0%" stop-color="#818cf8" stop-opacity="0.2" />
              <stop offset="52%" stop-color="#6366f1" stop-opacity="0.06" />
              <stop offset="100%" stop-color="#6366f1" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="landing-membrane-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#facc15" stop-opacity="0.05" />
              <stop offset="28%" stop-color="#fde047" stop-opacity="0.2" />
              <stop offset="50%" stop-color="#fef08a" stop-opacity="0.26" />
              <stop offset="72%" stop-color="#fde047" stop-opacity="0.2" />
              <stop offset="100%" stop-color="#facc15" stop-opacity="0.05" />
            </linearGradient>
            <linearGradient id="landing-dna-front-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.45" />
              <stop offset="35%" stop-color="#7dd3fc" stop-opacity="0.72" />
              <stop offset="68%" stop-color="#38bdf8" stop-opacity="0.66" />
              <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.45" />
            </linearGradient>
          </defs>

          <!-- Halo central sutil para foco tipográfico -->
          <ellipse cx="600" cy="315" rx="450" ry="250" fill="url(#landing-focal-halo)" />

          <!-- Retícula microscópica discreta -->
          <g fill="none" stroke-linecap="round">
            <circle cx="600" cy="320" r="248" stroke="#38bdf8" stroke-opacity="0.065" stroke-width="1" stroke-dasharray="4 10" />
            <circle cx="600" cy="320" r="345" stroke="#94a3b8" stroke-opacity="0.05" stroke-width="1" stroke-dasharray="2 14" />
          </g>

          <!-- Partículas citoplasmáticas móveis em 3 profundidades -->
          ${buildLandingParticlesSvg()}

          <!-- Bicamada lipídica periférica superior + canais translúcidos -->
          <g class="landing-scene-membrane">
            <path d="M -40 104 Q 600 -20 1240 108" fill="none" stroke="url(#landing-membrane-grad)" stroke-width="15" stroke-linecap="round" />
            <path d="M -40 97 Q 600 -27 1240 101" fill="none" stroke="#fef08a" stroke-opacity="0.2" stroke-width="1.5" />
            <path d="M -40 111 Q 600 -13 1240 115" fill="none" stroke="#fde047" stroke-opacity="0.15" stroke-width="1.3" />
            <g transform="translate(210, 40) rotate(-8)" opacity="0.26">
              <rect x="-18" y="-14" width="13" height="28" rx="6" fill="#0ea5e9" stroke="#7dd3fc" stroke-width="1.1" />
              <rect x="5" y="-14" width="13" height="28" rx="6" fill="#0ea5e9" stroke="#7dd3fc" stroke-width="1.1" />
              <circle cx="0" cy="-22" r="3.2" fill="#fbbf24" fill-opacity="0.7" />
            </g>
            <g transform="translate(990, 42) rotate(8)" opacity="0.24">
              <rect x="-17" y="-14" width="12" height="28" rx="6" fill="#10b981" stroke="#6ee7b7" stroke-width="1.1" />
              <rect x="5" y="-14" width="12" height="28" rx="6" fill="#10b981" stroke="#6ee7b7" stroke-width="1.1" />
              <circle cx="0" cy="24" r="3" fill="#38bdf8" fill-opacity="0.7" />
            </g>
          </g>

          <!-- Silhuetas moleculares chave-fechadura sutis nas margens -->
          <g transform="translate(128, 240)" opacity="0.28">
            <g class="landing-float-a">
              <path d="M -28 -18 C -28 -36, 18 -38, 28 -16 C 34 -3, 24 14, 12 16 L 10 3 L -6 3 L -8 16 C -22 14, -28 2, -28 -18 Z" fill="#10b981" fill-opacity="0.32" stroke="#34d399" stroke-opacity="0.52" stroke-width="1.8" />
              <circle cx="2" cy="-14" r="4.5" fill="#fbbf24" fill-opacity="0.65" />
            </g>
          </g>
          <g transform="translate(185, 415)" opacity="0.22">
            <g class="landing-float-b">
              <path d="M -34 6 C -38 -18, -14 -34, 10 -28 C 32 -22, 42 2, 32 22 C 22 38, -8 38, -24 26 C -30 21, -32 14, -34 6 Z" fill="#6366f1" fill-opacity="0.28" stroke="#818cf8" stroke-opacity="0.45" stroke-width="1.6" />
              <circle cx="10" cy="-6" r="7" fill="#38bdf8" fill-opacity="0.26" />
            </g>
          </g>
          <g transform="translate(1068, 248)" opacity="0.28">
            <g class="landing-float-b">
              <path d="M -26 -20 C -14 -34, 16 -34, 26 -18 C 34 -4, 28 16, 14 22 L 8 6 L -8 6 L -14 22 C -28 16, -34 -4, -26 -20 Z" fill="#f43f5e" fill-opacity="0.28" stroke="#fb7185" stroke-opacity="0.48" stroke-width="1.8" />
              <circle cx="0" cy="-12" r="4" fill="#0f172a" fill-opacity="0.55" stroke="#fb7185" stroke-opacity="0.4" stroke-width="1.2" />
            </g>
          </g>
          <g transform="translate(1018, 405)" opacity="0.24">
            <g class="landing-float-c">
              <path d="M -32 6 Q -16 -14 0 4 T 32 2" fill="none" stroke="#a78bfa" stroke-opacity="0.62" stroke-width="3.2" stroke-linecap="round" />
              <circle cx="32" cy="2" r="3.2" fill="#c4b5fd" fill-opacity="0.68" />
            </g>
          </g>

          <!-- Dupla hélice contínua com rotação 3D dos pares de bases -->
          ${buildLandingDnaSvg()}
        </svg>

        <button type="button" class="landing-fullscreen-pill" id="landing-fullscreen-pill" aria-label="Sair da tela cheia (Esc ou F)" title="Sair da tela cheia (Esc ou F)" hidden>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="4 14 10 14 10 20" />
            <polyline points="20 10 14 10 14 4" />
            <line x1="14" y1="10" x2="21" y2="3" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
          <span>Sair da tela cheia</span>
        </button>

        <div class="landing-hero">
          <h1 class="landing-hero__title" id="landing-title">
            <span class="brand-cell">Cell</span>
          </h1>
          <div class="landing-hero__actions">
            <button type="button" class="btn-primary btn-start-game" id="start-mission-btn">
              <svg class="btn-start-game__icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                <path d="M7.5 5.25a1 1 0 0 1 1.52-.85l10.25 6.75a1 1 0 0 1 0 1.7L9.02 19.6a1 1 0 0 1-1.52-.85V5.25Z" />
              </svg>
              <svg class="btn-start-game__spinner" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-3.2-6.88" />
              </svg>
              <span class="btn-start-game__label">Iniciar Missão</span>
            </button>

            <div class="landing-holding-status" id="landing-holding-status" role="status" aria-live="polite" hidden>
              <div class="landing-holding-bar" aria-hidden="true">
                <span class="landing-holding-bar__fill"></span>
              </div>
              <span class="landing-holding-status__text" id="landing-holding-text">Preparando ambiente celular...</span>
            </div>

            <div class="landing-saved-controls" id="landing-saved-controls" hidden>
              <button type="button" class="btn-ghost btn-reset-progress" id="reset-progress-btn" hidden>Reiniciar</button>
            </div>
          </div>
        </div>
      </section>

      <div class="exit-menu-backdrop" id="exit-menu-backdrop" data-open="false" hidden>
        <section
          class="exit-menu-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-menu-title"
        >
          <button
            type="button"
            class="exit-menu-modal__close"
            id="exit-menu-close-btn"
            aria-label="Continuar jogando"
            title="Continuar jogando (Esc)"
          >&times;</button>
          <span class="exit-menu-modal__eyebrow">Cell</span>
          <h2 class="exit-menu-modal__title" id="exit-menu-title">Opções de saída</h2>
          <div class="exit-menu-modal__actions">
            <button type="button" class="exit-menu-option" id="exit-menu-fullscreen-btn">
              <svg class="exit-menu-option__icon exit-menu-option__icon--exit" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="4 14 10 14 10 20" />
                <polyline points="20 10 14 10 14 4" />
                <line x1="14" y1="10" x2="21" y2="3" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
              <svg class="exit-menu-option__icon exit-menu-option__icon--enter" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
              <span class="exit-menu-option__label" id="exit-menu-fullscreen-label">Sair da tela cheia</span>
            </button>
            <button type="button" class="exit-menu-option exit-menu-option--home" id="exit-menu-home-btn">
              <svg class="exit-menu-option__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span class="exit-menu-option__label">Retornar ao menu inicial</span>
            </button>
            <button type="button" class="btn-ghost exit-menu-resume" id="exit-menu-resume-btn">
              Continuar jogando
            </button>
          </div>
        </section>
      </div>
    </div>
  `;

  const viewportEl = app.querySelector('.cell-viewport') as HTMLElement;
  const landingScreen = document.getElementById('landing-screen') as HTMLElement;
  const startMissionBtn = document.getElementById('start-mission-btn') as HTMLButtonElement;
  const startMissionLabelEl = startMissionBtn.querySelector('.btn-start-game__label') as HTMLElement;
  const landingFullscreenPill = document.getElementById('landing-fullscreen-pill') as HTMLButtonElement;
  const landingHoldingStatus = document.getElementById('landing-holding-status') as HTMLElement;
  const landingHoldingText = document.getElementById('landing-holding-text') as HTMLElement;
  const landingSavedControls = document.getElementById('landing-saved-controls') as HTMLElement;
  const resetProgressBtn = document.getElementById('reset-progress-btn') as HTMLButtonElement;
  const exitMenuBackdrop = document.getElementById('exit-menu-backdrop') as HTMLElement;
  const exitMenuCloseBtn = document.getElementById('exit-menu-close-btn') as HTMLButtonElement;
  const exitMenuFullscreenBtn = document.getElementById('exit-menu-fullscreen-btn') as HTMLButtonElement;
  const exitMenuFullscreenLabel = document.getElementById('exit-menu-fullscreen-label') as HTMLElement;
  const exitMenuHomeBtn = document.getElementById('exit-menu-home-btn') as HTMLButtonElement;
  const exitMenuResumeBtn = document.getElementById('exit-menu-resume-btn') as HTMLButtonElement;

  let runtime: GameRuntimeHandle | null = null;
  let isLaunching = false;

  const syncTabVisibility = (): void => {
    app.dataset.tabHidden = document.hidden ? 'true' : 'false';
    sound.setBackgroundPaused(document.hidden);
  };
  syncTabVisibility();
  document.addEventListener('visibilitychange', syncTabVisibility);

  app.dataset.exitMenuOpen = 'false';
  app.dataset.manualOpen = 'false';
  app.dataset.levelModalOpen = 'false';

  bus.on('manual:opened', () => {
    app.dataset.manualOpen = 'true';
  });
  bus.on('manual:closed', () => {
    app.dataset.manualOpen = 'false';
  });

  const syncLandingProgressState = (): void => {
    const hasSaved = assessment.hasSavedProgress();
    landingSavedControls.hidden = !hasSaved;
    resetProgressBtn.hidden = !hasSaved;
    startMissionLabelEl.textContent = hasSaved ? 'Continuar Missão' : 'Iniciar Missão';
  };

  syncLandingProgressState();

  const closeExitMenu = (): void => {
    if (exitMenuBackdrop.hidden) return;
    exitMenuBackdrop.dataset.open = 'false';
    exitMenuBackdrop.hidden = true;
    app.dataset.exitMenuOpen = 'false';
    sound.setDucking(false);
  };

  const openExitMenu = (): void => {
    if (!exitMenuBackdrop.hidden) return;
    syncFullscreenControls(isFullscreen());
    exitMenuBackdrop.hidden = false;
    exitMenuBackdrop.dataset.open = 'true';
    app.dataset.exitMenuOpen = 'true';
    sound.setDucking(true);
    if (!exitMenuFullscreenBtn.hidden) {
      exitMenuFullscreenBtn.focus();
    } else {
      exitMenuHomeBtn.focus();
    }
  };

  const exitToLanding = (): void => {
    closeExitMenu();
    runtime?.unmountActiveLevel();
    app.dataset.manualOpen = 'false';
    app.dataset.levelModalOpen = 'false';
    sound.stopLevelAmbient();
    void exitFullscreen();
    viewportEl.dataset.environment = 'cytoplasm';
    landingScreen.dataset.hidden = 'false';
    landingScreen.dataset.loading = 'false';
    startMissionBtn.disabled = false;
    resetProgressBtn.disabled = false;
    landingHoldingStatus.hidden = true;
    syncLandingProgressState();
  };

  const launchGame = async (devOptions?: {
    jump: DevJumpMode;
    challengeSec?: number;
  }): Promise<void> => {
    if (isLaunching) return;
    isLaunching = true;

    landingScreen.dataset.loading = 'true';
    startMissionBtn.disabled = true;
    resetProgressBtn.disabled = true;
    landingHoldingStatus.hidden = false;
    landingHoldingText.textContent = 'Preparando ambiente celular...';
    startMissionLabelEl.textContent = 'Entrando na célula...';

    try {
      if (!runtime) {
        const { initGameRuntime } = await import('./core/GameRuntime');
        runtime = initGameRuntime({
          app,
          viewportEl,
          bus,
          assessment,
          sound,
          onExitGame: openExitMenu,
        });
      }

      if (devOptions) {
        runtime.runDevJump(devOptions.jump, devOptions.challengeSec);
      } else {
        runtime.mountDefaultLevel();
      }

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
      });

      landingScreen.dataset.hidden = 'true';
      landingScreen.dataset.loading = 'false';
      startMissionBtn.disabled = false;
      resetProgressBtn.disabled = false;
      landingHoldingStatus.hidden = true;
      syncLandingProgressState();
    } catch (err) {
      console.error('Falha ao carregar o ambiente celular:', err);
      landingScreen.dataset.loading = 'false';
      startMissionBtn.disabled = false;
      resetProgressBtn.disabled = false;
      syncLandingProgressState();
      landingHoldingStatus.hidden = false;
      landingHoldingText.textContent = 'Não foi possível iniciar. Tente novamente.';
    } finally {
      isLaunching = false;
    }
  };

  const syncFullscreenControls = (active: boolean): void => {
    landingFullscreenPill.hidden = !active;
    exitMenuFullscreenBtn.hidden = !isFullscreenSupported();
    exitMenuFullscreenBtn.dataset.fullscreen = active ? 'true' : 'false';
    exitMenuFullscreenLabel.textContent = active
      ? 'Sair da tela cheia'
      : 'Entrar em tela cheia';
  };
  syncFullscreenControls(isFullscreen());
  onFullscreenChange(syncFullscreenControls);

  landingFullscreenPill.addEventListener('click', () => {
    void exitFullscreen();
  });

  exitMenuBackdrop.addEventListener('click', (e) => {
    if (e.target === exitMenuBackdrop) {
      closeExitMenu();
    }
  });
  exitMenuCloseBtn.addEventListener('click', () => closeExitMenu());
  exitMenuResumeBtn.addEventListener('click', () => closeExitMenu());
  exitMenuFullscreenBtn.addEventListener('click', () => {
    void toggleFullscreen();
    closeExitMenu();
  });
  exitMenuHomeBtn.addEventListener('click', () => {
    exitToLanding();
  });

  startMissionBtn.addEventListener('click', () => {
    void enterFullscreen();
    sound.setLevel('level1-lac');
    void sound.unlock();
    void launchGame();
  });

  resetProgressBtn.addEventListener('click', () => {
    void enterFullscreen();
    runtime?.unmountActiveLevel();
    assessment.resetProgress();
    syncLandingProgressState();
    sound.setLevel('level1-lac');
    void sound.unlock();
    void launchGame();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !exitMenuBackdrop.hidden) {
      closeExitMenu();
      return;
    }
    if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (isFullscreenSupported()) {
      e.preventDefault();
      void toggleFullscreen();
    }
  });

  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    const jump = params.get('jump');
    const secParam = Number(params.get('challengeSec') ?? '');
    const challengeSec = Number.isFinite(secParam) && secParam > 0 ? secParam : undefined;
    if (
      jump === 'boss' ||
      jump === 'boss-lab' ||
      jump === 'challenge' ||
      jump === 'stageclear' ||
      jump === 'victory' ||
      jump === 'gameover'
    ) {
      void launchGame({ jump, challengeSec });
    }

    window.addEventListener('keydown', (e) => {
      if (e.shiftKey && e.key.toLowerCase() === 'b') {
        runtime?.triggerDevBoss();
      }
    });
  }
}

bootstrap();
