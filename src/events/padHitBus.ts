import type { PadHitEvent } from '../types/drum';

type PadHitListener = (event: PadHitEvent) => void;

/**
 * Lightweight imperative event bus for high-frequency pad hits.
 * Keeps 60fps+ LED feedback and Canvas velocity strips completely out of React render cycles.
 */
class PadHitBus {
  private listeners = new Set<PadHitListener>();

  subscribe(listener: PadHitListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: PadHitEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

export const padHitBus = new PadHitBus();
