import type {
  LevelDiagnostic,
  LevelScoreBreakdown,
  LevelShareRecord,
  LevelTelemetry,
  LevelVictoryReport,
  LiveScoreState,
  MedalTier,
  MoleculeId,
  PersistedAssessmentState,
  RecordedErrorEntry,
  StorageAdapter,
  StudentInfo,
} from './types';
import {
  buildLevelSharePayload,
  buildShareFilename,
  buildShareSummaryText,
} from './IntegrityHash';

export const ASSESSMENT_STORAGE_KEY = 'locus-zero:progress:v1';
export const EXPLORATION_SHIELD_MAX = 2;
export const LEVEL_LIVES_MAX = 3;
export const DEFAULT_LEVEL_ORDER: readonly string[] = [
  'level1-lac',
  'level2-chromatin',
  'level3-combinatorial',
  'level4-posttrans',
];

export interface ActionRecordResult {
  telemetry: LevelTelemetry;
  consecutiveErrors: number;
  shouldHighlightManual: boolean;
  hintMoleculeId?: MoleculeId;
  shieldAbsorbed: boolean;
  lifeLost: boolean;
  livesRemaining: number;
  shieldRemaining: number;
  gameOver: boolean;
}

class MemoryStorageAdapter implements StorageAdapter {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

function createInitialState(levelOrder: readonly string[], now: number): PersistedAssessmentState {
  const firstLevel = levelOrder[0] ?? 'level1-lac';
  return {
    version: 1,
    currentLevelId: null,
    unlockedLevelIds: [firstLevel],
    levels: {},
    bestResults: {},
    openedManualEntries: {},
    discoveredMolecules: {},
    updatedAt: now,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeErrorEntries(raw: unknown, fallbackNow: number): RecordedErrorEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry) => ({
      source: entry.source === 'final-test' ? 'final-test' : 'stage',
      eventCode: typeof entry.eventCode === 'string' ? entry.eventCode : 'INVALID_ACTION',
      title: typeof entry.title === 'string' ? entry.title : 'Ação experimental incorreta',
      detail: typeof entry.detail === 'string' ? entry.detail : '',
      shieldAbsorbed: Boolean(entry.shieldAbsorbed),
      pointsLost:
        typeof entry.pointsLost === 'number' && Number.isFinite(entry.pointsLost)
          ? Math.max(0, Math.floor(entry.pointsLost))
          : 0,
      lifeLost: Boolean(entry.lifeLost),
      timestamp:
        typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp)
          ? entry.timestamp
          : fallbackNow,
    }));
}

