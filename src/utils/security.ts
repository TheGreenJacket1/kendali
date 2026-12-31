const MAX_JSON_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_JSON_TYPES = new Set(['application/json', 'text/json', '']);
const AUTH_ATTEMPT_KEY = 'kendali.auth.attempts.v1';

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function validateJsonBackupFile(file: File): { ok: true } | { ok: false; message: string } {
  if (file.size <= 0) {
    return { ok: false, message: 'File JSON kosong.' };
  }
  if (file.size > MAX_JSON_UPLOAD_BYTES) {
    return { ok: false, message: 'Ukuran file melebihi batas 5 MB.' };
  }
  const hasJsonExt = file.name.toLowerCase().endsWith('.json');
  if (!ALLOWED_JSON_TYPES.has(file.type) || !hasJsonExt) {
    return { ok: false, message: 'Hanya file cadangan berekstensi .json yang diizinkan.' };
  }
  return { ok: true };
}

function readAttemptRecord(): AttemptRecord {
  try {
    const raw = sessionStorage.getItem(AUTH_ATTEMPT_KEY);
    if (!raw) return { count: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<AttemptRecord>;
    return {
      count: typeof parsed.count === 'number' && parsed.count >= 0 ? parsed.count : 0,
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0,
    };
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

function writeAttemptRecord(record: AttemptRecord): void {
  try {
    sessionStorage.setItem(AUTH_ATTEMPT_KEY, JSON.stringify(record));
  } catch {
    return;
  }
}

export function getAuthLockRemainingMs(): number {
  const rec = readAttemptRecord();
  const remaining = rec.lockedUntil - Date.now();
  return remaining > 0 ? remaining : 0;
}

export function recordAuthFailure(): number {
  const rec = readAttemptRecord();
  const nextCount = rec.count + 1;
  let lockMs = 0;
  if (nextCount >= 5) {
    lockMs = Math.min(300_000, 15_000 * 2 ** (nextCount - 5));
  }
  writeAttemptRecord({
    count: nextCount,
    lockedUntil: lockMs > 0 ? Date.now() + lockMs : 0,
  });
  return lockMs;
}

export function clearAuthFailures(): void {
  try {
    sessionStorage.removeItem(AUTH_ATTEMPT_KEY);
  } catch {
    return;
  }
}

export function sanitizePlainText(input: string, maxLength = 2000): string {
  let out = '';
  for (let i = 0; i < input.length && out.length < maxLength; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 0 || (code >= 1 && code <= 8) || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127) {
      continue;
    }
    out += input[i];
  }
  return out.trim();
}
