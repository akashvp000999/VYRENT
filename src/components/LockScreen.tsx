import { useCallback, useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import logoImg from '../assets/logo.png';
import {
  applyFailedAttempt,
  clearFailedAttempts,
  getLockoutRemainingSeconds,
  MAX_FAILED_ATTEMPTS,
  verifyBiometricCredential,
  verifyPin,
  type SecurityConfig,
} from '../utils/security';

interface LockScreenProps {
  config: SecurityConfig;
  onConfigChange: (next: SecurityConfig) => void;
  onUnlock: () => void;
}

export function LockScreen({
  config,
  onConfigChange,
  onUnlock,
}: LockScreenProps) {
  const [entered, setEntered] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [remainingSec, setRemainingSec] = useState(() =>
    getLockoutRemainingSeconds(config.lockoutUntil)
  );

  useEffect(() => {
    const sync = () => {
      const rem = getLockoutRemainingSeconds(config.lockoutUntil);
      setRemainingSec(rem);
      if (rem === 0 && config.lockoutUntil) {
        onConfigChange({ ...config, lockoutUntil: null });
      }
    };
    sync();
    if (!config.lockoutUntil) return;
    const id = window.setInterval(sync, 500);
    return () => window.clearInterval(id);
  }, [config, onConfigChange]);

  const handleBiometric = useCallback(async () => {
    if (!config.biometricEnabled || !config.biometricCredentialId) return;
    setError(null);
    setChecking(true);
    const result = await verifyBiometricCredential(config.biometricCredentialId);
    setChecking(false);
    if (result.ok) {
      onConfigChange(clearFailedAttempts(config));
      onUnlock();
    } else if (result.error) {
      setError(result.error);
    }
  }, [config, onConfigChange, onUnlock]);

  const submitPin = useCallback(
    async (pin: string) => {
      if (getLockoutRemainingSeconds(config.lockoutUntil) > 0) return;
      setChecking(true);
      setError(null);
      const valid = await verifyPin(pin, config);
      setChecking(false);
      if (valid) {
        onConfigChange(clearFailedAttempts(config));
        setEntered('');
        onUnlock();
      } else {
        const next = applyFailedAttempt(config);
        onConfigChange(next);
        setEntered('');
        const lockoutSec = getLockoutRemainingSeconds(next.lockoutUntil);
        if (lockoutSec > 0) {
          setRemainingSec(lockoutSec);
          setError(`Too many attempts. Try again in ${lockoutSec}s.`);
        } else {
          const left = MAX_FAILED_ATTEMPTS - next.failedAttempts;
          setError(`Incorrect PIN · ${left} attempt${left === 1 ? '' : 's'} left`);
        }
      }
    },
    [config, onConfigChange, onUnlock]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (checking || remainingSec > 0 || entered.length >= config.pinLength) {
        return;
      }
      setError(null);
      const next = entered + digit;
      setEntered(next);
      if (next.length === config.pinLength) {
        void submitPin(next);
      }
    },
    [checking, config.pinLength, entered, remainingSec, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (checking || remainingSec > 0) return;
    setEntered((prev) => prev.slice(0, -1));
  }, [checking, remainingSec]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleDigit]);

  const lockedOut = remainingSec > 0;
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      data-testid="lock-screen"
      className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-6 py-10 select-none"
    >
      <div className="w-full max-w-xs flex flex-col items-center">
        <div className="relative">
          <img
            src={logoImg}
            alt="VYRENT logo"
            className="w-16 h-16 rounded-2xl object-cover border border-[#242424]"
          />
          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white text-black flex items-center justify-center">
            <Lock className="w-3.5 h-3.5" />
          </span>
        </div>

        <h1 className="text-xl font-bold mt-4">VYRENT Locked</h1>
        <p className="text-sm text-[#8E8E93] mt-1 text-center">
          {lockedOut
            ? `Try again in ${remainingSec} seconds`
            : `Enter your ${config.pinLength}-digit PIN`}
        </p>

        {/* PIN Dots */}
        <div
          aria-label={`PIN progress: ${entered.length} of ${config.pinLength} digits`}
          className="flex items-center gap-3.5 mt-7"
        >
          {Array.from({ length: config.pinLength }).map((_, i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full border transition-all ${
                i < entered.length
                  ? 'bg-white border-white scale-110'
                  : 'bg-transparent border-[#48484A]'
              }`}
            />
          ))}
        </div>

        <div className="h-6 mt-3 flex items-center justify-center">
          {error && (
            <p role="alert" className="text-xs text-[#FF453A] text-center">
              {error}
            </p>
          )}
        </div>

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-x-5 gap-y-4 mt-4 w-full max-w-[260px] place-items-center">
          {digits.map((d) => (
            <button
              key={d}
              type="button"
              disabled={lockedOut || checking}
              onClick={() => handleDigit(d)}
              className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-2xl font-semibold text-white hover:bg-[#1C1C1E] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
            >
              {d}
            </button>
          ))}

          {config.biometricEnabled ? (
            <button
              type="button"
              disabled={checking}
              onClick={() => void handleBiometric()}
              aria-label="Unlock with biometrics"
              className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-white flex items-center justify-center hover:bg-[#1C1C1E] active:scale-95 transition-all cursor-pointer"
            >
              <Fingerprint className="w-7 h-7" />
            </button>
          ) : (
            <div aria-hidden="true" className="w-[72px] h-[72px]" />
          )}

          <button
            type="button"
            disabled={lockedOut || checking}
            onClick={() => handleDigit('0')}
            className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-2xl font-semibold text-white hover:bg-[#1C1C1E] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
          >
            0
          </button>

          <button
            type="button"
            disabled={lockedOut || checking || entered.length === 0}
            onClick={handleBackspace}
            aria-label="Backspace"
            className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-[#D1D1D6] flex items-center justify-center hover:bg-[#1C1C1E] active:scale-95 transition-all disabled:opacity-30 cursor-pointer"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