function sanitizeVictoryReport(
  levelId: string,
  raw: unknown,
  fallbackNow: number,
): LevelVictoryReport | null {
  if (!isRecord(raw) || !isRecord(raw.breakdown)) return null;
  const b = raw.breakdown;
  if (
    typeof b.total !== 'number' ||
    typeof b.crisisResolution !== 'number' ||
    typeof b.experimentalPrecision !== 'number' ||
    typeof b.manualAutonomy !== 'number' ||
    typeof b.mutationChallenge !== 'number'
  ) {
    return null;
  }

  const medal: MedalTier =
    raw.medal === 'gold' || raw.medal === 'silver' || raw.medal === 'bronze'
      ? raw.medal
      : b.total >= 90
        ? 'gold'
        : b.total >= 75
          ? 'silver'
          : 'bronze';
  const medalLabel =
    typeof raw.medalLabel === 'string'
      ? raw.medalLabel
      : medal === 'gold'
        ? 'Medalha de Ouro'
        : medal === 'silver'
          ? 'Medalha de Prata'
          : 'Medalha de Bronze';

  return {
    levelId: typeof raw.levelId === 'string' ? raw.levelId : levelId,
    breakdown: {
      levelId: typeof b.levelId === 'string' ? b.levelId : levelId,
      crisisResolution: Math.max(0, Math.floor(b.crisisResolution)),
      experimentalPrecision: Math.max(0, Math.floor(b.experimentalPrecision)),
      manualAutonomy: Math.max(0, Math.floor(b.manualAutonomy)),
      mutationChallenge: Math.max(0, Math.floor(b.mutationChallenge)),
      total: Math.max(0, Math.floor(b.total)),
      completed: Boolean(b.completed ?? true),
    },
    medal,
    medalLabel,
    diagnosticPhrase: typeof raw.diagnosticPhrase === 'string' ? raw.diagnosticPhrase : '',
    attempts: typeof raw.attempts === 'number' && raw.attempts >= 1 ? Math.floor(raw.attempts) : 1,
    elapsedMs: typeof raw.elapsedMs === 'number' && raw.elapsedMs >= 0 ? Math.floor(raw.elapsedMs) : 0,
    validActions:
      typeof raw.validActions === 'number' && raw.validActions >= 0 ? Math.floor(raw.validActions) : 0,
    invalidActions:
      typeof raw.invalidActions === 'number' && raw.invalidActions >= 0 ? Math.floor(raw.invalidActions) : 0,
    manualOpens:
      typeof raw.manualOpens === 'number' && raw.manualOpens >= 0 ? Math.floor(raw.manualOpens) : 0,
    mutationAttempts:
      typeof raw.mutationAttempts === 'number' && raw.mutationAttempts >= 0
        ? Math.floor(raw.mutationAttempts)
        : 0,
    livesRemaining:
      typeof raw.livesRemaining === 'number' && raw.livesRemaining >= 0
        ? Math.floor(raw.livesRemaining)
        : LEVEL_LIVES_MAX,
    shieldRemaining:
      typeof raw.shieldRemaining === 'number' && raw.shieldRemaining >= 0
        ? Math.floor(raw.shieldRemaining)
        : EXPLORATION_SHIELD_MAX,
    errors: sanitizeErrorEntries(raw.errors, fallbackNow),
  };
}

function isBetterVictoryReport(
  candidate: LevelVictoryReport,
  existing: LevelVictoryReport,
): boolean {
  if (candidate.breakdown.total !== existing.breakdown.total) {
    return candidate.breakdown.total > existing.breakdown.total;
  }
  if (candidate.invalidActions !== existing.invalidActions) {
    return candidate.invalidActions < existing.invalidActions;
  }
  return candidate.elapsedMs < existing.elapsedMs;
}

function sanitizeTelemetry(levelId: string, raw: unknown, fallbackNow: number): LevelTelemetry | null {
  if (!isRecord(raw)) return null;

  const startTime = typeof raw.startTime === 'number' && Number.isFinite(raw.startTime)
    ? raw.startTime
    : fallbackNow;
  const endTime = typeof raw.endTime === 'number' && Number.isFinite(raw.endTime)
    ? raw.endTime
    : undefined;

  const errorLog = sanitizeErrorEntries(raw.errorLog, fallbackNow);

  return {
    levelId: typeof raw.levelId === 'string' ? raw.levelId : levelId,
    startTime,
    endTime,
    validActions: typeof raw.validActions === 'number' && raw.validActions >= 0 ? Math.floor(raw.validActions) : 0,
    invalidActions: typeof raw.invalidActions === 'number' && raw.invalidActions >= 0 ? Math.floor(raw.invalidActions) : 0,
    manualOpens: typeof raw.manualOpens === 'number' && raw.manualOpens >= 0 ? Math.floor(raw.manualOpens) : 0,
    mutationAttempts: typeof raw.mutationAttempts === 'number' && raw.mutationAttempts >= 0 ? Math.floor(raw.mutationAttempts) : 0,
    attempts: typeof raw.attempts === 'number' && raw.attempts >= 1 ? Math.floor(raw.attempts) : 1,
    errorLog,
    completed: Boolean(raw.completed),
  };
}

/**
 * Engine pura de telemetria silenciosa, rubrica (0-100) e persistência.
 * Nunca referencia DOM, window, document ou CSS.
 */
