import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFailedAttempt,
  AUTO_LOCK_OPTIONS,
  base64UrlToBytes,
  bytesToBase64Url,
  clearFailedAttempts,
  constantTimeEqual,
  DEFAULT_SECURITY_CONFIG,
  derivePinHash,
  generateSalt,
  getAutoLockLabel,
  getLockoutRemainingSeconds,
  isBiometricPromptActive,
  isSafeHttpUrl,
  isValidPinFormat,
  MAX_FAILED_ATTEMPTS,
  normalizeAutoLockDelay,
  setBiometricPromptActive,
  shouldLockOnInitialOpen,
  shouldLockOnResume,
  verifyPin,
} from './security';

test('auto-lock timer options cover Immediately, 1 min, 3 min, and 5 min', () => {
  assert.deepEqual(
    AUTO_LOCK_OPTIONS.map((o) => o.value),
    [0, 60_000, 180_000, 300_000]
  );
  assert.equal(getAutoLockLabel(0), 'Immediately');
  assert.equal(getAutoLockLabel(60_000), 'After 1 min');
  assert.equal(getAutoLockLabel(180_000), 'After 3 min');
  assert.equal(getAutoLockLabel(300_000), 'After 5 min');
  assert.equal(normalizeAutoLockDelay(999), 0);
  assert.equal(normalizeAutoLockDelay(180_000), 180_000);
});

test('shouldLockOnResume respects Immediately, 1 min, 3 min, and 5 min delays', () => {
  const base = 1_000_000;

  // PIN disabled never locks
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: false, autoLockDelayMs: 0, lastBackgroundAt: base },
      base + 999_999
    ),
    false
  );

  // Immediately locks as soon as you leave and return
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 0, lastBackgroundAt: base },
      base + 50
    ),
    true
  );

  // 1 min timer stays unlocked at 59s, locks at 60s
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 60_000, lastBackgroundAt: base },
      base + 59_000
    ),
    false
  );
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 60_000, lastBackgroundAt: base },
      base + 60_000
    ),
    true
  );

  // 3 min timer stays unlocked at 2m59s, locks at 3m
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 180_000, lastBackgroundAt: base },
      base + 179_000
    ),
    false
  );
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 180_000, lastBackgroundAt: base },
      base + 180_000
    ),
    true
  );

  // 5 min timer locks only after 5m
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 300_000, lastBackgroundAt: base },
      base + 299_000
    ),
    false
  );
  assert.equal(
    shouldLockOnResume(
      { pinEnabled: true, autoLockDelayMs: 300_000, lastBackgroundAt: base },
      base + 300_000
    ),
    true
  );

  // Initial open locks when background timestamp is missing
  assert.equal(
    shouldLockOnInitialOpen(
      { pinEnabled: true, autoLockDelayMs: 300_000, lastBackgroundAt: null },
      base
    ),
    true
  );
});

test('base64url roundtrip works reliably', () => {
  const input = new Uint8Array([0, 1, 254, 255, 42, 99]);
  const encoded = bytesToBase64Url(input);
  assert.ok(!encoded.includes('+'));
  assert.ok(!encoded.includes('/'));
  assert.ok(!encoded.includes('='));
  assert.deepEqual(Array.from(base64UrlToBytes(encoded)), Array.from(input));
});

test('constantTimeEqual compares strings accurately', () => {
  assert.equal(constantTimeEqual('abc123', 'abc123'), true);
  assert.equal(constantTimeEqual('abc123', 'abc124'), false);
  assert.equal(constantTimeEqual('abc', 'abcd'), false);
});

test('PIN format validation accepts only digits of required length', () => {
  assert.equal(isValidPinFormat('1234', 4), true);
  assert.equal(isValidPinFormat('12a4', 4), false);
  assert.equal(isValidPinFormat('123', 4), false);
  assert.equal(isValidPinFormat('123456', 6), true);
});

test('salted PBKDF2 PIN hash verifies correct PIN and rejects wrong PIN', async () => {
  const salt = generateSalt();
  const hash = await derivePinHash('4829', salt);
  assert.notEqual(hash, '4829');

  const ok = await verifyPin('4829', { pinHash: hash, pinSalt: salt });
  const bad = await verifyPin('0000', { pinHash: hash, pinSalt: salt });
  assert.equal(ok, true);
  assert.equal(bad, false);

  const salt2 = generateSalt();
  const hash2 = await derivePinHash('4829', salt2);
  assert.notEqual(hash, hash2);
});

test('failed attempts trigger temporary cooldown lockout', () => {
  let state = { ...DEFAULT_SECURITY_CONFIG, pinEnabled: true };
  const now = 1_000_000;

  for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i++) {
    state = applyFailedAttempt(state, now);
    assert.equal(state.lockoutUntil, null);
  }

  state = applyFailedAttempt(state, now);
  assert.ok(state.lockoutUntil && state.lockoutUntil > now);
  assert.equal(getLockoutRemainingSeconds(state.lockoutUntil, now), 30);
  assert.equal(getLockoutRemainingSeconds(state.lockoutUntil, now + 31_000), 0);

  const reset = clearFailedAttempts(state);
  assert.equal(reset.failedAttempts, 0);
  assert.equal(reset.lockoutUntil, null);
});

test('isSafeHttpUrl allows http/https and blocks dangerous schemes', () => {
  assert.equal(isSafeHttpUrl('https://example.com'), true);
  assert.equal(isSafeHttpUrl('http://example.com/path'), true);
  assert.equal(isSafeHttpUrl('example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl(''), false);
});

test('biometric prompt guard stays active during dialog and short grace period', () => {
  const t0 = 5_000_000;
  setBiometricPromptActive(true, t0);
  assert.equal(isBiometricPromptActive(t0), true);
  assert.equal(isBiometricPromptActive(t0 + 10_000), true);

  setBiometricPromptActive(false, t0);
  assert.equal(isBiometricPromptActive(t0 + 100), true);
  assert.equal(isBiometricPromptActive(t0 + 601), false);
});

