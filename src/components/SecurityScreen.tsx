import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Delete,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  ShieldOff,
  X,
} from 'lucide-react';
import {
  AUTO_LOCK_OPTIONS,
  derivePinHash,
  generateSalt,
  getAutoLockLabel,
  isBiometricSupported,
  isEmbeddedFrame,
  registerBiometricCredential,
  verifyPin,
  type AutoLockDelayMs,
  type SecurityConfig,
} from '../utils/security';

interface SecurityScreenProps {
  config: SecurityConfig;
  onConfigChange: (next: SecurityConfig) => void;
  onLockNow: () => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

type PinFlow = 'setup' | 'change' | 'disable' | null;

export function SecurityScreen({
  config,
  onConfigChange,
  onLockNow,
  onBack,
  onToast,
}: SecurityScreenProps) {
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioMessage, setBioMessage] = useState<string | null>(null);
  const [pinFlow, setPinFlow] = useState<PinFlow>(null);
  const [step, setStep] = useState<'current' | 'new' | 'confirm'>('new');
  const [pinLength, setPinLength] = useState<4 | 6>(config.pinLength);
  const [entered, setEntered] = useState('');
  const [draftNewPin, setDraftNewPin] = useState('');
  const [flowError, setFlowError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const embedded = isEmbeddedFrame();

  useEffect(() => {
    void isBiometricSupported().then(setBioSupported);
  }, []);

  const openFlow = (flow: PinFlow) => {
    setPinFlow(flow);
    setPinLength(config.pinLength);
    setEntered('');
    setDraftNewPin('');
    setFlowError(null);
    setStep(flow === 'setup' ? 'new' : 'current');
  };

  const closeFlow = () => {
    setPinFlow(null);
    setEntered('');
    setDraftNewPin('');
    setFlowError(null);
  };

  const targetLength = step === 'current' ? config.pinLength : pinLength;

  const completeStep = useCallback(
    async (value: string) => {
      setFlowError(null);

      if (step === 'current') {
        setBusy(true);
        const ok = await verifyPin(value, config);
        setBusy(false);
        setEntered('');
        if (!ok) {
          setFlowError('Incorrect current PIN. Try again.');
          return;
        }
        if (pinFlow === 'disable') {
          onConfigChange({
            ...config,
            pinEnabled: false,
            pinHash: null,
            pinSalt: null,
            biometricEnabled: false,
            biometricCredentialId: null,
            lastBackgroundAt: null,
            failedAttempts: 0,
            lockoutUntil: null,
          });
          closeFlow();
          onToast('App lock turned off');
          return;
        }
        setStep('new');
        return;
      }

      if (step === 'new') {
        setDraftNewPin(value);
        setEntered('');
        setStep('confirm');
        return;
      }

      if (value !== draftNewPin) {
        setEntered('');
        setFlowError('PINs did not match. Try again.');
        return;
      }

      setBusy(true);
      const salt = generateSalt();
      const hash = await derivePinHash(value, salt);
      setBusy(false);

      onConfigChange({
        ...config,
        pinEnabled: true,
        pinHash: hash,
        pinSalt: salt,
        pinLength,
        lastBackgroundAt: null,
        failedAttempts: 0,
        lockoutUntil: null,
      });
      closeFlow();
      onToast(pinFlow === 'change' ? 'PIN updated' : 'PIN lock enabled');
    },
    [config, draftNewPin, onConfigChange, onToast, pinFlow, pinLength, step]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (!pinFlow || busy || entered.length >= targetLength) return;
      setFlowError(null);
      const next = entered + digit;
      setEntered(next);
      if (next.length === targetLength) {
        void completeStep(next);
      }
    },
    [busy, completeStep, entered, pinFlow, targetLength]
  );

  const handleBackspace = useCallback(() => {
    if (!pinFlow || busy) return;
    setEntered((prev) => prev.slice(0, -1));
  }, [busy, pinFlow]);