export class AssessmentEngine {
  private readonly storage: StorageAdapter;
  private readonly levelOrder: readonly string[];
  private readonly nowProvider: () => number;
  private state: PersistedAssessmentState;
  private readonly consecutiveErrorsByLevel = new Map<string, number>();

  constructor(
    storage: StorageAdapter = new MemoryStorageAdapter(),
    levelOrder: readonly string[] = DEFAULT_LEVEL_ORDER,
    nowProvider: () => number = () => Date.now(),
  ) {
    this.storage = storage;
    this.levelOrder = levelOrder.length > 0 ? [...levelOrder] : [...DEFAULT_LEVEL_ORDER];
    this.nowProvider = nowProvider;
    this.state = this.hydrate();
  }

  getState(): PersistedAssessmentState {
    return structuredClone(this.state);
  }

  hasSavedProgress(): boolean {
    return (
      this.state.currentLevelId !== null ||
      Object.keys(this.state.levels).length > 0 ||
      this.state.unlockedLevelIds.length > 1
    );
  }

  getUnlockedLevelIds(): string[] {
    return [...this.state.unlockedLevelIds];
  }

  getDiscoveredMolecules(levelId: string): MoleculeId[] {
    return [...(this.state.discoveredMolecules[levelId] ?? [])];
  }

  getLevelTelemetry(levelId: string): LevelTelemetry | null {
    const telemetry = this.state.levels[levelId];
    return telemetry ? { ...telemetry } : null;
  }

  startLevel(levelId: string): LevelTelemetry {
    const now = this.nowProvider();
    this.state.currentLevelId = levelId;

    if (!this.state.unlockedLevelIds.includes(levelId)) {
      this.state.unlockedLevelIds.push(levelId);
    }

    if (!this.state.levels[levelId]) {
      this.state.levels[levelId] = {
        levelId,
        startTime: now,
        validActions: 0,
        invalidActions: 0,
        manualOpens: 0,
        mutationAttempts: 0,
        attempts: 1,
        errorLog: [],
        completed: false,
      };
    } else {
      const existing = this.state.levels[levelId];
      if (!existing.attempts || existing.attempts < 1) {
        existing.attempts = 1;
      }
      if (!existing.errorLog) {
        existing.errorLog = [];
      }
      if (
        !existing.completed &&
        existing.invalidActions >= EXPLORATION_SHIELD_MAX + LEVEL_LIVES_MAX
      ) {
        existing.attempts += 1;
        existing.startTime = now;
        existing.endTime = undefined;
        existing.validActions = 0;
        existing.invalidActions = 0;
        existing.manualOpens = 0;
        existing.mutationAttempts = 0;
        existing.errorLog = [];
        this.state.openedManualEntries[levelId] = {};
      }
    }

    if (!this.state.openedManualEntries[levelId]) {
      this.state.openedManualEntries[levelId] = {};
    }

    if (!this.state.discoveredMolecules[levelId]) {
      this.state.discoveredMolecules[levelId] = [];
    }

    this.persist();
    return { ...this.state.levels[levelId] };
  }

  startNewAttempt(levelId: string): LevelTelemetry {
    const now = this.nowProvider();
    const existing = this.ensureLevelTelemetry(levelId);
    const nextAttempts = (existing.attempts ?? 1) + 1;

    this.state.levels[levelId] = {
      levelId,
      startTime: now,
      endTime: undefined,
      validActions: 0,
      invalidActions: 0,
      manualOpens: 0,
      mutationAttempts: 0,
      attempts: nextAttempts,
      errorLog: [],
      completed: false,
    };
    this.state.openedManualEntries[levelId] = {};
    this.consecutiveErrorsByLevel.set(levelId, 0);
    this.persist();
    return { ...this.state.levels[levelId] };
  }

  recordMoleculeDiscovered(levelId: string, moleculeId: MoleculeId): void {
    const list = this.state.discoveredMolecules[levelId] ?? [];
    if (!list.includes(moleculeId)) {
      this.state.discoveredMolecules[levelId] = [...list, moleculeId];
      this.persist();
    }
  }

