export type MoleculeId = string;
export type ZoneId = string;

export type MoleculeRole =
  | 'activator'
  | 'repressor'
  | 'enzyme'
  | 'small-molecule'
  | 'epigenetic';

export type CellEnvironment = 'cytoplasm' | 'nucleus';

export type NudgeLayer = 0 | 1 | 2;

export interface BiologicalNudge {
  stepId: string;
  sourceId?: string;
  targetId?: string;
  objectiveText: string;
  biologicalReason: string;
  clueId?: string;
}

export interface SvgPoint {
  x: number;
  y: number;
}

export interface MoleculeSpec {
  id: MoleculeId;
  label: string;          // Curto: "LacI", "cAMP", "RNAP"
  fullName: string;       // Para o Manual: "Proteína Repressora LacI"
  role: MoleculeRole;
  summary: string;        // 2 linhas para o card de Scan
  manualEntry: string;    // Explicação técnica curta para o Manual
  discovered: boolean;
  available?: boolean;    // Disponibilidade atual no Pool Molecular (padrão: true)
}

export interface ActionFeedback {
  valid: boolean;
  eventCode: string;      // Ex: 'BUMP_REPRESSOR', 'COMPLEX_FORMED'
  message: string;        // Feedback curto na tela
  hintMoleculeId?: MoleculeId; // Destaca ficha no Manual se houver erro repetido
}

export interface RecordedErrorEntry {
  source: 'stage' | 'final-test';
  eventCode: string;
  title: string;
  detail: string;
  shieldAbsorbed: boolean;
  pointsLost: number;
  lifeLost: boolean;
  timestamp: number;
}

export interface LevelTelemetry {
  levelId: string;
  startTime: number;
  endTime?: number;
  validActions: number;
  invalidActions: number;     // Tentativas de força bruta ou erro conceitual
  manualOpens: number;        // Consultas ao Manual de Bancada
  mutationAttempts: number;   // Tentativas no Teste Final (1 = acertou de primeira)
  attempts?: number;          // Tentativa atual da fase (padrão 1)
  errorLog?: RecordedErrorEntry[];
  completed: boolean;
}

export type MedalTier = 'gold' | 'silver' | 'bronze';

export interface LiveScoreState {
  score: number;
  maxBaseScore: number;
  shieldRemaining: number;
  shieldMax: number;
  livesRemaining: number;
  livesMax: number;
  attempts: number;
  errorsInRun: number;
  gameOver: boolean;
  crisisPoints: number;
  experimentalPrecision: number;
  manualAutonomy: number;
  bossBonus: number;
}

