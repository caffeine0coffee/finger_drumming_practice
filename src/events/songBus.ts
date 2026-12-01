import type {
  SongJudgementEvent,
  SongSessionStats,
  SongTransportStatusEvent,
} from '../types/song';

type SongJudgementListener = (event: SongJudgementEvent, stats: SongSessionStats) => void;
type SongStatusListener = (status: SongTransportStatusEvent) => void;

/**
 * High-frequency imperative event bus for Phase 3 Song Practice feedback.
 * Delivers note judgements & live score updates directly to the Canvas timeline
 * and HUD DOM refs without React re-renders.
 */
class SongBus {
  private judgementListeners = new Set<SongJudgementListener>();
  private statusListeners = new Set<SongStatusListener>();

  public onJudgement(listener: SongJudgementListener): () => void {
    this.judgementListeners.add(listener);
    return () => this.judgementListeners.delete(listener);
  }

  public emitJudgement(event: SongJudgementEvent, stats: SongSessionStats): void {
    for (const listener of this.judgementListeners) {
      listener(event, stats);
    }
  }

  public onStatus(listener: SongStatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  public emitStatus(status: SongTransportStatusEvent): void {
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }
}

export const songBus = new SongBus();
