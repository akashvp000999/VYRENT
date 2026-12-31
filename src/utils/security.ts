export type AutoLockDelayMs = 0 | 60_000 | 180_000 | 300_000;

export const AUTO_LOCK_OPTIONS: Array<{
  label: string;
  shortLabel: string;
  value: AutoLockDelayMs;
}> = [
  { label: 'Immediately', shortLabel: 'Immediately', value: 0 },
  { label: 'After 1 min', shortLabel: '1 min', value: 60_000 },
  { label: 'After 3 min', shortLabel: '3 min', value: 180_000 },
  { label: 'After 5 min', shortLabel: '5 min', value: 300_000 },
];

export interface SecurityConfig {
  pinEnabled: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  pinLength: 4 | 6;
  biometricEnabled: boolean;
  biometricCredentialId: string | null;
  autoLockDelayMs: AutoLockDelayMs;
  lastBackgroundAt: number | null;
  failedAttempts: number;
  lockoutUntil: number | null;
}

export const SECURITY_KEY = 'data_vault_security_v1';
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;
const PBKDF2_ITERATIONS = 100_000;

export const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  pinEnabled: false,
  pinHash: null,
  pinSalt: null,
  pinLength: 4,
  biometricEnabled: false,
  biometricCredentialId: null,
  autoLockDelayMs: 0,
  lastBackgroundAt: null,
  failedAttempts: 0,
  lockoutUntil: null,
};

export function normalizeAutoLockDelay(raw: unknown): AutoLockDelayMs {
  if (raw === 60_000 || raw === 180_000 || raw === 300_000 || raw === 0) {
    return raw;
  }
  return 0;
}

export function getAutoLockLabel(delayMs: AutoLockDelayMs): string {
  const match = AUTO_LOCK_OPTIONS.find((opt) => opt.value === delayMs);
  return match ? match.label : 'Immediately';
}

export function shouldLockOnResume(
  config: Pick<
    SecurityConfig,
    'pinEnabled' | 'autoLockDelayMs' | 'lastBackgroundAt'
  >,
  nowMs = Date.now()
): boolean {
  if (!config.pinEnabled) return false;
  if (config.autoLockDelayMs === 0) return true;
  if (config.lastBackgroundAt === null) return true;
  return nowMs - config.lastBackgroundAt >= config.autoLockDelayMs;
}

export function shouldLockOnInitialOpen(
  config: Pick<
    SecurityConfig,
    'pinEnabled' | 'autoLockDelayMs' | 'lastBackgroundAt'
  >,
  nowMs = Date.now()
): boolean {
  if (!config.pinEnabled) return false;
  if (config.autoLockDelayMs === 0) return true;
  if (config.lastBackgroundAt === null) return true;
  return nowMs - config.lastBackgroundAt >= config.autoLockDelayMs;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidPinFormat(pin: string, length: 4 | 6 = 4): boolean {
  return /^\d+$/.test(pin) && pin.length === length;
}

export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(
      trimmed.includes('://') ? trimmed : `https://${trimmed}`
    );
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function generateSalt(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function derivePinHash(
  pin: string,
  saltBase64Url: string
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = base64UrlToBytes(saltBase64Url);
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToBase64Url(new Uint8Array(bits));
}

export async function verifyPin(
  pin: string,
  config: Pick<SecurityConfig, 'pinHash' | 'pinSalt'>
): Promise<boolean> {
  if (!config.pinHash || !config.pinSalt) return false;
  const candidate = await derivePinHash(pin, config.pinSalt);
  return constantTimeEqual(candidate, config.pinHash);
}

export function getLockoutRemainingSeconds(
  lockoutUntil: number | null,
  nowMs = Date.now()
): number {
  if (!lockoutUntil || lockoutUntil <= nowMs) return 0;
  return Math.ceil((lockoutUntil - nowMs) / 1000);
}

export function applyFailedAttempt(
  config: SecurityConfig,
  nowMs = Date.now()
): SecurityConfig {
  const nextAttempts = config.failedAttempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      ...config,
      failedAttempts: 0,
      lockoutUntil: nowMs + LOCKOUT_DURATION_MS,
    };
  }
  return {
    ...config,
    failedAttempts: nextAttempts,
  };
}

export function clearFailedAttempts(config: SecurityConfig): SecurityConfig {
  return {
    ...config,
    failedAttempts: 0,
    lockoutUntil: null,
  };
}