  recordAction(
    levelId: string,
    valid: boolean,
    hintMoleculeId?: MoleculeId,
    errorInfo?: { eventCode: string; title: string; detail: string },
  ): ActionRecordResult {
    const telemetry = this.ensureLevelTelemetry(levelId);

    if (valid) {
      telemetry.validActions += 1;
      this.consecutiveErrorsByLevel.set(levelId, 0);
      this.persist();
      const shieldRemaining = Math.max(0, EXPLORATION_SHIELD_MAX - telemetry.invalidActions);
      const penalized = Math.max(0, telemetry.invalidActions - EXPLORATION_SHIELD_MAX);
      const livesRemaining = Math.max(0, LEVEL_LIVES_MAX - penalized);
      return {
        telemetry: { ...telemetry },
        consecutiveErrors: 0,
        shouldHighlightManual: false,
        shieldAbsorbed: false,
        lifeLost: false,
        livesRemaining,
        shieldRemaining,
        gameOver: !telemetry.completed && livesRemaining === 0,
      };
    }

    telemetry.invalidActions += 1;
    const errors = telemetry.invalidActions;
    const shieldAbsorbed = errors <= EXPLORATION_SHIELD_MAX;
    const lifeLost =
      errors > EXPLORATION_SHIELD_MAX && errors <= EXPLORATION_SHIELD_MAX + LEVEL_LIVES_MAX;
    const shieldRemaining = Math.max(0, EXPLORATION_SHIELD_MAX - errors);
    const penalized = Math.max(0, errors - EXPLORATION_SHIELD_MAX);
    const livesRemaining = Math.max(0, LEVEL_LIVES_MAX - penalized);
    const gameOver = !telemetry.completed && livesRemaining === 0;

    const entry: RecordedErrorEntry = {
      source: 'stage',
      eventCode: errorInfo?.eventCode ?? 'INVALID_ACTION',
      title: errorInfo?.title ?? 'Ação experimental incorreta',
      detail: errorInfo?.detail ?? 'Observe o encaixe molecular e o estado atual do operon.',
      shieldAbsorbed,
      pointsLost: shieldAbsorbed ? 0 : 2,
      lifeLost,
      timestamp: this.nowProvider(),
    };
    telemetry.errorLog = [...(telemetry.errorLog ?? []), entry];

    const nextErrors = (this.consecutiveErrorsByLevel.get(levelId) ?? 0) + 1;
    this.consecutiveErrorsByLevel.set(levelId, nextErrors);
    this.persist();

    return {
      telemetry: { ...telemetry },
      consecutiveErrors: nextErrors,
      shouldHighlightManual: nextErrors >= 2,
      hintMoleculeId,
      shieldAbsorbed,
      lifeLost,
      livesRemaining,
      shieldRemaining,
      gameOver,
    };
  }

  recordManualOpen(levelId: string, moleculeId?: MoleculeId): LevelTelemetry {
    const telemetry = this.ensureLevelTelemetry(levelId);
    telemetry.manualOpens += 1;

    if (moleculeId) {
      const entries = this.state.openedManualEntries[levelId] ?? {};
      entries[moleculeId] = (entries[moleculeId] ?? 0) + 1;
      this.state.openedManualEntries[levelId] = entries;
    }

    this.persist();
    return { ...telemetry };
  }

