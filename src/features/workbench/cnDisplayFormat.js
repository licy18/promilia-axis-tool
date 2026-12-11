const intFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
const dpsFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeDigits(decimals, fallback = 3) {
  return Number.isSafeInteger(decimals) && decimals >= 0 && decimals <= 20 ? decimals : fallback;
}

function normalizeZero(num) {
  return Object.is(num, -0) || num === 0 ? 0 : num;
}

function roundTo(num, digits) {
  const fixed = Number(num.toFixed(digits));
  return normalizeZero(fixed);
}

/** Format a numeric value as a truncated integer with thousands separators. */
export function formatInt(n) {
  const num = toFiniteNumber(n);
  if (num === null) return '—';
  return intFormatter.format(normalizeZero(Math.trunc(num)));
}

/** Format DPS with fixed 3 decimal places and thousands separators. */
export function formatDps(n) {
  const num = toFiniteNumber(n);
  if (num === null) return '—';
  return dpsFormatter.format(roundTo(num, 3));
}

/** Format a stat value with thousands separators and up to d decimal places (trailing zeros trimmed). */
export function formatStat(n, d = 3) {
  const num = toFiniteNumber(n);
  if (num === null) return '—';
  const digits = normalizeDigits(d, 3);
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(roundTo(num, digits));
}

/** Format a numeric value for `<input type="number">` without thousands commas or float tails. */
export function formatInputNumber(n, d = 3) {
  const num = toFiniteNumber(n);
  if (num === null) return '';
  const digits = normalizeDigits(d, 3);
  return String(roundTo(num, digits));
}

/** Format milliseconds as seconds with fixed 3 decimal places (`106.384 秒`). */
export function formatSeconds(ms) {
  const num = toFiniteNumber(ms);
  if (num === null) return '—';
  return `${roundTo(num / 1000, 3).toFixed(3)} 秒`;
}

/** Format milliseconds as a rounded integer with thousands separators (`20,500 ms`). */
export function formatMs(ms) {
  const num = toFiniteNumber(ms);
  if (num === null) return '—';
  return `${intFormatter.format(normalizeZero(Math.round(num)))} ms`;
}

/** Format milliseconds as 60fps frame count and `s+ff` breakdown (`1008F · 16s48f`). */
export function formatFrame(ms) {
  const num = toFiniteNumber(ms);
  if (num === null) return '—';
  const frames = normalizeZero(Math.round((num * 60) / 1000));
  const sign = frames < 0 ? '-' : '';
  const absFrames = Math.abs(frames);
  const secondsPart = Math.floor(absFrames / 60);
  const framePart = String(absFrames % 60).padStart(2, '0');
  return `${frames}F · ${sign}${secondsPart}s${framePart}f`;
}

/** Format a multiplier with `×` prefix and fixed 3 decimal places (`×0.529`). */
export function formatMultiplier(x) {
  const num = toFiniteNumber(x);
  if (num === null) return '—';
  return `×${roundTo(num, 3).toFixed(3)}`;
}

/**
 * Format a percentage value with d decimal places (`36.5%`).
 * Pass percentage points by default (`36.5 -> "36.5%"`), or `{ ratio: true }` for `0..1` ratios.
 */
export function formatPercent(x, d = 1, options = {}) {
  const num = toFiniteNumber(x);
  if (num === null) return '—';
  const digits = normalizeDigits(d, 1);
  const scaled = options?.ratio ? num * 100 : num;
  return `${roundTo(scaled, digits).toFixed(digits)}%`;
}

/** Normalize a skill display label into named text or a structured dashed category chip + mono ID. */
export function formatSkillLabel(input = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const category = typeof raw.category === 'string' ? raw.category.trim() : '';
  const hasId = raw.skillId !== null && raw.skillId !== undefined && String(raw.skillId).trim() !== '';
  const skillId = hasId ? raw.skillId : null;
  const idText = hasId ? `#${String(raw.skillId).trim()}` : '';
  if (name) {
    return {
      named: true,
      name,
      category: category || null,
      skillId,
      idText,
      text: idText ? `${name} ${idText}` : name,
    };
  }
  const fallbackCategory = category || '未命名技能';
  return {
    named: false,
    name: null,
    category: fallbackCategory,
    skillId,
    idText,
    text: idText ? `${fallbackCategory} ${idText}` : fallbackCategory,
  };
}
