import { PNG_TEXT_KEYWORD } from '../core/IntegrityHash';
import type { LevelShareRecord, MedalTier } from '../core/types';

export type ShareOutcome = {
  status: 'shared' | 'downloaded' | 'cancelled';
  filename: string;
};

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Serializa JSON escapando caracteres não-ASCII como \uXXXX para compatibilidade total
 * com chunks PNG `tEXt` (especificação Latin-1) preservando acentos no JSON.parse().
 */
export function toAsciiJson(obj: unknown): string {
  return JSON.stringify(obj).replace(/[^\x20-\x7e]/g, (ch) => {
    const code = ch.charCodeAt(0).toString(16).padStart(4, '0');
    return `\\u${code}`;
  });
}

function encodeAsciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

/**
 * Injeta um chunk PNG `tEXt` (keyword + 0x00 + texto ASCII) imediatamente antes do chunk `IEND`.
 */
export function injectPngTextChunk(
  pngBytes: Uint8Array,
  keyword: string,
  text: string,
): Uint8Array {
  if (!hasPngSignature(pngBytes)) {
    throw new Error('Assinatura PNG inválida.');
  }

  const cleanKeyword = keyword.slice(0, 79);
  const keywordBytes = encodeAsciiBytes(cleanKeyword);
  const textBytes = encodeAsciiBytes(text);
  const dataLen = keywordBytes.length + 1 + textBytes.length;

  const chunk = new Uint8Array(12 + dataLen);
  const chunkView = new DataView(chunk.buffer);
  chunkView.setUint32(0, dataLen, false);
  chunk[4] = 0x74; // t
  chunk[5] = 0x45; // E
  chunk[6] = 0x58; // X
  chunk[7] = 0x74; // t
  chunk.set(keywordBytes, 8);
  chunk[8 + keywordBytes.length] = 0x00;
  chunk.set(textBytes, 9 + keywordBytes.length);

  const crcInput = chunk.subarray(4, 8 + dataLen);
  chunkView.setUint32(8 + dataLen, crc32(crcInput), false);

  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let offset = 8;
  let iendOffset = -1;

  while (offset + 12 <= pngBytes.length) {
    const length = view.getUint32(offset, false);
    const isIend =
      pngBytes[offset + 4] === 0x49 &&
      pngBytes[offset + 5] === 0x45 &&
      pngBytes[offset + 6] === 0x4e &&
      pngBytes[offset + 7] === 0x44;
    if (isIend) {
      iendOffset = offset;
      break;
    }
    const nextOffset = offset + 12 + length;
    if (nextOffset <= offset || nextOffset > pngBytes.length) {
      break;
    }
    offset = nextOffset;
  }

  if (iendOffset === -1) {
    throw new Error('Chunk IEND não encontrado no PNG.');
  }

  const result = new Uint8Array(pngBytes.length + chunk.length);
  result.set(pngBytes.subarray(0, iendOffset), 0);
  result.set(chunk, iendOffset);
  result.set(pngBytes.subarray(iendOffset), iendOffset + chunk.length);
  return result;
}

const FONT_UI = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1.5,
): void {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        for (let j = i + 1; j < words.length; j++) {
          const tail = `${current} ${words[j]}`;
          if (ctx.measureText(`${tail}…`).width <= maxWidth) {
            current = tail;
          } else {
            break;
          }
        }
        if (i + 1 < words.length && !current.endsWith('…')) {
          while (current.length > 3 && ctx.measureText(`${current}…`).width > maxWidth) {
            current = current.slice(0, -1).trimEnd();
          }
          current = `${current}…`;
        }
        lines.push(current);
        return lines;
      }
    }
  }

  lines.push(current);
  return lines;
}

function fitSingleLineFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  weight: string,
  family: string,
  startPx: number,
  minPx: number,
): number {
  let size = startPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
    size -= 1;
  }
  return minPx;
}

function formatDurationMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function formatLocalDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

function drawCellEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const s = r / 41;
  ctx.save();

  // Disco citoplasmático
  ctx.beginPath();
  ctx.arc(cx, cy, 40 * s, 0, Math.PI * 2);
  const bgGrad = ctx.createRadialGradient(cx - 6 * s, cy - 8 * s, 2 * s, cx, cy, 40 * s);
  bgGrad.addColorStop(0, '#132944');
  bgGrad.addColorStop(1, '#091426');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Bicamada externa com portal no quadrante superior direito (-12° a -48°)
  const startAngle = (-12 * Math.PI) / 180;
  const endAngle = (-48 * Math.PI) / 180;
  const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ringGrad.addColorStop(0, '#38bdf8');
  ringGrad.addColorStop(0.55, '#0ea5e9');
  ringGrad.addColorStop(1, '#10b981');

  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle, false);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 3.6 * s;
  ctx.stroke();

  // Folheto interno
  ctx.beginPath();
  ctx.arc(cx, cy, 35.5 * s, startAngle, endAngle, false);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
  ctx.lineWidth = 1.25 * s;
  ctx.stroke();

  // Molécula sinalizadora entrando pelo portal
  const portalAngle = (-30 * Math.PI) / 180;
  const px = cx + 40 * s * Math.cos(portalAngle);
  const py = cy + 40 * s * Math.sin(portalAngle);
  ctx.beginPath();
  ctx.arc(px, py, 5.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, 2.7 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#34d399';
  ctx.fill();

  // Dupla hélice entrelaçada (-32°)
  ctx.translate(cx, cy);
  ctx.rotate((-32 * Math.PI) / 180);

  // Fita traseira
  ctx.beginPath();
  ctx.moveTo(12 * s, -26 * s);
  ctx.bezierCurveTo(12 * s, -17 * s, -12 * s, -12 * s, -12 * s, 0);
  ctx.bezierCurveTo(-12 * s, 12 * s, 12 * s, 17 * s, 12 * s, 26 * s);
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.82)';
  ctx.lineWidth = 3.2 * s;
  ctx.stroke();

  // Pares de bases
  const rungs: Array<{ x: number; y: number; color: string; width: number }> = [
    { x: 8.5, y: -22, color: 'rgba(125, 211, 252, 0.58)', width: 2 },
    { x: 7.5, y: -7, color: 'rgba(56, 189, 248, 0.72)', width: 2.1 },
    { x: 10.5, y: 0, color: 'rgba(16, 185, 129, 0.95)', width: 2.6 },
    { x: 7.5, y: 7, color: 'rgba(56, 189, 248, 0.72)', width: 2.1 },
    { x: 8.5, y: 22, color: 'rgba(125, 211, 252, 0.58)', width: 2 },
  ];
  for (const rung of rungs) {
    ctx.beginPath();
    ctx.moveTo(-rung.x * s, rung.y * s);
    ctx.lineTo(rung.x * s, rung.y * s);
    ctx.strokeStyle = rung.color;
    ctx.lineWidth = rung.width * s;
    ctx.stroke();
  }

  // Recorte de profundidade nos cruzamentos
  ctx.beginPath();
  ctx.moveTo(-12 * s, -26 * s);
  ctx.bezierCurveTo(-12 * s, -17 * s, 12 * s, -12 * s, 12 * s, 0);
  ctx.bezierCurveTo(12 * s, 12 * s, -12 * s, 17 * s, -12 * s, 26 * s);
  ctx.strokeStyle = '#0b172a';
  ctx.lineWidth = 6.2 * s;
  ctx.stroke();

  // Fita frontal
  const helixGrad = ctx.createLinearGradient(-12 * s, -26 * s, 12 * s, 26 * s);
  helixGrad.addColorStop(0, '#7dd3fc');
  helixGrad.addColorStop(0.55, '#38bdf8');
  helixGrad.addColorStop(1, '#10b981');
  ctx.beginPath();
  ctx.moveTo(-12 * s, -26 * s);
  ctx.bezierCurveTo(-12 * s, -17 * s, 12 * s, -12 * s, 12 * s, 0);
  ctx.bezierCurveTo(12 * s, 12 * s, -12 * s, 17 * s, -12 * s, 26 * s);
  ctx.strokeStyle = helixGrad;
  ctx.lineWidth = 3.7 * s;
  ctx.stroke();

  // Sítio regulatório ativo no centro
  ctx.beginPath();
  ctx.arc(0, 0, 6.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 3 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();

  ctx.restore();
}

function drawMedalIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  medal: MedalTier,
): void {
  const palette =
    medal === 'gold'
      ? { rim: '#fbbf24', fill: '#f59e0b', core: '#fef3c7', ribbon: '#0284c7', glow: 'rgba(251, 191, 36, 0.32)' }
      : medal === 'silver'
        ? { rim: '#cbd5e1', fill: '#94a3b8', core: '#f8fafc', ribbon: '#0ea5e9', glow: 'rgba(203, 213, 225, 0.25)' }
        : { rim: '#f59e0b', fill: '#b45309', core: '#ffedd5', ribbon: '#64748b', glow: 'rgba(217, 119, 6, 0.28)' };

  ctx.save();
  const topY = cy - 46;
  const s = 1.45;
  const ox = cx - 32 * s;
  const oy = topY;

  ctx.fillStyle = palette.ribbon;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.moveTo(ox + 22 * s, oy + 6 * s);
  ctx.lineTo(ox + 32 * s, oy + 20 * s);
  ctx.lineTo(ox + 42 * s, oy + 6 * s);
  ctx.lineTo(ox + 48 * s, oy + 6 * s);
  ctx.lineTo(ox + 37 * s, oy + 25 * s);
  ctx.lineTo(ox + 27 * s, oy + 25 * s);
  ctx.lineTo(ox + 16 * s, oy + 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  const discCx = ox + 32 * s;
  const discCy = oy + 39 * s;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 18;

  ctx.beginPath();
  ctx.arc(discCx, discCy, 19 * s, 0, Math.PI * 2);
  ctx.fillStyle = palette.fill;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(discCx, discCy, 14 * s, 0, Math.PI * 2);
  ctx.strokeStyle = palette.core;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 3.5]);
  ctx.stroke();
  ctx.restore();

  const starPts: Array<[number, number]> = [
    [32, 27],
    [35.4, 34],
    [43, 35.1],
    [37.5, 40.4],
    [38.8, 48],
    [32, 44.4],
    [25.2, 48],
    [26.5, 40.4],
    [21, 35.1],
    [28.6, 34],
  ];
  ctx.beginPath();
  starPts.forEach(([px, py], idx) => {
    const x = ox + px * s;
    const y = oy + py * s;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = palette.core;
  ctx.fill();
  ctx.restore();
}

function drawPillarCard(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    points: number;
    max: number;
    detail: string;
    isBonus?: boolean;
  },
): void {
  fillRoundedRect(
    ctx,
    opts.x,
    opts.y,
    opts.w,
    opts.h,
    18,
    'rgba(30, 41, 59, 0.72)',
    'rgba(148, 163, 184, 0.24)',
    1.5,
  );

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 20px ${FONT_UI}`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(opts.title, opts.x + 20, opts.y + 18);

  const ptsText = opts.isBonus
    ? `+${opts.points} / ${opts.max} pts`
    : `${opts.points} / ${opts.max} pts`;
  ctx.textAlign = 'right';
  ctx.font = `700 19px ${FONT_MONO}`;
  ctx.fillStyle = '#10b981';
  ctx.fillText(ptsText, opts.x + opts.w - 20, opts.y + 18);

  const trackX = opts.x + 20;
  const trackY = opts.y + 56;
  const trackW = opts.w - 40;
  const trackH = 11;
  fillRoundedRect(ctx, trackX, trackY, trackW, trackH, 6, 'rgba(255, 255, 255, 0.08)');

  const pct = Math.max(0, Math.min(1, opts.points / Math.max(1, opts.max)));
  if (pct > 0) {
    const fillW = Math.max(12, Math.round(trackW * pct));
    const barGrad = ctx.createLinearGradient(trackX, trackY, trackX + trackW, trackY);
    barGrad.addColorStop(0, '#38bdf8');
    barGrad.addColorStop(1, '#10b981');
    fillRoundedRect(ctx, trackX, trackY, fillW, trackH, 6, barGrad);
  }

  ctx.textAlign = 'left';
  ctx.font = `500 16px ${FONT_UI}`;
  ctx.fillStyle = '#94a3b8';
  const lines = wrapTextLines(ctx, opts.detail, opts.w - 40, 2);
  lines.forEach((line, idx) => {
    ctx.fillText(line, opts.x + 20, opts.y + 80 + idx * 20);
  });
}

function drawPillChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
): number {
  ctx.font = `600 16px ${FONT_MONO}`;
  const textW = ctx.measureText(text).width;
  const w = Math.ceil(textW + 26);
  const h = 32;
  fillRoundedRect(
    ctx,
    x,
    y,
    w,
    h,
    16,
    'rgba(148, 163, 184, 0.14)',
    'rgba(148, 163, 184, 0.28)',
    1.2,
  );
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  return w;
}

/**
 * Desenha o card escuro de resultado (1080×1350) em HTML5 Canvas 2D puro.
 */
export function renderResultCardCanvas(record: LevelShareRecord): HTMLCanvasElement {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto Canvas 2D indisponível.');
  }

  const { report, payload } = record;
  const b = report.breakdown;

  // 1. Fundo escuro citoplasmático
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#091120');
  bgGrad.addColorStop(0.5, '#111c33');
  bgGrad.addColorStop(1, '#0b1324');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const glowCyan = ctx.createRadialGradient(180, 210, 20, 180, 210, 520);
  glowCyan.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  glowCyan.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glowCyan;
  ctx.fillRect(0, 0, width, height);

  const glowEmerald = ctx.createRadialGradient(900, 1080, 20, 900, 1080, 540);
  glowEmerald.addColorStop(0, 'rgba(16, 185, 129, 0.13)');
  glowEmerald.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glowEmerald;
  ctx.fillRect(0, 0, width, height);

  // Curvas sutis de dupla hélice ao fundo
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#38bdf8';
  ctx.beginPath();
  for (let y = 0; y <= height; y += 20) {
    const x = 960 + Math.sin(y / 95) * 65;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#10b981';
  ctx.beginPath();
  for (let y = 0; y <= height; y += 20) {
    const x = 960 - Math.sin(y / 95) * 65;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  // Moldura externa tintada pela medalha
  const frameBorder =
    report.medal === 'gold'
      ? 'rgba(251, 191, 36, 0.45)'
      : report.medal === 'silver'
        ? 'rgba(203, 213, 225, 0.45)'
        : 'rgba(217, 119, 6, 0.45)';
  fillRoundedRect(ctx, 28, 28, width - 56, height - 56, 30, 'rgba(15, 23, 42, 0.56)', frameBorder, 2);

  const padX = 64;
  const contentW = width - padX * 2; // 952

  // 2. Cabeçalho
  drawCellEmblem(ctx, padX + 32, 98, 32);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 28px ${FONT_UI}`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('CELL', padX + 80, 68);

  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('COMPROVANTE DE RESULTADO', padX + 80, 104);

  // Pill de nível e data à direita
  ctx.font = `700 17px ${FONT_MONO}`;
  const levelBadgeText = payload.levelTitle;
  const levelPillW = Math.ceil(ctx.measureText(levelBadgeText).width + 32);
  fillRoundedRect(
    ctx,
    width - padX - levelPillW,
    68,
    levelPillW,
    36,
    18,
    'rgba(56, 189, 248, 0.14)',
    'rgba(56, 189, 248, 0.42)',
    1.5,
  );
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(levelBadgeText, width - padX - levelPillW / 2, 87);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `500 15px ${FONT_MONO}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(formatLocalDateTime(payload.issuedAt), width - padX, 114);

  // Linha divisória sutil
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 152);
  ctx.lineTo(width - padX, 152);
  ctx.stroke();

  // 3. Bloco de Identificação do Estudante
  fillRoundedRect(
    ctx,
    padX,
    172,
    contentW,
    92,
    18,
    'rgba(30, 41, 59, 0.66)',
    'rgba(148, 163, 184, 0.24)',
    1.5,
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('ESTUDANTE', padX + 24, 188);

  const nameFontSize = fitSingleLineFontSize(
    ctx,
    payload.studentName,
    contentW - 48,
    '800',
    FONT_UI,
    34,
    20,
  );
  ctx.font = `800 ${nameFontSize}px ${FONT_UI}`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(payload.studentName, padX + 24, 214);

  // 4. Hero: Medalha + Nota /100 + Metadados
  fillRoundedRect(
    ctx,
    padX,
    284,
    contentW,
    192,
    22,
    'rgba(15, 23, 42, 0.85)',
    frameBorder,
    1.8,
  );

  drawMedalIcon(ctx, padX + 76, 380, report.medal);

  // Score hero à direita
  const scoreBoxW = 200;
  const scoreBoxH = 128;
  const scoreBoxX = width - padX - 24 - scoreBoxW;
  const scoreBoxY = 316;
  fillRoundedRect(
    ctx,
    scoreBoxX,
    scoreBoxY,
    scoreBoxW,
    scoreBoxH,
    18,
    'rgba(30, 41, 59, 0.9)',
    'rgba(148, 163, 184, 0.28)',
    1.5,
  );
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `800 60px ${FONT_MONO}`;
  ctx.fillStyle = '#10b981';
  ctx.fillText(String(b.total), scoreBoxX + scoreBoxW / 2, scoreBoxY + 20);
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('/ 100 pts', scoreBoxX + scoreBoxW / 2, scoreBoxY + 90);

  // Títulos centrais do Hero
  const heroTextX = padX + 148;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 32px ${FONT_UI}`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(report.medalLabel, heroTextX, 312);

  const baseScore = b.crisisResolution + b.experimentalPrecision + b.manualAutonomy;
  ctx.font = `500 18px ${FONT_UI}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(
    `Simulação: ${baseScore}/80 pts · Bônus Teste Final: +${b.mutationChallenge}/20 pts`,
    heroTextX,
    356,
  );

  const attemptChip =
    report.attempts <= 1 ? '1ª tentativa' : `${report.attempts}ª tentativa`;
  const timeChip = `Tempo: ${formatDurationMmSs(report.elapsedMs)}`;
  const livesChip = `${report.livesRemaining}/3 vidas`;

  let chipX = heroTextX;
  const chipY = 402;
  chipX += drawPillChip(ctx, chipX, chipY, attemptChip) + 10;
  chipX += drawPillChip(ctx, chipX, chipY, timeChip) + 10;
  drawPillChip(ctx, chipX, chipY, livesChip);

  // 5. Pilares de Avaliação (grid 2x2)
  const colGap = 20;
  const pillarW = (contentW - colGap) / 2; // 466
  const pillarH = 132;
  const row1Y = 498;
  const row2Y = 648;

  drawPillarCard(ctx, {
    x: padX,
    y: row1Y,
    w: pillarW,
    h: pillarH,
    title: 'Resolução da Crise',
    points: b.crisisResolution,
    max: 50,
    detail: 'Ativação, homeostase e controle do Operon lac',
  });
  drawPillarCard(ctx, {
    x: padX + pillarW + colGap,
    y: row1Y,
    w: pillarW,
    h: pillarH,
    title: 'Precisão Experimental',
    points: b.experimentalPrecision,
    max: 20,
    detail: `${report.invalidActions} erro(s) · escudo de 2 erros (${report.shieldRemaining}/2)`,
  });
  drawPillarCard(ctx, {
    x: padX,
    y: row2Y,
    w: pillarW,
    h: pillarH,
    title: 'Autonomia & Lab Notes',
    points: b.manualAutonomy,
    max: 10,
    detail: `${report.manualOpens} consulta(s) ao Lab Notes`,
  });
  drawPillarCard(ctx, {
    x: padX + pillarW + colGap,
    y: row2Y,
    w: pillarW,
    h: pillarH,
    title: 'Teste Final (Bônus)',
    points: b.mutationChallenge,
    max: 20,
    detail: `Cepa Mutante #42 resolvida na ${Math.max(1, report.mutationAttempts)}ª tentativa`,
    isBonus: true,
  });

  // 6. Diagnóstico Pedagógico
  fillRoundedRect(
    ctx,
    padX,
    802,
    contentW,
    162,
    18,
    'rgba(56, 189, 248, 0.10)',
    'rgba(56, 189, 248, 0.34)',
    1.5,
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('DIAGNÓSTICO PEDAGÓGICO', padX + 24, 820);

  ctx.font = `500 20px ${FONT_UI}`;
  ctx.fillStyle = '#f8fafc';
  const diagLines = wrapTextLines(ctx, report.diagnosticPhrase, contentW - 48, 4);
  diagLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 24, 852 + idx * 27);
  });

  // 7. Revisão de Erros
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`REVISÃO DE ERROS (${report.errors.length})`, padX, 986);

  if (report.errors.length === 0) {
    fillRoundedRect(
      ctx,
      padX,
      1016,
      contentW,
      74,
      16,
      'rgba(16, 185, 129, 0.12)',
      'rgba(16, 185, 129, 0.4)',
      1.5,
    );
    ctx.textBaseline = 'middle';
    ctx.font = `600 20px ${FONT_UI}`;
    ctx.fillStyle = '#a7f3d0';
    ctx.fillText('✓ Nenhum erro registrado — execução limpa do início ao fim!', padX + 24, 1053);
  } else {
    const shownErrors = report.errors.slice(0, 3);
    shownErrors.forEach((err, idx) => {
      const ey = 1014 + idx * 54;
      fillRoundedRect(
        ctx,
        padX,
        ey,
        contentW,
        46,
        12,
        'rgba(30, 41, 59, 0.7)',
        'rgba(148, 163, 184, 0.22)',
        1.2,
      );

      const badgeLabel =
        err.source === 'final-test'
          ? 'Teste Final'
          : err.shieldAbsorbed
            ? 'Escudo absorveu'
            : `-${err.pointsLost} pts`;
      const badgeColor =
        err.source === 'final-test'
          ? { bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.45)', text: '#fcd34d' }
          : err.shieldAbsorbed
            ? { bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.42)', text: '#7dd3fc' }
            : { bg: 'rgba(244, 63, 94, 0.16)', border: 'rgba(244, 63, 94, 0.46)', text: '#fda4af' };

      ctx.font = `700 14px ${FONT_MONO}`;
      const badgeW = Math.ceil(ctx.measureText(badgeLabel).width + 22);
      fillRoundedRect(
        ctx,
        width - padX - 14 - badgeW,
        ey + 9,
        badgeW,
        28,
        14,
        badgeColor.bg,
        badgeColor.border,
        1,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = badgeColor.text;
      ctx.fillText(badgeLabel, width - padX - 14 - badgeW / 2, ey + 23);

      ctx.textAlign = 'left';
      ctx.font = `600 18px ${FONT_UI}`;
      ctx.fillStyle = '#f8fafc';
      const titleLines = wrapTextLines(ctx, err.title, contentW - badgeW - 56, 1);
      ctx.fillText(titleLines[0] ?? err.title, padX + 18, ey + 23);
    });

    if (report.errors.length > 3) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `500 15px ${FONT_MONO}`;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`+ ${report.errors.length - 3} outro(s) erro(s) registrado(s) no arquivo`, padX + 4, 1178);
    }
  }

  // 8. Rodapé com Código de Verificação
  fillRoundedRect(
    ctx,
    padX,
    1210,
    contentW,
    84,
    16,
    'rgba(2, 6, 23, 0.78)',
    'rgba(148, 163, 184, 0.3)',
    1.5,
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('CÓDIGO DE VERIFICAÇÃO · CELL', padX + 20, 1224);

  ctx.textAlign = 'right';
  ctx.font = `500 13px ${FONT_MONO}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText('Metadados verificáveis embutidos', width - padX - 20, 1224);

  const codeFontSize = fitSingleLineFontSize(
    ctx,
    payload.verificationCode,
    contentW - 40,
    '700',
    FONT_MONO,
    22,
    14,
  );
  ctx.textAlign = 'left';
  ctx.font = `700 ${codeFontSize}px ${FONT_MONO}`;
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(payload.verificationCode, padX + 20, 1252);

  return canvas;
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Falha ao gerar imagem PNG no Canvas.'));
          return;
        }
        try {
          const buffer = await blob.arrayBuffer();
          resolve(new Uint8Array(buffer));
        } catch (err) {
          reject(err);
        }
      },
      'image/png',
    );
  });
}

export async function generateResultCardPngBlob(record: LevelShareRecord): Promise<Blob> {
  const canvas = renderResultCardCanvas(record);
  const rawPng = await canvasToPngBytes(canvas);
  const enrichedPng = injectPngTextChunk(
    rawPng,
    PNG_TEXT_KEYWORD,
    toAsciiJson(record.payload),
  );
  const arrayBuffer = enrichedPng.buffer.slice(
    enrichedPng.byteOffset,
    enrichedPng.byteOffset + enrichedPng.byteLength,
  ) as ArrayBuffer;
  return new Blob([arrayBuffer], { type: 'image/png' });
}

function triggerPngDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function shareOrDownloadResult(record: LevelShareRecord): Promise<ShareOutcome> {
  const blob = await generateResultCardPngBlob(record);
  const filename = record.suggestedFilename;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'image/png' });
    const shareData: ShareData = {
      title: `Cell — ${record.payload.levelTitle}`,
      text: record.shareText,
      files: [file],
    };

    const canShareFiles =
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share(shareData);
        return { status: 'shared', filename };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { status: 'cancelled', filename };
        }
        // Fallback para download caso a Web Share API falhe no navegador/dispositivo
      }
    }
  }

  triggerPngDownload(blob, filename);
  return { status: 'downloaded', filename };
}

export async function copyResultSummaryText(record: LevelShareRecord): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(record.shareText);
      return true;
    } catch {
      // Fallback para textarea oculto abaixo
    }
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = record.shareText;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
