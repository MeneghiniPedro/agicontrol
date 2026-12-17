// ============================================================================
// AgiControl v1.2.1 — Utilitários Puros, Matemática Price, Decoders & WebCrypto
// ============================================================================
import { USERNAME_INTERNAL_DOMAIN, PBKDF2_ITERATIONS } from './config.js?v=1.2.1';

export function generateId(prefix = 'id_') {
  const safePrefix = String(prefix || 'id_').replace(/[^a-zA-Z0-9_-]/g, '');
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${safePrefix}${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(3);
    crypto.getRandomValues(arr);
    return `${safePrefix}${Date.now().toString(36)}_${arr[0].toString(36)}${arr[1].toString(36)}`;
  }
  return `${safePrefix}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeSafeId(rawId, fallbackPrefix = 'id_') {
  const str = String(rawId ?? '').trim();
  if (/^[a-zA-Z0-9_.:-]{1,80}$/.test(str)) {
    return str;
  }
  const cleaned = str.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 64);
  return cleaned.length >= 2 ? cleaned : generateId(fallbackPrefix);
}

export function isInternalSyntheticEmail(email) {
  return Boolean(email && String(email).toLowerCase().endsWith(USERNAME_INTERNAL_DOMAIN));
}

export function isValidRealEmail(email) {
  const s = String(email || '').trim().toLowerCase();
  if (!s || isInternalSyntheticEmail(s)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

// Mapa reverso Windows-1252 (0x80..0x9F) para recuperar bytes originais quando UTF-8 foi lido como Latin1/CP1252
const CP1252_UNICODE_TO_BYTE = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
  0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
  0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
  0x017E: 0x9E, 0x0178: 0x9F
};

export function repairMojibakeUTF8(inputStr) {
  const str = String(inputStr ?? '');
  if (!str || (!str.includes('Ã') && !str.includes('Â') && !str.includes('â€'))) {
    return str;
  }
  try {
    const bytes = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      const cp = str.charCodeAt(i);
      if (cp <= 0xFF) {
        bytes[i] = cp;
      } else if (CP1252_UNICODE_TO_BYTE[cp] !== undefined) {
        bytes[i] = CP1252_UNICODE_TO_BYTE[cp];
      } else {
        return str;
      }
    }
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return decoded || str;
  } catch {
    return str;
  }
}

export function decodeOFXEntities(rawStr) {
  const s = String(rawStr ?? '');
  if (!s.includes('&')) return s;
  return s
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return isFinite(code) && code > 0 ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return isFinite(code) && code > 0 ? String.fromCodePoint(code) : _;
    });
}

export function decodeOFXArrayBuffer(arrayBuffer) {
  const uint8 = new Uint8Array(arrayBuffer || new ArrayBuffer(0));
  if (uint8.length === 0) return '';

  // Remove BOM UTF-8 se presente
  const hasUtf8Bom = uint8.length >= 3 && uint8[0] === 0xEF && uint8[1] === 0xBB && uint8[2] === 0xBF;
  const payload = hasUtf8Bom ? uint8.subarray(3) : uint8;

  // Inspeciona cabeçalho ASCII inicial para ver dicas de CHARSET/ENCODING
  let headerAscii = '';
  const maxHead = Math.min(payload.length, 1600);
  for (let i = 0; i < maxHead; i++) {
    headerAscii += String.fromCharCode(payload[i] & 0x7F);
  }
  const declaresUtf8 =
    hasUtf8Bom ||
    /ENCODING\s*:\s*UTF-?8/i.test(headerAscii) ||
    /CHARSET\s*:\s*(?:UTF-?8|65001)/i.test(headerAscii) ||
    /encoding\s*=\s*["']UTF-?8["']/i.test(headerAscii);

  // 1) Tenta sempre UTF-8 estrito primeiro (muitos bancos como Nubank exportam OFX em UTF-8 mesmo com cabeçalho SGML antigo!)
  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true }).decode(payload);
    return repairMojibakeUTF8(strictUtf8);
  } catch {
    // Se falhou em UTF-8 estrito, o arquivo contém bytes acentuados single-byte (Windows-1252 / ISO-8859-1)
  }

  if (declaresUtf8) {
    try {
      return repairMojibakeUTF8(new TextDecoder('utf-8').decode(payload));
    } catch (ignore) {}
  }

  // 2) Fallback para Windows-1252 / ISO-8859-1 (bancos tradicionais como BB, Itaú, Bradesco, Caixa)
  try {
    return new TextDecoder('windows-1252').decode(payload);
  } catch {
    return new TextDecoder('iso-8859-1').decode(payload);
  }
}

export function getTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function formatBRL(val) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0);
}

export function formatPct(val, dec = 1) {
  return `${(Number(val) || 0).toFixed(dec).replace('.', ',')}%`;
}

export function addMonthsToYM(ym, count) {
  const [y, m] = (ym || '2027-01').split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + count, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function buildDueDateFromStart(startDateISO, monthOffset) {
  const parts = (startDateISO || '2027-01-10').split('-').map(Number);
  const y = parts[0] || 2027;
  const m = parts[1] || 1;
  const day = parts[2] || 10;
  const targetYM = addMonthsToYM(`${y}-${String(m).padStart(2, '0')}`, monthOffset);
  const [ty, tm] = targetYM.split('-').map(Number);
  const maxDayInMonth = new Date(ty, tm, 0).getDate();
  const clampedDay = Math.min(day, maxDayInMonth);
  return {
    ym: targetYM,
    dueDate: `${targetYM}-${String(clampedDay).padStart(2, '0')}`
  };
}

export function formatYMShort(ym) {
  if (!ym) return '—';
  const [y, m] = ym.split('-').map(Number);
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return `${names[(m || 1) - 1]}/${y}`;
}

export function formatYMCompact(ym) {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return `${names[(m || 1) - 1]}/${String(y).slice(-2)}`;
}

export function formatDateBR(iso) {
  if (!iso) return '—';
  const p = String(iso).split('-');
  if (p.length !== 3) return iso;
  return `${p[2]}/${p[1]}/${p[0]}`;
}

export function formatDateTimeBR(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export function diffDaysISO(dateA, dateB) {
  if (!dateA || !dateB) return null;
  const [y1, m1, d1] = dateA.split('-').map(Number);
  const [y2, m2, d2] = dateB.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getInitials(name) {
  const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function cleanPhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) return '55' + digits;
  return digits;
}

export function calculateImplicitRate(principal, pmt, n) {
  const pv = Number(principal) || 0;
  const payment = Number(pmt) || 0;
  const count = Number(n) || 0;
  if (pv <= 0 || payment <= 0 || count <= 0) return 0;
  if (Math.abs(payment * count - pv) < 0.01) return 0;
  if (payment * count < pv) return 0;

  let low = 1e-8;
  let high = 2.0;
  for (let iter = 0; iter < 70; iter++) {
    const mid = (low + high) / 2;
    const calcPmt = (pv * mid) / (1 - Math.pow(1 + mid, -count));
    if (calcPmt > payment) high = mid;
    else low = mid;
  }

  let r = (low + high) / 2;
  for (let k = 0; k < 12; k++) {
    const powNeg = Math.pow(1 + r, -count);
    const denom = 1 - powNeg;
    if (Math.abs(denom) < 1e-12) break;
    const f = (pv * r) / denom - payment;
    const df = (pv * denom - pv * r * count * Math.pow(1 + r, -count - 1)) / (denom * denom);
    if (Math.abs(df) < 1e-12) break;
    const nextR = r - f / df;
    if (nextR <= 0 || !isFinite(nextR)) break;
    if (Math.abs(nextR - r) < 1e-11) {
      r = nextR;
      break;
    }
    r = nextR;
  }
  return r * 100;
}

export function calculatePricePMT(pv, ratePct, n) {
  const P = Number(pv) || 0;
  const count = Number(n) || 0;
  const i = (Number(ratePct) || 0) / 100;
  if (P <= 0 || count <= 0) return 0;
  if (i <= 0) return P / count;
  const factor = Math.pow(1 + i, count);
  return (P * (i * factor)) / (factor - 1);
}

export function calculatePricePV(pmt, ratePct, n) {
  const A = Number(pmt) || 0;
  const count = Number(n) || 0;
  const i = (Number(ratePct) || 0) / 100;
  if (A <= 0 || count <= 0) return 0;
  if (i <= 0) return A * count;
  return (A * (1 - Math.pow(1 + i, -count))) / i;
}

export function calculatePriceN(pv, pmt, ratePct) {
  const P = Number(pv) || 0;
  const A = Number(pmt) || 0;
  const i = (Number(ratePct) || 0) / 100;
  if (P <= 0 || A <= 0) return 0;
  if (i <= 0) return Math.max(1, Math.round(P / A));
  if (A <= P * i) return 0;
  const nExact = -Math.log(1 - (P * i) / A) / Math.log(1 + i);
  return isFinite(nExact) && nExact > 0 ? Math.max(1, Math.min(240, Math.round(nExact))) : 0;
}

export function round2(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function sanitizeMoney(val, opts = {}) {
  const minVal = typeof opts.min === 'number' && Number.isFinite(opts.min) ? opts.min : 0;
  const maxVal = typeof opts.max === 'number' && Number.isFinite(opts.max) ? opts.max : 999999999.99;
  if (typeof val === 'boolean' || val === null || val === undefined || val === '') {
    return { ok: false, value: 0, reason: 'EMPTY' };
  }
  let num;
  if (typeof val === 'number') {
    num = val;
  } else {
    const raw = String(val).trim().replace(/\s+/g, '');
    if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(raw)) {
      num = Number(raw.replace(/\./g, '').replace(',', '.'));
    } else if (/^-?\d{1,3}(,\d{3})*(\.\d+)?$/.test(raw)) {
      num = Number(raw.replace(/,/g, ''));
    } else {
      num = Number(raw.replace(',', '.'));
    }
  }
  if (!Number.isFinite(num)) {
    return { ok: false, value: 0, reason: 'NON_FINITE' };
  }
  const rounded = round2(num);
  if (rounded < minVal) {
    return { ok: false, value: rounded, reason: 'BELOW_MIN' };
  }
  if (rounded > maxVal) {
    return { ok: false, value: rounded, reason: 'ABOVE_MAX' };
  }
  return { ok: true, value: rounded, reason: '' };
}

export function isValidCalendarISO(isoStr) {
  const s = String(isoStr || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || y > 2199 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, mo - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === mo - 1 &&
    check.getUTCDate() === d
  );
}

export function parseOFXAmountSafe(rawAmtStr) {
  const s = String(rawAmtStr || '').trim().replace(/\s+/g, '');
  if (!s) return NaN;
  let normalized = s;
  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  if (hasDot && hasComma) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      normalized = s.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Se houver múltiplas vírgulas, trata as anteriores como milhar e a última como decimal
    const parts = s.split(',');
    if (parts.length > 2) {
      const dec = parts.pop();
      normalized = parts.join('') + '.' + dec;
    } else {
      normalized = s.replace(',', '.');
    }
  } else if (hasDot) {
    const parts = s.split('.');
    // Ex.: "1.234.56" -> milhar + decimal; "1.234.567" -> milhar inteiro
    if (parts.length > 2) {
      const last = parts.pop();
      const prevJoined = parts.join('');
      if (last.length === 3 && /^\d+$/.test(prevJoined)) {
        normalized = prevJoined + last;
      } else {
        normalized = prevJoined + '.' + last;
      }
    }
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function escapeCSVCell(val) {
  let str = String(val ?? '');
  // Previne CSV Formula Injection (=, +, -, @, TAB, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function normalizeUsernameSlug(rawInput) {
  return String(rawInput || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '');
}

export function usernameToFirebaseEmail(rawInput) {
  const trimmed = String(rawInput || '').trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  const slug = normalizeUsernameSlug(trimmed).replace(/[^a-z0-9._-]/g, '');
  if (slug.length < 3) return '';
  return `${slug}${USERNAME_INTERNAL_DOMAIN}`;
}

export function extractDisplayUsername(rawInput, fallbackEmail = '') {
  const clean = String(rawInput || '').trim();
  if (clean && !clean.endsWith(USERNAME_INTERNAL_DOMAIN)) return clean;
  if (fallbackEmail && fallbackEmail.endsWith(USERNAME_INTERNAL_DOMAIN)) {
    return fallbackEmail.slice(0, -USERNAME_INTERNAL_DOMAIN.length);
  }
  if (fallbackEmail && fallbackEmail.includes('@')) {
    return fallbackEmail.split('@')[0];
  }
  return clean || 'Usuário';
}

export function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function deriveAesGcmKey(password, saltBytes, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedVaultEnvelope(obj) {
  return Boolean(obj && typeof obj === 'object' && obj.encryptedVault === true && obj.ct && obj.iv && obj.salt);
}

export function pdfSafeText(str) {
  return String(str ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/⇄|↔/g, '<->')
    .replace(/€|\u20AC/g, 'EUR ')
    .replace(/[—–]/g, '-')
    .replace(/•/g, '|')
    .replace(/✓|✔/g, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