  recordMutationAttempt(
    levelId: string,
    passed: boolean,
    errorInfo?: { eventCode: string; title: string; detail: string },
  ): {
    telemetry: LevelTelemetry;
    nextLevelId: string | null;
  } {
    const telemetry = this.ensureLevelTelemetry(levelId);
    if (!telemetry.completed) {
      telemetry.mutationAttempts += 1;
      if (!passed && errorInfo) {
        const entry: RecordedErrorEntry = {
          source: 'final-test',
          eventCode: errorInfo.eventCode,
          title: errorInfo.title,
          detail: errorInfo.detail,
          shieldAbsorbed: false,
          pointsLost: 0,
          lifeLost: false,
          timestamp: this.nowProvider(),
        };
        telemetry.errorLog = [...(telemetry.errorLog ?? []), entry];
      }
    }

    let nextLevelId: string | null = null;
    if (passed) {
      telemetry.completed = true;
      if (telemetry.endTime === undefined) {
        telemetry.endTime = this.nowProvider();
      }
      nextLevelId = this.unlockNextLevel(levelId);

      const currentReport = this.buildLevelVictoryReport(levelId);
      const bestMap = this.state.bestResults ?? {};
      const existingBest = bestMap[levelId];
      if (!existingBest || isBetterVictoryReport(currentReport, existingBest)) {
        bestMap[levelId] = structuredClone(currentReport);
        this.state.bestResults = bestMap;
      }
    }

    this.persist();
    return {
      telemetry: { ...telemetry },
      nextLevelId,
    };
  }

  getStudentName(): string {
    return this.state.student?.fullName?.trim() ?? '';
  }

  setStudentName(fullName: string): void {
    this.setStudentInfo({
      fullName,
      registrationId: this.state.student?.registrationId,
    });
  }

  setStudentInfo(student: StudentInfo): void {
    const cleanReg = student.registrationId?.trim();
    this.state.student = {
      fullName: student.fullName.trim(),
      ...(cleanReg ? { registrationId: cleanReg } : {}),
    };
    this.persist();
  }

  getBestLevelVictoryReport(levelId: string): LevelVictoryReport | null {
    const stored = this.state.bestResults?.[levelId];
    if (stored) {
      return structuredClone(stored);
    }

    const telemetry = this.state.levels[levelId];
    if (!telemetry?.completed) {
      return null;
    }

    const report = this.buildLevelVictoryReport(levelId);
    this.state.bestResults = {
      ...(this.state.bestResults ?? {}),
      [levelId]: structuredClone(report),
    };
    this.persist();
    return report;
  }

  buildLevelShareRecord(
    levelId: string,
    levelTitle: string,
    studentNameOverride?: string,
  ): LevelShareRecord | null {
    const report = this.getBestLevelVictoryReport(levelId);
    const studentName = (studentNameOverride ?? this.getStudentName()).trim();
    if (!report || !studentName) {
      return null;
    }

    const issuedAtIso = new Date(this.nowProvider()).toISOString();
    const payload = buildLevelSharePayload({
      report,
      levelTitle,
      studentName,
      issuedAtIso,
    });

    return {
      report,
      payload,
      shareText: buildShareSummaryText(payload),
      suggestedFilename: buildShareFilename(payload),
    };
  }

  resetProgress(): PersistedAssessmentState {
    this.consecutiveErrorsByLevel.clear();
    this.state = createInitialState(this.levelOrder, this.nowProvider());
    this.storage.removeItem(ASSESSMENT_STORAGE_KEY);
    this.persist();
    return this.getState();
  }

  /**
   * Rubrica oficial (spec 01):
   * - Resolução da Crise Celular: 50 pts
   * - Precisão Experimental: 20 pts, -2 por erro após os 2 primeiros, mín 4 pts
   * - Autonomia / Uso do Manual: 10 pts, 1ª abertura por ficha livre, -2 a partir de 4 repetidas, mín 4 pts
   * - Teste Final: 1ª = 20 pts, 2ª = 12 pts, 3ª+ = 6 pts
   */
  calculateLevelScore(levelId: string): LevelScoreBreakdown {
    const telemetry = this.state.levels[levelId];
    if (!telemetry || !telemetry.completed) {
      return {
        levelId,
        crisisResolution: 0,
        experimentalPrecision: 0,
        manualAutonomy: 0,
        mutationChallenge: 0,
        total: 0,
        completed: false,
      };
    }

    const crisisResolution = 50;
    const { experimentalPrecision, manualAutonomy, bossBonus } = this.computePillars(
      levelId,
      telemetry,
    );

    return {
      levelId,
      crisisResolution,
      experimentalPrecision,
      manualAutonomy,
      mutationChallenge: bossBonus,
      total: crisisResolution + experimentalPrecision + manualAutonomy + bossBonus,
      completed: true,
    };
  }

