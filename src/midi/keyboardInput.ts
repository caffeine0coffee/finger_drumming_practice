import { KEYBOARD_CODE_TO_PAD } from '../constants/presets';

export interface KeyboardPadEvent {
  padIndex: number;
  velocity: number;
  timestamp: number;
}

/**
 * Attaches global PC keyboard fallback listeners for the 4x4 pad grid.
 * - Ignores key repeats and inputs while typing in form controls.
 * - Modifier keys adjust velocity for dynamics testing:
 *     Shift = Accent (122), Alt/Option = Ghost note (42), Default = Normal (96).
 */
export function attachKeyboardPadInput(onHit: (event: KeyboardPadEvent) => void): () => void {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    const padIndex = KEYBOARD_CODE_TO_PAD[e.code];
    if (padIndex === undefined) return;

    e.preventDefault();

    let velocity = 96;
    if (e.shiftKey) {
      velocity = 122;
    } else if (e.altKey) {
      velocity = 42;
    }

    onHit({
      padIndex,
      velocity,
      timestamp: performance.now(),
    });
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}
