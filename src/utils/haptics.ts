export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'error';

const PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 14,
  light: 18,
  medium: 28,
  success: [20, 45, 28],
  error: [35, 45, 35],
};

let lastHapticAt = 0;

export function shouldTriggerHaptic(
  now: number,
  lastAt: number,
  minGapMs = 60,
  force = false
): boolean {
  if (force) return true;
  return now - lastAt >= minGapMs;
}

export function triggerHaptic(
  kind: HapticKind = 'light',
  force = false,
  minGapMs = 60
): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  const now = Date.now();
  if (!shouldTriggerHaptic(now, lastHapticAt, minGapMs, force)) {
    return;
  }
  lastHapticAt = now;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Ignore vibration errors in restricted browser contexts
  }
}

export function installGlobalHaptics(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  const interactiveSelector = [
    'button',
    'a',
    'summary',
    'label',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '[role="switch"]',
    '[role="tab"]',
    '[role="option"]',
    '[role="menuitem"]',
    '[tabindex]:not([tabindex="-1"])',
    '[data-haptic]',
    '.cursor-pointer',
  ].join(', ');

  const isEnabledMatch = (target: EventTarget | null): Element | null => {
    const el = target as Element | null;
    const match = el?.closest?.(interactiveSelector) ?? null;
    if (!match) return null;
    if ((match as HTMLButtonElement).disabled) return null;
    if (match.getAttribute('aria-disabled') === 'true') return null;
    return match;
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (!isEnabledMatch(event.target)) return;
    triggerHaptic('light', false, 60);
  };

  const handleClick = (event: MouseEvent) => {
    if (!isEnabledMatch(event.target)) return;
    triggerHaptic('light', false, 60);
  };

  const handleChange = (event: Event) => {
    if (!isEnabledMatch(event.target)) return;
    triggerHaptic('selection', false, 45);
  };

  const handleFocusIn = (event: FocusEvent) => {
    const el = event.target as HTMLElement | null;
    if (!el) return;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      if ((el as HTMLInputElement).disabled) return;
      triggerHaptic('selection', false, 80);
    }
  };

  document.addEventListener('pointerdown', handlePointerDown, {
    capture: true,
    passive: true,
  });
  document.addEventListener('click', handleClick, {
    capture: true,
    passive: true,
  });
  document.addEventListener('change', handleChange, {
    capture: true,
    passive: true,
  });
  document.addEventListener('focusin', handleFocusIn, {
    capture: true,
    passive: true,
  });

  return () => {
    document.removeEventListener('pointerdown', handlePointerDown, {
      capture: true,
    });
    document.removeEventListener('click', handleClick, {
      capture: true,
    });
    document.removeEventListener('change', handleChange, {
      capture: true,
    });
    document.removeEventListener('focusin', handleFocusIn, {
      capture: true,
    });
  };
}