  getLiveScore(levelId: string, crisisPoints: number): LiveScoreState {
    const clampedCrisis = Math.max(0, Math.min(50, Math.round(crisisPoints)));
    const telemetry = this.state.levels[levelId];
    if (!telemetry) {
      return {
        score: clampedCrisis + 30,
        maxBaseScore: 80,
        shieldRemaining: EXPLORATION_SHIELD_MAX,
        shieldMax: EXPLORATION_SHIELD_MAX,
        livesRemaining: LEVEL_LIVES_MAX,
        livesMax: LEVEL_LIVES_MAX,
        attempts: 1,
        errorsInRun: 0,
        gameOver: false,
        crisisPoints: clampedCrisis,
        experimentalPrecision: 20,
        manualAutonomy: 10,
        bossBonus: 0,
      };
    }

    const errorsInRun = telemetry.invalidActions;
    const shieldRemaining = Math.max(0, EXPLORATION_SHIELD_MAX - errorsInRun);
    const penalizedErrors = Math.max(0, errorsInRun - EXPLORATION_SHIELD_MAX);
    const livesRemaining = Math.max(0, LEVEL_LIVES_MAX - penalizedErrors);
    const { experimentalPrecision, manualAutonomy, bossBonus } = this.computePillars(
      levelId,
      telemetry,
    );
    const effectiveCrisis = telemetry.completed ? 50 : clampedCrisis;
    const attempts = telemetry.attempts ?? 1;

    return {
      score: effectiveCrisis + experimentalPrecision + manualAutonomy + bossBonus,
      maxBaseScore: 80,
      shieldRemaining,
      shieldMax: EXPLORATION_SHIELD_MAX,
      livesRemaining,
      livesMax: LEVEL_LIVES_MAX,
      attempts,
      errorsInRun,
      gameOver: !telemetry.completed && livesRemaining === 0,
      crisisPoints: effectiveCrisis,
      experimentalPrecision,
      manualAutonomy,
      bossBonus,
    };
  }

  buildLevelVictoryReport(levelId: string): LevelVictoryReport {
    const telemetry = this.state.levels[levelId];
    const breakdown = this.calculateLevelScore(levelId);
    const attempts = telemetry?.attempts ?? 1;
    const errors = telemetry?.invalidActions ?? 0;
    const shieldRemaining = Math.max(0, EXPLORATION_SHIELD_MAX - errors);
    const livesRemaining = Math.max(0, LEVEL_LIVES_MAX - Math.max(0, errors - EXPLORATION_SHIELD_MAX));
    const elapsedMs = telemetry
      ? Math.max(0, (telemetry.endTime ?? this.nowProvider()) - telemetry.startTime)
      : 0;

    let medal: MedalTier = 'bronze';
    let medalLabel = 'Medalha de Bronze';
    if (breakdown.total >= 90) {
      medal = 'gold';
      medalLabel = 'Medalha de Ouro';
    } else if (breakdown.total >= 75) {
      medal = 'silver';
      medalLabel = 'Medalha de Prata';
    }

    let diagnosticPhrase =
      'Excelente leitura da lógica dupla do Operon lac — você equilibrou síntese enzimática, economia de ATP e diagnóstico genético.';
    if (breakdown.total >= 95 && attempts === 1) {
      diagnosticPhrase =
        'Domínio exemplar do Operon lac: controle negativo, ativação por CAP-cAMP e diagnóstico da mutação lacI⁻ resolvidos com precisão de bancada.';
    } else if (breakdown.mutationChallenge < 20) {
      diagnosticPhrase =
        'Você estabilizou a célula com firmeza; vale revisar como a adição do plasmídeo com LacI funcional restaura o freio do operon quando o repressor está defeituoso.';
    } else if (breakdown.experimentalPrecision < 18) {
      diagnosticPhrase =
        'Homeostase alcançada! Na próxima rodada, observe a conformação das proteínas e o papel de cada sítio regulatório antes de soltá-las para elevar sua Precisão Experimental.';
    } else if (breakdown.manualAutonomy < 10) {
      diagnosticPhrase =
        'Boa condução do ciclo do operon; consolidar a função de cada regulador reduzirá reconsultas repetidas ao Lab Notes.';
    } else if (attempts > 1) {
      diagnosticPhrase = `Persistência premiada na ${attempts}ª tentativa! Você dominou o equilíbrio dinâmico entre ativação por lactose e repressão por glicose.`;
    }

    return {
      levelId,
      breakdown,
      medal,
      medalLabel,
      diagnosticPhrase,
      attempts,
      elapsedMs,
      validActions: telemetry?.validActions ?? 0,
      invalidActions: errors,
      manualOpens: telemetry?.manualOpens ?? 0,
      mutationAttempts: telemetry?.mutationAttempts ?? 0,
      livesRemaining,
      shieldRemaining,
      errors: [...(telemetry?.errorLog ?? [])],
    };
  }