  useEffect(() => {
    if (!pinFlow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        closeFlow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleDigit, pinFlow]);

  const handleSelectTimer = (value: AutoLockDelayMs) => {
    onConfigChange({
      ...config,
      autoLockDelayMs: value,
      lastBackgroundAt: null,
    });
    onToast(`Auto-lock set to ${getAutoLockLabel(value).toLowerCase()}`);
  };

  const handleToggleBiometric = async () => {
    setBioMessage(null);
    if (!config.pinEnabled) {
      onToast('Set a PIN first as your backup unlock');
      openFlow('setup');
      return;
    }

    if (config.biometricEnabled) {
      onConfigChange({
        ...config,
        biometricEnabled: false,
        biometricCredentialId: null,
      });
      onToast('Biometric unlock turned off');
      return;
    }

    setBusy(true);
    const result = await registerBiometricCredential();
    setBusy(false);
    if (result.ok && result.credentialId) {
      onConfigChange({
        ...config,
        biometricEnabled: true,
        biometricCredentialId: result.credentialId,
      });
      onToast('Biometric unlock enabled');
    } else if (result.error) {
      setBioMessage(result.error);
    }
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-lg mx-auto px-4 pb-10">
        <header className="h-14 flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] font-bold">App Lock</h1>
        </header>

        <div className="mt-1 space-y-4">
          {/* Status Card */}
          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#1A1A1A] border border-[#2C2C2E] flex items-center justify-center shrink-0">
              {config.pinEnabled ? (
                <ShieldCheck className="w-6 h-6 text-white" />
              ) : (
                <ShieldOff className="w-6 h-6 text-[#8E8E93]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base font-semibold text-white">
                {config.pinEnabled ? 'Vault Lock On' : 'Vault Lock Off'}
              </div>
              <div className="text-xs text-[#8E8E93] mt-0.5">
                {config.pinEnabled
                  ? `${config.pinLength}-digit PIN · Auto-lock: ${getAutoLockLabel(
                      config.autoLockDelayMs
                    ).toLowerCase()}`
                  : 'Add a PIN to lock VYRENT when you leave.'}
              </div>
            </div>
          </section>

          {/* Auto-Lock Timer */}
          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] p-5">
            <div className="flex items-center gap-3 mb-3.5">
              <Clock className="w-5 h-5 text-white shrink-0" />
              <div>
                <h2 className="text-[15.5px] font-medium text-white">
                  Auto-lock timer
                </h2>
                <p className="text-xs text-[#8E8E93] mt-0.5">
                  Ask for your PIN when you leave and return to the app
                </p>
              </div>
            </div>
            <div
              role="radiogroup"
              aria-label="Auto-lock timer"
              className="grid grid-cols-2 gap-2"
            >
              {AUTO_LOCK_OPTIONS.map((opt) => {
                const selected = config.autoLockDelayMs === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleSelectTimer(opt.value)}
                    className={`py-2.5 px-3 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-[#161616] text-[#D1D1D6] border-[#2C2C2E] hover:bg-[#1E1E1E]'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
          </section>

          {/* PIN & Biometric Controls */}
          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] overflow-hidden">
            {!config.pinEnabled ? (
              <button
                type="button"
                onClick={() => openFlow('setup')}
                className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] text-left cursor-pointer"
              >
                <KeyRound className="w-5 h-5 text-white shrink-0" />
                <div className="flex-1">
                  <div className="text-[15.5px] font-medium text-white">
                    Set up PIN lock
                  </div>
                  <div className="text-xs text-[#8E8E93] mt-0.5">
                    4- or 6-digit PIN stored as a salted hash
                  </div>
                </div>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openFlow('change')}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] text-left cursor-pointer"
                >
                  <KeyRound className="w-5 h-5 text-white shrink-0" />
                  <span className="flex-1 text-[15.5px] text-white">
                    Change PIN
                  </span>
                </button>
                <div className="mx-5 h-px bg-[#1E1E1E]" />
                <button
                  type="button"
                  onClick={() => openFlow('disable')}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] text-left cursor-pointer"
                >
                  <ShieldOff className="w-5 h-5 text-[#FF453A] shrink-0" />
                  <span className="flex-1 text-[15.5px] text-[#FF453A]">
                    Turn off PIN lock
                  </span>
                </button>
              </>
            )}

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <div className="px-5 py-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleBiometric()}
                className="w-full flex items-center gap-4 text-left cursor-pointer disabled:opacity-60"
              >
                <Fingerprint className="w-5 h-5 text-white shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[15.5px] text-white">
                    Biometric unlock
                  </div>
                  <div className="text-xs text-[#8E8E93] mt-0.5">
                    {bioSupported === false
                      ? 'Unavailable in this browser — PIN lock works'
                      : embedded
                      ? 'Open the app directly in a browser tab for Face ID / fingerprint'
                      : 'Use Face ID, Touch ID, or fingerprint'}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${
                    config.biometricEnabled
                      ? 'bg-white text-black'
                      : 'bg-[#1A1A1A] text-[#8E8E93] border border-[#2C2C2E]'
                  }`}
                >
                  {config.biometricEnabled ? 'On' : 'Off'}
                </span>
              </button>
              {bioMessage && (
                <p className="mt-2.5 ml-9 text-xs text-[#D1D1D6] bg-[#161616] border border-[#2C2C2E] rounded-xl px-3 py-2 leading-relaxed">
                  {bioMessage}
                </p>
              )}
            </div>
          </section>

          {config.pinEnabled && (
            <button
              type="button"
              onClick={onLockNow}
              className="w-full py-3.5 rounded-[16px] bg-white text-black font-semibold hover:bg-[#E5E5EA] transition-colors cursor-pointer"
            >
              Lock Vault Now
            </button>
          )}
        </div>
      </div>

      {/* Full-Screen Tactile PIN Keypad Setup / Change / Disable */}
      {pinFlow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-keypad-title"
          className="fixed inset-0 z-50 bg-black text-white flex flex-col items-center justify-center px-6 py-8 select-none"
        >
          <button
            type="button"
            onClick={closeFlow}
            aria-label="Cancel"
            className="absolute top-5 right-5 p-2 rounded-full text-[#8E8E93] hover:text-white hover:bg-[#1A1A1A] cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="w-full max-w-xs flex flex-col items-center">
            <h2 id="pin-keypad-title" className="text-xl font-bold text-center">
              {step === 'current'
                ? 'Enter current PIN'
                : step === 'new'
                ? pinFlow === 'change'
                  ? 'Enter new PIN'
                  : 'Create a PIN'
                : 'Confirm your PIN'}
            </h2>
            <p className="text-sm text-[#8E8E93] mt-1 text-center">
              {step === 'current'
                ? 'Verify your current PIN to continue'
                : step === 'new'
                ? 'Choose a PIN you will remember'
                : 'Tap the same PIN once more'}
            </p>

            {step === 'new' && (
              <div className="grid grid-cols-2 gap-2 mt-4 w-48">
                {([4, 6] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      setPinLength(len);
                      setEntered('');
                    }}
                    className={`py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                      pinLength === len
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-[#111111] text-[#D1D1D6] border-[#2C2C2E]'
                    }`}
                  >
                    {len} digits
                  </button>
                ))}
              </div>
            )}

            {/* Dots */}
            <div
              aria-label={`PIN progress: ${entered.length} of ${targetLength} digits`}
              className="flex items-center gap-3.5 mt-7"
            >
              {Array.from({ length: targetLength }).map((_, i) => (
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
              {flowError && (
                <p role="alert" className="text-xs text-[#FF453A] text-center">
                  {flowError}
                </p>
              )}
            </div>

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-x-5 gap-y-4 mt-4 w-full max-w-[260px] place-items-center">
              {digits.map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDigit(d)}
                  className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-2xl font-semibold text-white hover:bg-[#1C1C1E] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
                >
                  {d}
                </button>
              ))}

              <div aria-hidden="true" className="w-[72px] h-[72px]" />

              <button
                type="button"
                disabled={busy}
                onClick={() => handleDigit('0')}
                className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-2xl font-semibold text-white hover:bg-[#1C1C1E] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
              >
                0
              </button>

              <button
                type="button"
                disabled={busy || entered.length === 0}
                onClick={handleBackspace}
                aria-label="Backspace"
                className="w-[72px] h-[72px] rounded-full bg-[#111111] border border-[#242424] text-[#D1D1D6] flex items-center justify-center hover:bg-[#1C1C1E] active:scale-95 transition-all disabled:opacity-30 cursor-pointer"
              >
                <Delete className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