export function loadSecurityConfig(): SecurityConfig {
  try {
    const raw = localStorage.getItem(SECURITY_KEY);
    if (!raw) return DEFAULT_SECURITY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SecurityConfig>;
    return {
      pinEnabled: Boolean(parsed.pinEnabled && parsed.pinHash && parsed.pinSalt),
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : null,
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : null,
      pinLength: parsed.pinLength === 6 ? 6 : 4,
      biometricEnabled: Boolean(
        parsed.biometricEnabled && parsed.biometricCredentialId
      ),
      biometricCredentialId:
        typeof parsed.biometricCredentialId === 'string'
          ? parsed.biometricCredentialId
          : null,
      autoLockDelayMs: normalizeAutoLockDelay(parsed.autoLockDelayMs),
      lastBackgroundAt:
        typeof parsed.lastBackgroundAt === 'number'
          ? parsed.lastBackgroundAt
          : null,
      failedAttempts:
        typeof parsed.failedAttempts === 'number' && parsed.failedAttempts >= 0
          ? parsed.failedAttempts
          : 0,
      lockoutUntil:
        typeof parsed.lockoutUntil === 'number' ? parsed.lockoutUntil : null,
    };
  } catch {
    return DEFAULT_SECURITY_CONFIG;
  }
}

export function saveSecurityConfig(config: SecurityConfig): void {
  try {
    localStorage.setItem(SECURITY_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota issues
  }
}

export function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

let biometricPromptActive = false;
let biometricPromptGraceUntil = 0;
const BIOMETRIC_BLUR_GRACE_MS = 600;

export function setBiometricPromptActive(active: boolean, nowMs = Date.now()): void {
  biometricPromptActive = active;
  if (!active) {
    biometricPromptGraceUntil = nowMs + BIOMETRIC_BLUR_GRACE_MS;
  }
}

export function isBiometricPromptActive(nowMs = Date.now()): boolean {
  return biometricPromptActive || nowMs < biometricPromptGraceUntil;
}

export async function isBiometricSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.isSecureContext ||
    typeof window.PublicKeyCredential === 'undefined' ||
    typeof navigator.credentials?.create !== 'function' ||
    typeof navigator.credentials?.get !== 'function'
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(): Promise<{
  ok: boolean;
  credentialId?: string;
  error?: string;
  blockedInFrame?: boolean;
}> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      ok: false,
      error:
        'Biometrics are unavailable on this browser. Your PIN lock works everywhere.',
    };
  }

  setBiometricPromptActive(true);
  try {
    const challenge = new Uint8Array(32);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(challenge);
    crypto.getRandomValues(userId);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as BufferSource,
        rp: {
          name: 'VYRENT',
        },
        user: {
          id: userId as BufferSource,
          name: 'vault-owner',
          displayName: 'VYRENT Owner',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Biometric setup was cancelled.' };
    }

    return {
      ok: true,
      credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    };
  } catch (err) {
    const blocked =
      isEmbeddedFrame() ||
      (err instanceof DOMException &&
        (err.name === 'SecurityError' || err.name === 'NotAllowedError'));
    return {
      ok: false,
      blockedInFrame: blocked && isEmbeddedFrame(),
      error:
        blocked && isEmbeddedFrame()
          ? 'Blocked inside this preview frame. Open the app directly in its own browser tab to enable biometrics.'
          : 'Biometric setup was cancelled. Your PIN lock is still active.',
    };
  } finally {
    setBiometricPromptActive(false);
  }
}

export async function verifyBiometricCredential(
  credentialIdBase64Url: string
): Promise<{ ok: boolean; error?: string }> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      ok: false,
      error: 'Biometrics unavailable here. Enter your PIN.',
    };
  }

  setBiometricPromptActive(true);
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const credId = base64UrlToBytes(credentialIdBase64Url);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge as BufferSource,
        allowCredentials: [
          {
            id: credId as BufferSource,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });

    if (!assertion) {
      return { ok: false, error: 'Verification cancelled.' };
    }
    return { ok: true };
  } catch (err) {
    const msg =
      isEmbeddedFrame() &&
      err instanceof DOMException &&
      (err.name === 'SecurityError' || err.name === 'NotAllowedError')
        ? 'Blocked inside preview frame. Enter your PIN.'
        : 'Biometric check cancelled. Enter your PIN.';
    return { ok: false, error: msg };
  } finally {
    setBiometricPromptActive(false);
  }
}