  private computePillars(
    levelId: string,
    telemetry: LevelTelemetry,
  ): { experimentalPrecision: number; manualAutonomy: number; bossBonus: number } {
    const penalizedErrors = Math.max(0, telemetry.invalidActions - EXPLORATION_SHIELD_MAX);
    const experimentalPrecision = Math.max(4, 20 - penalizedErrors * 2);

    const entryCounts = this.state.openedManualEntries[levelId] ?? {};
    const uniqueConsultedEntries = Object.keys(entryCounts).length;
    const repeatedOpens = Math.max(0, telemetry.manualOpens - uniqueConsultedEntries);
    const manualPenalty = repeatedOpens >= 4 ? (repeatedOpens - 3) * 2 : 0;
    const manualAutonomy = Math.max(4, 10 - manualPenalty);

    let bossBonus = 0;
    if (telemetry.completed) {
      if (telemetry.mutationAttempts <= 1) {
        bossBonus = 20;
      } else if (telemetry.mutationAttempts === 2) {
        bossBonus = 12;
      } else {
        bossBonus = 6;
      }
    }

    return { experimentalPrecision, manualAutonomy, bossBonus };
  }

  calculateFinalGrade(): number {
    if (this.levelOrder.length === 0) return 0;
    const sum = this.levelOrder.reduce((acc, id) => acc + this.calculateLevelScore(id).total, 0);
    const averageOutOfTen = sum / (this.levelOrder.length * 10);
    return Math.round(averageOutOfTen * 10) / 10;
  }

  getTotalTimeMs(): number {
    return this.levelOrder.reduce((total, id) => {
      const t = this.state.levels[id];
      if (!t) return total;
      const end = t.endTime ?? this.nowProvider();
      return total + Math.max(0, end - t.startTime);
    }, 0);
  }

  getDiagnostics(levelTitles: Record<string, string>): LevelDiagnostic[] {
    return this.levelOrder.map((levelId) => {
      const title = levelTitles[levelId] ?? levelId;
      const breakdown = this.calculateLevelScore(levelId);
      if (!breakdown.completed) {
        return {
          levelId,
          title,
          score: 0,
          status: 'pending',
          summary: `Pendente: ${title}`,
        };
      }

      if (breakdown.total >= 85) {
        return {
          levelId,
          title,
          score: breakdown.total,
          status: 'strong',
          summary: `Ponto forte: ${title}`,
        };
      }

      if (breakdown.total >= 70) {
        return {
          levelId,
          title,
          score: breakdown.total,
          status: 'moderate',
          summary: `Bom domínio: ${title}`,
        };
      }

      return {
        levelId,
        title,
        score: breakdown.total,
        status: 'review',
        summary: `Revisar: ${title}`,
      };
    });
  }

  buildIntegrityPayload(registrationId: string, salt = 'LOCUS-ZERO-2026'): string {
    const scores = this.levelOrder.map((id) => `${id}:${this.calculateLevelScore(id).total}`).join('|');
    return `${registrationId.trim()}::${scores}::${this.calculateFinalGrade().toFixed(1)}::${salt}`;
  }

