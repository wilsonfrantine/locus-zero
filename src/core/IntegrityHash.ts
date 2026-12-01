import type { LevelSharePayload, LevelVictoryReport } from './types';

export const INTEGRITY_SALT = 'INNERCELL-2026-V1';
export const SHARE_SCHEMA = 'innercell-level-result/v1' as const;
export const PNG_TEXT_KEYWORD = 'InnerCell-Result';

export interface CanonicalHashInputParams {
  levelCode: string;
  studentName: string;
  total: number;
  crisis: number;
  precision: number;
  autonomy: number;
  bossBonus: number;
  attempts: number;
  elapsedSec: number;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_INIT = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

const LEVEL_SHORT_CODES: Record<string, string> = {
  'level1-lac': 'L1',
  'level2-chromatin': 'L2',
  'level3-combinatorial': 'L3',
  'level4-posttrans': 'L4',
};

const MEDAL_LABELS: Record<LevelSharePayload['score']['medal'], string> = {
  gold: 'Medalha de Ouro',
  silver: 'Medalha de Prata',
  bronze: 'Medalha de Bronze',
};

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/**
 * Codifica uma string Unicode em bytes UTF-8 sem depender de TextEncoder/DOM.
 */
export function utf8ToBytes(input: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
        bytes.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f),
        );
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    } else if (code >= 0xd800 && code <= 0xdfff) {
      bytes.push(0xef, 0xbf, 0xbd);
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Calcula SHA-256 (FIPS 180-4) em TypeScript puro, retornando 64 caracteres hexadecimais minúsculos.
 */
export function sha256Hex(input: string): string {
  const msg = utf8ToBytes(input);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[msg.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  const h = new Uint32Array(SHA256_INIT);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    let f = h[5];
    let g = h[6];
    let hh = h[7];

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  let hex = '';
  for (let i = 0; i < h.length; i++) {
    hex += h[i].toString(16).padStart(8, '0');
  }
  return hex;
}

/**
 * Normaliza o nome do aluno para o cálculo canônico do hash (sem acentos, minúsculas, espaços colapsados).
 */
export function normalizeStudentNameForHash(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function getLevelShortCode(levelId: string): string {
  if (LEVEL_SHORT_CODES[levelId]) {
    return LEVEL_SHORT_CODES[levelId];
  }
  const slug = levelId
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return slug || 'LVL';
}

/**
 * String canônica usada no SHA-256. Intencionalmente omite `issuedAt` para que o código
 * compacto `IC1-...` e o JSON embutido no PNG sejam verificáveis de forma independente.
 */
export function buildCanonicalHashInput(params: CanonicalHashInputParams): string {
  const normalizedName = normalizeStudentNameForHash(params.studentName);
  const pillars = `${params.crisis}.${params.precision}.${params.autonomy}.${params.bossBonus}`;
  return `INNERCELL-V1|${params.levelCode}|${normalizedName}|${params.total}|${pillars}|T${params.attempts}|${params.elapsedSec}S|${INTEGRITY_SALT}`;
}

export function formatVerificationCode(
  params: Omit<CanonicalHashInputParams, 'studentName'>,
  fullHashHex: string,
): string {
  const shortHash = fullHashHex.slice(0, 8).toUpperCase();
  const pillars = `${params.crisis}.${params.precision}.${params.autonomy}.${params.bossBonus}`;
  return `IC1-${params.levelCode}-${params.total}-${pillars}-T${params.attempts}-${params.elapsedSec}S-${shortHash}`;
}

export function buildLevelSharePayload(params: {
  report: LevelVictoryReport;
  levelTitle: string;
  studentName: string;
  issuedAtIso: string;
}): LevelSharePayload {
  const { report, levelTitle, studentName, issuedAtIso } = params;
  const cleanName = studentName.trim();
  const levelCode = getLevelShortCode(report.levelId);
  const b = report.breakdown;
  const elapsedSec = Math.max(0, Math.round(report.elapsedMs / 1000));
  const attempts = Math.max(1, Math.floor(report.attempts));

  const canonical = buildCanonicalHashInput({
    levelCode,
    studentName: cleanName,
    total: b.total,
    crisis: b.crisisResolution,
    precision: b.experimentalPrecision,
    autonomy: b.manualAutonomy,
    bossBonus: b.mutationChallenge,
    attempts,
    elapsedSec,
  });

  const hash = sha256Hex(canonical);
  const verificationCode = formatVerificationCode(
    {
      levelCode,
      total: b.total,
      crisis: b.crisisResolution,
      precision: b.experimentalPrecision,
      autonomy: b.manualAutonomy,
      bossBonus: b.mutationChallenge,
      attempts,
      elapsedSec,
    },
    hash,
  );

  return {
    schema: SHARE_SCHEMA,
    app: 'InnerCell',
    levelId: report.levelId,
    levelCode,
    levelTitle,
    studentName: cleanName,
    issuedAt: issuedAtIso,
    score: {
      total: b.total,
      crisis: b.crisisResolution,
      precision: b.experimentalPrecision,
      autonomy: b.manualAutonomy,
      bossBonus: b.mutationChallenge,
      medal: report.medal,
    },
    metrics: {
      attempts,
      elapsedSec,
      validActions: report.validActions,
      invalidActions: report.invalidActions,
      manualOpens: report.manualOpens,
      mutationAttempts: report.mutationAttempts,
      livesRemaining: report.livesRemaining,
    },
    errorCodes: report.errors.map((err) => err.eventCode),
    verificationCode,
    hash,
  };
}

/**
 * Valida a integridade completa de um payload estruturado lido do chunk PNG `tEXt`.
 */
export function verifySharePayload(payload: LevelSharePayload): boolean {
  if (payload.schema !== SHARE_SCHEMA || payload.app !== 'InnerCell') {
    return false;
  }
  if (!payload.studentName.trim()) {
    return false;
  }

  const canonical = buildCanonicalHashInput({
    levelCode: payload.levelCode,
    studentName: payload.studentName,
    total: payload.score.total,
    crisis: payload.score.crisis,
    precision: payload.score.precision,
    autonomy: payload.score.autonomy,
    bossBonus: payload.score.bossBonus,
    attempts: payload.metrics.attempts,
    elapsedSec: payload.metrics.elapsedSec,
  });

  const expectedHash = sha256Hex(canonical);
  if (payload.hash.toLowerCase() !== expectedHash) {
    return false;
  }

  const expectedCode = formatVerificationCode(
    {
      levelCode: payload.levelCode,
      total: payload.score.total,
      crisis: payload.score.crisis,
      precision: payload.score.precision,
      autonomy: payload.score.autonomy,
      bossBonus: payload.score.bossBonus,
      attempts: payload.metrics.attempts,
      elapsedSec: payload.metrics.elapsedSec,
    },
    expectedHash,
  );

  return payload.verificationCode.toUpperCase() === expectedCode;
}

/**
 * Valida um código compacto `IC1-...` isolado contra o nome do aluno (resiliente à perda de metadados PNG).
 */
export function verifyShareCode(studentName: string, code: string): boolean {
  const cleanName = studentName.trim();
  if (!cleanName) return false;

  const match = code
    .trim()
    .toUpperCase()
    .match(/^IC1-([A-Z0-9]+)-(\d+)-(\d+)\.(\d+)\.(\d+)\.(\d+)-T(\d+)-(\d+)S-([A-F0-9]{8})$/);
  if (!match) return false;

  const [, levelCode, totalStr, crisisStr, precisionStr, autonomyStr, bossStr, attemptsStr, elapsedStr, shortHash] =
    match;

  const canonical = buildCanonicalHashInput({
    levelCode,
    studentName: cleanName,
    total: Number(totalStr),
    crisis: Number(crisisStr),
    precision: Number(precisionStr),
    autonomy: Number(autonomyStr),
    bossBonus: Number(bossStr),
    attempts: Number(attemptsStr),
    elapsedSec: Number(elapsedStr),
  });

  const expectedShort = sha256Hex(canonical).slice(0, 8).toUpperCase();
  return shortHash === expectedShort;
}

function formatSecondsCompact(elapsedSec: number): string {
  const safe = Math.max(0, Math.round(elapsedSec));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function buildShareSummaryText(payload: LevelSharePayload): string {
  const medalLabel = MEDAL_LABELS[payload.score.medal];
  const timeLabel = formatSecondsCompact(payload.metrics.elapsedSec);
  return [
    `InnerCell — ${payload.levelTitle}`,
    `Estudante: ${payload.studentName}`,
    `Nota: ${payload.score.total}/100 pts (${medalLabel}) · ${payload.metrics.attempts}ª tentativa · Tempo: ${timeLabel}`,
    `Código: ${payload.verificationCode}`,
  ].join('\n');
}

export function buildShareFilename(payload: LevelSharePayload): string {
  const asciiSlug = payload.studentName
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const suffix = asciiSlug || 'estudante';
  return `InnerCell-${payload.levelCode}-${suffix}.png`;
}