export interface LevelVictoryReport {
  levelId: string;
  breakdown: LevelScoreBreakdown;
  medal: MedalTier;
  medalLabel: string;
  diagnosticPhrase: string;
  attempts: number;
  elapsedMs: number;
  validActions: number;
  invalidActions: number;
  manualOpens: number;
  mutationAttempts: number;
  livesRemaining: number;
  shieldRemaining: number;
  errors: RecordedErrorEntry[];
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LevelScoreBreakdown {
  levelId: string;
  crisisResolution: number;
  experimentalPrecision: number;
  manualAutonomy: number;
  mutationChallenge: number;
  total: number;
  completed: boolean;
}

export interface LevelDiagnostic {
  levelId: string;
  title: string;
  score: number;
  status: 'strong' | 'moderate' | 'review' | 'pending';
  summary: string;
}

export interface StudentInfo {
  fullName: string;
  registrationId?: string;
}

export interface LevelSharePayload {
  schema: 'innercell-level-result/v1';
  app: 'InnerCell';
  levelId: string;
  levelCode: string;
  levelTitle: string;
  studentName: string;
  issuedAt: string;
  score: {
    total: number;
    crisis: number;
    precision: number;
    autonomy: number;
    bossBonus: number;
    medal: MedalTier;
  };
  metrics: {
    attempts: number;
    elapsedSec: number;
    validActions: number;
    invalidActions: number;
    manualOpens: number;
    mutationAttempts: number;
    livesRemaining: number;
  };
  errorCodes: string[];
  verificationCode: string;
  hash: string;
}

export interface LevelShareRecord {
  report: LevelVictoryReport;
  payload: LevelSharePayload;
  shareText: string;
  suggestedFilename: string;
}

export interface PersistedAssessmentState {
  version: 1;
  currentLevelId: string | null;
  unlockedLevelIds: string[];
  levels: Record<string, LevelTelemetry>;
  bestResults?: Record<string, LevelVictoryReport>;
  openedManualEntries: Record<string, Record<string, number>>;
  discoveredMolecules: Record<string, MoleculeId[]>;
  student?: StudentInfo;
  updatedAt: number;
}

export interface ChallengeProgressHud {
  elapsedMs: number;
  targetMs: number;
  inIdealRange: boolean;
}

export interface HudStatusState {
  levelId: string;
  levelLabel: string;
  statusText: string;
  cellHealth: number; // 0..100
  severity: 'ok' | 'warning' | 'danger';
  glucoseLevel?: number; // 0..100
  phase?: 'glucose-intro' | 'crisis' | 'surge' | 'challenge' | 'stabilized' | 'autonomous';
  challengeProgress?: ChallengeProgressHud;
  liveScore?: LiveScoreState;
}

export interface DropZoneConfig {
  id: ZoneId;
  element: SVGElement | HTMLElement;
  x: number;
  y: number;
  hitRadius: number;
  hitPadding?: number;
  accepts?: (moleculeId: MoleculeId) => boolean;
  isCompatible?: (moleculeId: MoleculeId) => boolean;
}

export interface DraggableConfig {
  moleculeId: MoleculeId;
  element: HTMLElement | SVGElement;
  pairedElement?: SVGElement;
  source: 'pool' | 'stage';
  discovered: boolean;
  label?: string;
  role?: MoleculeRole;
  origin?: SvgPoint;
}

export interface InvestigativeClue {
  id: string;
  tag: string;           // Ex: "Membrana", "Operador", "Sinal", "Promotor"
  shortText: string;     // Texto curto na barra Pistas
  detailText: string;    // Pergunta/orientação investigativa no Popup de Foco
  solved: boolean;
}

export interface NotebookNote {
  id: string;
  tag: string;
  role: string;
  title: string;
  description: string;
}

export interface LabObjectiveStep {
  id: string;
  label: string;
  done: boolean;
}

export interface LabObjectiveState {
  phaseLabel: string;
  title: string;
  summary: string;
  steps: LabObjectiveStep[];
}

export interface AppEventMap {
  'hud:update': HudStatusState;
  'pool:updated': {
    molecules: MoleculeSpec[];
    selectedId: MoleculeId | null;
  };
  'clues:updated': {
    clues: InvestigativeClue[];
  };
  'clues:inspect': {
    clue: InvestigativeClue;
  };
  'clues:highlight': {
    clueId: string | null;
    pulseHeader?: boolean;
  };
  'pool:inspect': { moleculeId: MoleculeId };
  'notebook:note': NotebookNote;
  'notebook:count': { count: number };
  'labnotes:objective': LabObjectiveState;
  'interaction:scan': { moleculeId: MoleculeId };
  'interaction:discover': { moleculeId: MoleculeId };
  'interaction:drop-hover': { moleculeId: MoleculeId; zoneId: ZoneId | null; compatible?: boolean };
  'interaction:selection-changed': { moleculeId: MoleculeId | null };
  'interaction:apply': {
    moleculeId: MoleculeId;
    targetZoneId: ZoneId;
    mode: 'drag' | 'click';
  };
  'feedback:action': ActionFeedback;
  'manual:opened': { levelId: string; moleculeId?: MoleculeId };
  'manual:closed': { levelId: string };
  'manual:hint': { moleculeId?: MoleculeId; consecutiveErrors: number };
  'audio:mood': { mood: 'normal' | 'surge' | 'stabilized' };
  'audio:countdown': { kind: 'tick' | 'go'; step?: number };
  'audio:stage-clear': { stage: number };
  'audio:boss-alert': { bossId: string };
  'audio:spawn-ping': { moleculeId: MoleculeId };
  'audio:shield-absorb': { remaining: number };
  'audio:life-lost': { remaining: number };
  'audio:game-over': { levelId: string; attempts: number };
  'assessment:updated': { state: PersistedAssessmentState };
  'level:completed': { levelId: string; nextLevelId: string | null };
}