  private ensureLevelTelemetry(levelId: string): LevelTelemetry {
    return this.state.levels[levelId] ?? this.startLevel(levelId);
  }

  private unlockNextLevel(currentLevelId: string): string | null {
    const idx = this.levelOrder.indexOf(currentLevelId);
    if (idx === -1 || idx + 1 >= this.levelOrder.length) {
      return null;
    }
    const nextLevelId = this.levelOrder[idx + 1];
    if (!this.state.unlockedLevelIds.includes(nextLevelId)) {
      this.state.unlockedLevelIds.push(nextLevelId);
    }
    return nextLevelId;
  }

  private hydrate(): PersistedAssessmentState {
    const now = this.nowProvider();
    const fallback = createInitialState(this.levelOrder, now);

    try {
      const raw = this.storage.getItem(ASSESSMENT_STORAGE_KEY);
      if (!raw) return fallback;

      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed) || parsed.version !== 1) {
        return fallback;
      }

      const levels: Record<string, LevelTelemetry> = {};
      if (isRecord(parsed.levels)) {
        for (const [id, entry] of Object.entries(parsed.levels)) {
          const clean = sanitizeTelemetry(id, entry, now);
          if (clean) {
            levels[id] = clean;
          }
        }
      }

      const bestResults: Record<string, LevelVictoryReport> = {};
      if (isRecord(parsed.bestResults)) {
        for (const [id, entry] of Object.entries(parsed.bestResults)) {
          const cleanReport = sanitizeVictoryReport(id, entry, now);
          if (cleanReport) {
            bestResults[id] = cleanReport;
          }
        }
      }

      const unlocked = Array.isArray(parsed.unlockedLevelIds)
        ? parsed.unlockedLevelIds.filter((id): id is string => typeof id === 'string')
        : [...fallback.unlockedLevelIds];
      if (unlocked.length === 0) {
        unlocked.push(fallback.unlockedLevelIds[0]);
      }

      const openedManualEntries: Record<string, Record<string, number>> = {};
      if (isRecord(parsed.openedManualEntries)) {
        for (const [lvl, entries] of Object.entries(parsed.openedManualEntries)) {
          if (!isRecord(entries)) continue;
          const cleanEntries: Record<string, number> = {};
          for (const [molId, count] of Object.entries(entries)) {
            if (typeof count === 'number' && Number.isFinite(count) && count >= 0) {
              cleanEntries[molId] = Math.floor(count);
            }
          }
          openedManualEntries[lvl] = cleanEntries;
        }
      }

      const discoveredMolecules: Record<string, MoleculeId[]> = {};
      if (isRecord(parsed.discoveredMolecules)) {
        for (const [lvl, list] of Object.entries(parsed.discoveredMolecules)) {
          if (Array.isArray(list)) {
            discoveredMolecules[lvl] = list.filter((id): id is string => typeof id === 'string');
          }
        }
      }

      let student: StudentInfo | undefined;
      if (isRecord(parsed.student) && typeof parsed.student.fullName === 'string') {
        const cleanReg =
          typeof parsed.student.registrationId === 'string'
            ? parsed.student.registrationId.trim()
            : '';
        student = {
          fullName: parsed.student.fullName,
          ...(cleanReg ? { registrationId: cleanReg } : {}),
        };
      }

      return {
        version: 1,
        currentLevelId: typeof parsed.currentLevelId === 'string' ? parsed.currentLevelId : null,
        unlockedLevelIds: unlocked,
        levels,
        bestResults,
        openedManualEntries,
        discoveredMolecules,
        student,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : now,
      };
    } catch {
      return fallback;
    }
  }

  private persist(): void {
    this.state.updatedAt = this.nowProvider();
    try {
      this.storage.setItem(ASSESSMENT_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Silencioso em caso de cota cheia ou storage bloqueado
    }
  }
}
