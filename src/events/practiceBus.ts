import type { PadGuideEvent, PracticeJudgementEvent, PracticeSessionStats } from '../types/practice';

type JudgementListener = (event: PracticeJudgementEvent, stats: PracticeSessionStats) => void;
type GuideListener = (event: PadGuideEvent) => void;

/**
 * High-frequency imperative event bus for Phase 2 practice feedback.
 * Routes timing judgements, live stats, and upcoming pad highlights directly to
 * Canvas HUD and PadGrid DOM refs without triggering React re-renders.
 */
class PracticeBus {
  private judgementListeners = new Set<JudgementListener>();
  private guideListeners = new Set<GuideListener>();

  public onJudgement(listener: JudgementListener): () => void {
    this.judgementListeners.add(listener);
    return () => this.judgementListeners.delete(listener);
  }

  public emitJudgement(event: PracticeJudgementEvent, stats: PracticeSessionStats): void {
    for (const listener of this.judgementListeners) {
      listener(event, stats);
    }
  }

  public onGuide(listener: GuideListener): () => void {
    this.guideListeners.add(listener);
    return () => this.guideListeners.delete(listener);
  }

  public emitGuide(event: PadGuideEvent): void {
    for (const listener of this.guideListeners) {
      listener(event);
    }
  }
}

export const practiceBus = new PracticeBus();
